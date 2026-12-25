<?php
/**
 * Tests the live blog's storage and REST routes.
 *
 * @package gaffr
 */

/**
 * Live blog tests.
 */
class Gaffr_Liveblog_Test extends WP_UnitTestCase {

	const ID = 'test-liveblog-1';

	/**
	 * Post that contains the block.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * Author of the post.
	 *
	 * @var int
	 */
	private $author;

	/**
	 * Create a published post with a live blog.
	 */
	public function set_up() {
		parent::set_up();
		$this->author  = self::factory()->user->create( array( 'role' => 'author' ) );
		$this->post_id = $this->make_post();
	}

	/**
	 * Create a post with a live blog.
	 *
	 * @param array $args Post fields.
	 * @return int
	 */
	private function make_post( $args = array() ) {
		return self::factory()->post->create(
			array_merge(
				array(
					'post_author'  => $this->author,
					'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"' . self::ID . '"} /-->',
				),
				$args
			)
		);
	}

	/**
	 * Send a request.
	 *
	 * @param string $method Method.
	 * @param string $path   Path after the live blog's own.
	 * @param array  $params Parameters.
	 * @param int    $post   Post ID. The test's post by default.
	 * @return WP_REST_Response
	 */
	private function send( $method, $path = '', $params = array(), $post = 0 ) {
		$request = new WP_REST_Request( $method, '/gaffr/v1/liveblogs/' . ( $post ? $post : $this->post_id ) . '/' . self::ID . $path );
		foreach ( $params as $key => $value ) {
			$request->set_param( $key, $value );
		}
		return rest_do_request( $request );
	}

	/**
	 * Set when an entry was last modified.
	 *
	 * @param int $entry_id Entry ID.
	 * @param int $time     Unix timestamp.
	 */
	private function set_modified( $entry_id, $time ) {
		global $wpdb;
		$wpdb->update( $wpdb->posts, array( 'post_modified_gmt' => gmdate( 'Y-m-d H:i:s', $time ) ), array( 'ID' => $entry_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		clean_post_cache( $entry_id );
	}

	/**
	 * Only people who can edit the post can publish.
	 */
	public function test_create_permissions() {
		$expected = array(
			401 => 0,
			403 => self::factory()->user->create( array( 'role' => 'subscriber' ) ),
			201 => $this->author,
		);
		foreach ( $expected as $status => $user ) {
			wp_set_current_user( $user );
			$this->assertSame( $status, $this->send( 'POST', '/entries', array( 'content' => 'Hello' ) )->get_status() );
		}
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'author' ) ) );
		$this->assertSame( 403, $this->send( 'POST', '/entries', array( 'content' => 'Hello' ) )->get_status() );
	}

	/**
	 * Entries follow the visibility of their post.
	 */
	public function test_updates_visibility() {
		$this->assertSame( 200, $this->send( 'GET', '/updates' )->get_status() );
		foreach ( array( array( 'post_status' => 'draft' ), array( 'post_status' => 'private' ), array( 'post_status' => 'trash' ), array( 'post_password' => 'sesame' ), array( 'post_content' => 'No block' ) ) as $args ) {
			$post = $this->make_post( $args );
			gaffr_save_entry( $post, self::ID, array( 'content' => 'Secret' ) );
			$this->assertSame( 404, $this->send( 'GET', '/updates', array(), $post )->get_status(), wp_json_encode( $args ) );
		}
	}

	/**
	 * The cursor returns new, edited and deleted entries, and nothing older.
	 */
	public function test_since_cursor() {
		$now     = time();
		$old     = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Old' ) );
		$deleted = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Deleted' ) );
		$new     = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'New' ) );
		gaffr_set_entry_deleted( $this->post_id, self::ID, $deleted['id'], true );

		$this->set_modified( $old['id'], $now - 600 );
		$this->set_modified( $deleted['id'], $now - 60 );
		$this->set_modified( $new['id'], $now - 30 );

		$data = $this->send( 'GET', '/updates', array( 'since' => $now - 300 ) )->get_data();
		$this->assertSame( array( $new['id'] ), wp_list_pluck( $data['entries'], 'id' ) );
		$this->assertSame( array( $deleted['id'] ), $data['deleted'] );
		$this->assertSame( $now - 30, $data['cursor'] );

		$data = $this->send( 'GET', '/updates', array( 'since' => $now - 5 ) )->get_data();
		$this->assertSame( array(), $data['entries'] );
		$this->assertSame( $now - 5, $data['cursor'] );
	}

	/**
	 * An entry saved in the same second as the cursor, or just before it, is not missed.
	 */
	public function test_cursor_overlap() {
		$now   = time();
		$entry = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Close call' ) );
		foreach ( array( 0, GAFFR_CURSOR_OVERLAP ) as $lag ) {
			$this->set_modified( $entry['id'], $now - 20 - $lag );
			$data = $this->send( 'GET', '/updates', array( 'since' => $now - 20 ) )->get_data();
			$this->assertCount( 1, $data['entries'] );
			$this->assertSame( $now - 20, $data['cursor'] );
		}
	}

	/**
	 * A cursor from the future does not hide later entries.
	 */
	public function test_future_cursor() {
		$data = $this->send( 'GET', '/updates', array( 'since' => time() + DAY_IN_SECONDS ) )->get_data();
		$this->assertLessThanOrEqual( time(), $data['cursor'] );
	}

	/**
	 * Entries deleted for good, and entries added with an old date, reach a page that is behind.
	 */
	public function test_ids_and_backdated_entries() {
		$gone = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Gone' ) );
		$kept = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Kept' ) );
		wp_delete_post( $gone['id'], true );
		$old  = gaffr_save_entry(
			$this->post_id,
			self::ID,
			array(
				'content' => 'Old',
				'date'    => time() - HOUR_IN_SECONDS,
			)
		);
		$data = $this->send( 'GET', '/updates', array( 'since' => time() ) )->get_data();
		$this->assertSame( array( $kept['id'], $old['id'] ), $data['ids'] );
		$this->assertContains( $old['id'], wp_list_pluck( $data['entries'], 'id' ) );
		$this->assertEqualsWithDelta( time() - HOUR_IN_SECONDS, $old['date'], 2 );
	}

	/**
	 * The score needs edit access, is cleaned, and reaches readers.
	 */
	public function test_score() {
		$score = array(
			'homeScore'   => '<b>2</b>',
			'awayScore'   => '1',
			'status'      => "67'",
			'homeScorers' => array( array( 'text' => 'A & B <script>x</script>' ) ),
			'awayScorers' => array(),
		);
		$this->assertSame( 401, $this->send( 'PUT', '', array( 'score' => $score ) )->get_status() );
		$this->assertNull( $this->send( 'GET', '/updates' )->get_data()['score'] );

		wp_set_current_user( $this->author );
		$this->assertSame( 200, $this->send( 'PUT', '', array( 'score' => $score ) )->get_status() );
		$this->assertSame( 'not-started', gaffr_get_state( $this->post_id, self::ID )['status'] );
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );

		$public = $this->send( 'GET', '/updates' )->get_data()['score'];
		$this->assertSame( '2', $public['home'] );
		$this->assertSame( '67&#8242;', $public['status'] );
		$this->assertSame( 'live', $public['state'] );
		$this->assertSame( '<li>A &amp; B</li>', $public['homeScorers'] );
	}

	/**
	 * Another block that mentions the live blog does not make it public.
	 */
	public function test_follower_does_not_make_public() {
		$post = $this->make_post( array( 'post_content' => '<!-- wp:gaffr/scoreboard {"liveblogId":"' . self::ID . '"} /-->' ) );
		$this->assertSame( 404, $this->send( 'GET', '/updates', array(), $post )->get_status() );
	}

	/**
	 * A renamed kind is in the response.
	 */
	public function test_labels() {
		gaffr_update_state( $this->post_id, self::ID, array( 'labels' => array( 'goal' => 'Touchdown' ) ) );
		$labels = (array) $this->send( 'GET', '/updates' )->get_data()['labels'];
		$this->assertSame( 'Touchdown', $labels['goal'] );
		$this->assertSame( 'Yellow card', $labels['yellow-card'] );
	}

	/**
	 * Scripts, handlers and script links are removed.
	 */
	public function test_sanitization() {
		$entry = gaffr_save_entry(
			$this->post_id,
			self::ID,
			array(
				'minute'  => '<b>70</b>',
				'kind'    => 'nonsense',
				'content' => '<script>alert(1)</script><strong onclick="x()">Bold</strong> <a href="javascript:x()">link</a><img src=x onerror=x()>',
			)
		);
		$this->assertSame( '70', $entry['minute'] );
		$this->assertSame( '', $entry['kind'] );
		$this->assertStringNotContainsString( 'onclick', $entry['content'] );
		$this->assertStringNotContainsString( 'javascript:', $entry['content'] );
		$this->assertStringNotContainsString( '<img', $entry['content'] );
		$this->assertStringNotContainsString( '<script', $entry['content'] );
	}

	/**
	 * An edit based on an old version is refused; one on the current version is saved.
	 */
	public function test_version_conflict() {
		wp_set_current_user( $this->author );
		$entry = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'First' ) );
		$path  = '/entries/' . $entry['id'];
		$this->assertSame(
			409,
			$this->send(
				'PUT',
				$path,
				array(
					'content' => 'Mine',
					'version' => 'old',
				)
			)->get_status()
		);
		$this->assertSame(
			200,
			$this->send(
				'PUT',
				$path,
				array(
					'content' => 'Mine',
					'version' => $entry['version'],
				)
			)->get_status()
		);
	}

	/**
	 * Entries go with their post, and other posts keep theirs.
	 */
	public function test_delete_with_parent() {
		$other = $this->make_post();
		gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Gone' ) );
		gaffr_save_entry( $other, self::ID, array( 'content' => 'Kept' ) );
		wp_delete_post( $this->post_id, true );
		$this->assertCount( 0, gaffr_get_entries( $this->post_id, self::ID ) );
		$this->assertCount( 1, gaffr_get_entries( $other, self::ID ) );
	}

	/**
	 * The start is kept across a pause, and the end is cleared when coverage resumes.
	 */
	public function test_status_times() {
		$live = gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'paused' ) );
		$ended = gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'ended' ) );
		$this->assertSame( $live['started'], $ended['started'] );
		$this->assertGreaterThan( 0, $ended['ended'] );
		$this->assertSame( 0, gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) )['ended'] );
	}
}
