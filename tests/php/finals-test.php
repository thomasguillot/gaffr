<?php
/**
 * Tests that no correction is lost when a live blog ends, goes on and ends again.
 *
 * @package gaffr
 */

/**
 * A list to which each entry adds a name. A page is right when it has what all entries make
 * of it, or when the editor is asked.
 */
class Gaffr_Finals_Test extends WP_UnitTestCase {

	const NAME     = 'test-list/log';
	const LIVEBLOG = 'finals-live-1';

	/**
	 * Post with the block.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * What the block in the editor has, which goes into the post when it is saved.
	 *
	 * @var array
	 */
	private $block;

	/**
	 * Time, which goes on with each step.
	 *
	 * @var int
	 */
	private $time;

	/**
	 * IDs of the entries.
	 *
	 * @var int[]
	 */
	private $entries;

	/**
	 * Register the block and the follower.
	 */
	public function set_up() {
		parent::set_up();
		$text = array(
			'type'    => 'string',
			'default' => '',
		);
		register_block_type(
			self::NAME,
			array(
				'title'           => 'Log',
				'attributes'      => array(
					'source'       => $text,
					'liveblogId'   => $text,
					'followsSince' => array(
						'type'    => 'number',
						'default' => 0,
					),
					'note'         => $text,
					'names'        => array(
						'type'    => 'array',
						'default' => array(),
					),
				),
				'render_callback' => static fn( $attributes ) => '<p>' . implode( ' ', $attributes['names'] ) . '</p>',
			)
		);
		add_filter(
			'gaffr_kinds',
			static fn( $kinds ) => $kinds + array(
				'log' => array(
					'label'  => 'Log',
					'player' => 'Name',
				),
			)
		);
		add_filter(
			'gaffr_followers',
			static fn( $followers ) => $followers + array(
				self::NAME => array(
					'fields' => array( 'note', 'names' ),
					'follow' => static fn( $attributes, $entries ) => array( 'attributes' => array( 'names' => array_merge( $attributes['names'], array_column( $entries, 'player' ) ) ) + $attributes ),
				),
			)
		);
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
	}

	/**
	 * Remove the block.
	 */
	public function tear_down() {
		unregister_block_type( self::NAME );
		parent::tear_down();
	}

	/**
	 * Start with a new post.
	 */
	private function start() {
		$this->time    = time() - DAY_IN_SECONDS;
		$this->entries = array();
		$this->block   = array(
			'names' => array( 'grid' ),
			'note'  => 'Q&A',
		);
		$this->post_id = self::factory()->post->create();
		$this->save();
		gaffr_update_state( $this->post_id, self::LIVEBLOG, array( 'status' => 'live' ) );
	}

	/**
	 * Save the post with the block as it is in the editor.
	 */
	private function save() {
		wp_update_post(
			wp_slash(
				array(
					'ID'           => $this->post_id,
					'post_content' => get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => self::LIVEBLOG ), '' ) . get_comment_delimited_block_content( self::NAME, $this->block, '' ),
				)
			)
		);
	}

	/**
	 * Publish an entry.
	 *
	 * @param string $name Name.
	 */
	private function enter( $name ) {
		$this->entries[] = gaffr_save_entry(
			$this->post_id,
			self::LIVEBLOG,
			array(
				'kind'   => 'log',
				'player' => $name,
				'date'   => $this->time,
			)
		)['id'];
	}

	/**
	 * Get what the editor gets.
	 *
	 * @return array
	 */
	private function get_state() {
		return gaffr_get_follower_states( $this->post_id, self::LIVEBLOG )[ self::NAME ];
	}

	/**
	 * Put what shows into the block, as the open editor does after the end.
	 *
	 * @param string $answer Answer about a correction.
	 */
	private function put( $answer = '' ) {
		$final = gaffr_remember_final( $this->post_id, self::LIVEBLOG, self::NAME, $answer, $this->time );
		$this->assertIsArray( $final );
		if ( 'keep' !== $answer ) {
			$this->block = array(
				// In another order than the block type has.
				'names'        => $final['attributes']->names,
				'note'         => $final['attributes']->note,
				'followsSince' => $final['followsSince'],
			);
		}
	}

	/**
	 * Get what the entries make of the grid.
	 *
	 * @return string
	 */
	private function get_truth() {
		return implode( ' ', array_merge( array( 'grid' ), array_column( gaffr_get_entries( $this->post_id, self::LIVEBLOG, array( 'order' => 'asc' ) ), 'player' ) ) );
	}

	/**
	 * Do one step.
	 *
	 * @param string $step Step.
	 */
	private function step( $step ) {
		$this->time += 10;
		$is_ended    = 'ended' === gaffr_get_state( $this->post_id, self::LIVEBLOG )['status'];
		$first       = $this->entries[0];
		switch ( $step ) {
			case 'end':
				gaffr_update_state( $this->post_id, self::LIVEBLOG, array( 'status' => 'ended' ) );
				$this->put();
				break;
			case 'end elsewhere':
				gaffr_update_state( $this->post_id, self::LIVEBLOG, array( 'status' => 'ended' ) );
				break;
			case 'go on':
				gaffr_update_state( $this->post_id, self::LIVEBLOG, array( 'status' => 'live' ) );
				break;
			case 'save':
				$this->save();
				break;
			case 'enter':
				$this->enter( 'n' . count( $this->entries ) );
				if ( $is_ended ) {
					$this->put();
				}
				break;
			case 'correct':
				$entry = gaffr_get_entry_post( $this->post_id, self::LIVEBLOG, $first );
				gaffr_save_entry( $this->post_id, self::LIVEBLOG, array( 'player' => get_post_meta( $entry->ID, '_gaffr_player', true ) . 'x' ), $first );
				break;
			case 'delete':
				gaffr_set_entry_deleted( $this->post_id, self::LIVEBLOG, end( $this->entries ), true );
				break;
			case 'restore':
				gaffr_set_entry_deleted( $this->post_id, self::LIVEBLOG, end( $this->entries ), false );
				break;
		}
	}

	/**
	 * Every order of three steps, and many of ten: readers have what the entries say, or the editor is asked
	 * about exactly that.
	 */
	public function test_no_order_of_steps_loses_a_correction() {
		$steps = array( 'end', 'go on', 'save', 'correct', 'delete', 'enter' );
		$mixed = array( array() );
		foreach ( range( 1, 3 ) as $length ) {
			$next = array();
			foreach ( $mixed as $done ) {
				foreach ( $steps as $step ) {
					if ( end( $done ) !== $step ) {
						$next[] = array_merge( $done, array( $step ) );
					}
				}
			}
			$mixed = $next;
		}
		$mixed[] = array( 'end', 'go on', 'delete', 'save' );
		$mixed[] = array( 'end', 'save', 'go on', 'delete', 'enter', 'end', 'correct', 'save' );
		$mixed[] = array( 'end', 'save', 'enter', 'save', 'delete' );
		// Longer ones by chance, but the same ones each time.
		mt_srand( 7 ); // phpcs:ignore WordPress.WP.AlternativeFunctions.rand_seeding_mt_srand -- the same each time.
		$steps[] = 'restore';
		$steps[] = 'end elsewhere';
		for ( $count = 0; $count < 60; $count++ ) {
			$mixed[] = array_map( static fn() => $steps[ mt_rand( 0, count( $steps ) - 1 ) ], range( 1, 10 ) ); // phpcs:ignore WordPress.WP.AlternativeFunctions.rand_mt_rand -- the same each time.
		}
		foreach ( $mixed as $order ) {
			$this->start();
			$this->enter( 'a' );
			$this->time += 10;
			$this->enter( 'b' );
			foreach ( $order as $index => $step ) {
				$this->step( $step );
				$name  = implode( ', ', array_slice( $order, 0, $index + 1 ) );
				$state = $this->get_state();
				$shown = implode( ' ', $state['attributes']->names );
				$truth = $this->get_truth();
				if ( $shown === $truth ) {
					$this->assertNull( $state['correction'], 'Asks for nothing after: ' . $name );
					continue;
				}
				$this->assertSame( 'ended', gaffr_get_state( $this->post_id, self::LIVEBLOG )['status'], 'Wrong while live after: ' . $name );
				$this->assertNotNull( $state['correction'], $shown . ' is not ' . $truth . ' after: ' . $name );
				$this->assertSame( $truth, implode( ' ', $state['correction']['attributes']->names ), $name );
				$this->assertFalse( $state['correction']['isEdited'], $name );
			}
		}
	}

	/**
	 * One answer puts the correction into the block. The other keeps the table, also when
	 * the live blog goes on.
	 */
	public function test_answers() {
		foreach ( array( 'update', 'keep' ) as $answer ) {
			$this->start();
			$this->enter( 'a' );
			array_map( array( $this, 'step' ), array( 'end', 'save', 'correct' ) );
			$this->assertSame( 'grid ax', implode( ' ', $this->get_state()['correction']['attributes']->names ) );
			$this->assertSame( 'grid a', implode( ' ', $this->get_state()['attributes']->names ), 'Nothing changes before the answer' );
			$this->time += 10;
			$this->put( $answer );
			$this->save();
			$this->assertNull( $this->get_state()['correction'] );
			$this->assertSame( 'update' === $answer ? 'grid ax' : 'grid a', implode( ' ', $this->get_state()['attributes']->names ) );
			$this->step( 'go on' );
			$this->assertSame( 'update' === $answer ? 'grid ax' : 'grid a', implode( ' ', $this->get_state()['attributes']->names ) );
			$this->step( 'end' );
			$this->step( 'correct' );
			$this->assertSame( 'grid axx', implode( ' ', ( $this->get_state()['correction'] ?? $this->get_state() )['attributes']->names ) );
		}
	}

	/**
	 * A change by hand right before it goes into the post is in the post, and no longer newer.
	 */
	public function test_a_change_in_the_same_second() {
		$this->start();
		$this->enter( 'a' );
		array_map( array( $this, 'step' ), array( 'end', 'save' ) );
		gaffr_update_follower( $this->post_id, self::LIVEBLOG, self::NAME, array( 'names' => array( 'by hand' ) ) );
		$this->time = null;
		$this->put();
		$this->save();
		$this->assertSame( 'by hand', implode( ' ', $this->get_state()['attributes']->names ) );
		$this->assertTrue( $this->get_state()['isSaved'] );
		$this->assertFalse( $this->get_state()['isUpdated'] );
	}

	/**
	 * Changes by hand after the end are named in the question, and stay without an answer.
	 */
	public function test_changes_by_hand() {
		$this->start();
		$this->enter( 'a' );
		array_map( array( $this, 'step' ), array( 'end', 'save' ) );
		gaffr_update_follower( $this->post_id, self::LIVEBLOG, self::NAME, array( 'names' => array( 'by hand' ) ) );
		$this->assertNull( $this->get_state()['correction'] );
		$this->step( 'correct' );
		$this->assertTrue( $this->get_state()['correction']['isEdited'] );
		$this->time = time() + 10;
		$this->put();
		$this->save();
		$this->assertTrue( $this->get_state()['correction']['isEdited'], 'It is still a question after another save' );
		$this->step( 'go on' );
		$this->assertSame( 'by hand', implode( ' ', $this->get_state()['attributes']->names ) );
	}
}
