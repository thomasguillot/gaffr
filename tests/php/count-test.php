<?php
/**
 * Tests what a live blog counts in place of minutes.
 *
 * @package gaffr
 */

/**
 * A sport with laps, hours and stages.
 */
class Gaffr_Count_Test extends WP_UnitTestCase {

	const LIVEBLOG = 'count-live-1';

	/**
	 * Post with the live blog.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * Add the sport.
	 */
	public function set_up() {
		parent::set_up();
		add_filter(
			'gaffr_sports',
			static fn( $sports ) => $sports + array(
				'laps' => array(
					'units' => array(
						'lap'   => array(
							'label' => 'Lap',
							'text'  => 'Lap %s',
							'lasts' => 120,
						),
						'stage' => array(
							'label' => 'Stage',
							'text'  => 'SS%s',
						),
						'wrong' => array( 'label' => 'No text' ),
					),
				),
			)
		);
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$this->make( array( 'sport' => 'laps' ) );
	}

	/**
	 * Make the post.
	 *
	 * @param array $attributes Attributes of the live blog.
	 */
	private function make( $attributes ) {
		$this->post_id = self::factory()->post->create( array( 'post_content' => get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => self::LIVEBLOG ) + $attributes, '' ) ) );
	}

	/**
	 * Publish an entry.
	 *
	 * @param string $minute  What was typed.
	 * @param int    $seconds How long ago.
	 * @return int ID.
	 */
	private function enter( $minute, $seconds = 0 ) {
		return gaffr_save_entry(
			$this->post_id,
			self::LIVEBLOG,
			array(
				'minute'  => $minute,
				'content' => 'Text',
				'date'    => time() - $seconds,
			)
		)['id'];
	}

	/**
	 * Get the number.
	 *
	 * @return int
	 */
	private function get_number() {
		return gaffr_get_count( $this->post_id, self::LIVEBLOG )['number'];
	}

	/**
	 * Send a request.
	 *
	 * @param array $count Number and what it was counted from.
	 * @return WP_REST_Response
	 */
	private function send( $count ) {
		$request = new WP_REST_Request( 'PUT', '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::LIVEBLOG );
		$request->set_body_params( array( 'count' => $count ) );
		return rest_do_request( $request );
	}

	/**
	 * The latest entry with a number says where it is. Others change nothing.
	 */
	public function test_entries() {
		$this->assertSame( 0, $this->get_number() );
		$this->enter( '12', 90 );
		$this->enter( 'Lap 14', 80 );
		$this->enter( '3 h 45', 70 );
		$this->enter( '', 60 );
		$this->assertSame( 14, $this->get_number() );
		$last = $this->enter( '41', 50 );
		$this->assertSame( 41, $this->get_number() );
		gaffr_save_entry( $this->post_id, self::LIVEBLOG, array( 'minute' => '40' ), $last );
		$this->assertSame( 40, $this->get_number(), 'A correction can go back' );
		gaffr_set_entry_deleted( $this->post_id, self::LIVEBLOG, $last, true );
		$this->assertSame( 14, $this->get_number() );
	}

	/**
	 * A number without an entry, also a lower one. The next entry goes on from there.
	 */
	public function test_without_an_entry() {
		$this->enter( '41', 100 );
		$before = gaffr_get_revision( $this->post_id );
		$this->assertSame( 42, $this->send( array( 'number' => 42 ) )->get_data()['count']['number'] );
		$this->assertGreaterThan( $before, gaffr_get_revision( $this->post_id ), 'Open pages get it' );
		$this->send( array( 'number' => 39 ) );
		$this->assertSame( 39, $this->get_number() );
		$this->enter( '43' );
		$this->assertSame( 43, $this->get_number(), 'Also in the same second' );
		foreach ( array( 0, -1, 10000, 'x' ) as $wrong ) {
			$this->assertSame( 400, $this->send( array( 'number' => $wrong ) )->get_status() );
		}
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 403, $this->send( array( 'number' => 44 ) )->get_status() );
	}

	/**
	 * Two people who press the button at once count one lap.
	 */
	public function test_two_clicks_at_once() {
		$this->enter( '41', 100 );
		$click = array(
			'number' => 42,
			'from'   => 41,
		);
		$this->send( $click );
		$this->send( $click );
		$this->assertSame( 42, $this->get_number() );
		$this->send(
			array(
				'number' => 43,
				'from'   => 42,
			)
		);
		$this->send( $click );
		$this->assertSame( 43, $this->get_number(), 'One who is behind takes nothing back' );
	}

	/**
	 * All numbers are known, also those that were published without an entry.
	 */
	public function test_steps() {
		$this->enter( '40', 100 );
		foreach ( array( 41, 42, 41 ) as $number ) {
			$this->send( array( 'number' => $number ) );
		}
		$last = $this->enter( '43' );
		$this->assertSame( array( 40, 41, 42, 41, 43 ), array_column( gaffr_get_count( $this->post_id, self::LIVEBLOG )['steps'], 'number' ) );
		gaffr_set_entry_deleted( $this->post_id, self::LIVEBLOG, $last, true );
		$this->assertSame( 41, $this->get_number() );
		$this->assertArrayNotHasKey( 'steps', $this->send( array( 'number' => 42 ) )->get_data()['count'] );
	}

	/**
	 * A number is as old as the first time that it was given.
	 */
	public function test_lasts() {
		$this->enter( '41', 100 );
		$this->enter( '41', 10 );
		$count = gaffr_get_count( $this->post_id, self::LIVEBLOG );
		$this->assertEqualsWithDelta( time() - 100, $count['since'], 1 );
		$this->assertSame( $count['since'] + 120, $count['until'] );

		$this->make(
			array(
				'sport' => 'laps',
				'unit'  => 'stage',
			)
		);
		$this->enter( 'SS9', 1000 );
		$count = gaffr_get_count( $this->post_id, self::LIVEBLOG );
		$this->assertSame( array( 9, 0 ), array( $count['number'], $count['until'] ) );
	}

	/**
	 * Soccer has no such thing, and its answers do not mention it.
	 */
	public function test_soccer() {
		$this->make( array() );
		$this->enter( '41' );
		$this->assertNull( gaffr_get_count( $this->post_id, self::LIVEBLOG ) );
		$this->assertSame( 400, $this->send( array( 'number' => 42 ) )->get_status() );
		$data = rest_do_request( new WP_REST_Request( 'GET', '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::LIVEBLOG ) )->get_data();
		$this->assertArrayNotHasKey( 'count', $data );
		$this->assertSame( "41'", $data['entries'][0]['label'] );
	}
}
