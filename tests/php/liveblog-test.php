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
		$unscored = $this->send( 'GET', '/updates' )->get_data();
		$this->assertSame( '', $unscored['score']['home'] );
		$this->assertSame( 'scheduled', $unscored['state'] );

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
	 * A renamed kind is in the response, and is stored apart from the status.
	 */
	public function test_labels() {
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );
		$stored = get_post_meta( $this->post_id, '_gaffr_liveblog_' . self::ID, true );
		gaffr_update_state( $this->post_id, self::ID, array( 'labels' => array( 'goal' => 'Touchdown' ) ) );
		$this->assertSame( $stored, get_post_meta( $this->post_id, '_gaffr_liveblog_' . self::ID, true ) );
		$labels = (array) $this->send( 'GET', '/updates' )->get_data()['labels'];
		$this->assertSame( 'Touchdown', $labels['goal'] );
		$this->assertSame( 'Yellow card', $labels['yellow-card'] );
	}

	/**
	 * Two editors who rename different kinds keep both names, and an empty name
	 * brings back the default.
	 */
	public function test_labels_are_merged() {
		wp_set_current_user( $this->author );
		$rename = function ( $labels ) {
			return (array) $this->send( 'PUT', '', array( 'labels' => $labels ) )->get_data()['labels'];
		};
		$rename( array( 'goal' => 'Try' ) );
		$this->assertEquals(
			array(
				'goal' => 'Try',
				'card' => 'Sin bin',
			),
			$rename( array( 'card' => 'Sin bin' ) )
		);
		$this->assertSame( array( 'card' => 'Sin bin' ), $rename( array( 'goal' => '' ) ) );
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
	 * A deleted image does not block an edit, and a new image needs read access.
	 */
	public function test_image_access() {
		wp_set_current_user( $this->author );
		$image = self::factory()->attachment->create_object( 'gone.jpg', 0, array( 'post_mime_type' => 'image/jpeg' ) );
		$entry = gaffr_save_entry(
			$this->post_id,
			self::ID,
			array(
				'content' => 'First',
				'image'   => $image,
			)
		);
		$this->assertSame( $image, $entry['image'] );
		wp_delete_attachment( $image, true );

		$edit     = function ( $image ) use ( $entry ) {
			return $this->send(
				'PUT',
				'/entries/' . $entry['id'],
				array(
					'content' => 'Second',
					'image'   => $image,
				)
			);
		};
		$response = $edit( $image );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'Second', $response->get_data()['content'] );
		$this->assertSame( 0, $response->get_data()['image'] );

		$editor = self::factory()->user->create( array( 'role' => 'editor' ) );
		$parent = $this->make_post(
			array(
				'post_author' => $editor,
				'post_status' => 'private',
			)
		);
		$hidden = self::factory()->attachment->create_object(
			'hidden.jpg',
			$parent,
			array(
				'post_mime_type' => 'image/jpeg',
				'post_author'    => $editor,
			)
		);
		$this->assertSame( 403, $edit( $hidden )->get_status() );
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

	/**
	 * Changes clear the post's cache only once the live blog has ended.
	 */
	public function test_cache_after_end() {
		$cleared = 0;
		add_action(
			'clean_post_cache',
			function ( $post_id ) use ( &$cleared ) {
				$cleared += $post_id === $this->post_id ? 1 : 0;
			}
		);
		foreach ( array(
			'live'  => 0,
			'ended' => 1,
		) as $status => $expected ) {
			gaffr_update_state( $this->post_id, self::ID, array( 'status' => $status ) );
			$entry   = array();
			$changes = array(
				'publish' => function () use ( &$entry ) {
					$entry = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Hello' ) );
				},
				'delete'  => function () use ( &$entry ) {
					gaffr_set_entry_deleted( $this->post_id, self::ID, $entry['id'], true );
				},
				'score'   => function () {
					gaffr_update_score( $this->post_id, self::ID, array( 'homeScore' => '1' ) );
				},
				'labels'  => function () {
					gaffr_update_state( $this->post_id, self::ID, array( 'labels' => array( 'goal' => 'Try' ) ) );
				},
			);
			foreach ( $changes as $name => $change ) {
				$cleared = 0;
				$change();
				$this->assertSame( $expected, $cleared, $status . ': ' . $name );
			}
		}
	}

	/**
	 * Nobody can change an entry as a post, over XML-RPC for example: an author
	 * could then move their own entry into someone else's live blog.
	 */
	public function test_entry_capabilities() {
		wp_set_current_user( $this->author );
		$entry = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Mine' ) );
		$this->assertSame( $this->author, (int) get_post( $entry['id'] )->post_author );
		foreach ( array( $this->author, self::factory()->user->create( array( 'role' => 'editor' ) ) ) as $user ) {
			$this->assertFalse( user_can( $user, 'edit_post', $entry['id'] ) );
			$this->assertFalse( user_can( $user, 'delete_post', $entry['id'] ) );
			$this->assertFalse( user_can( $user, get_post_type_object( 'gaffr_entry' )->cap->create_posts ) );
		}
	}

	/**
	 * A live blog in a synced pattern is public. Another pattern in the post does not make it so.
	 */
	public function test_synced_pattern() {
		$block   = '<!-- wp:gaffr/liveblog {"liveblogId":"' . self::ID . '"} /-->';
		$pattern = static function ( $content, $status = 'publish' ) {
			return self::factory()->post->create(
				array(
					'post_type'    => 'wp_block',
					'post_status'  => $status,
					'post_content' => $content,
				)
			);
		};
		$embed   = static function ( $id ) {
			return '<!-- wp:block {"ref":' . $id . '} /-->';
		};
		$with    = $pattern( $block );
		$cases   = array(
			array( 200, $embed( $with ) ),
			array( 200, $embed( $pattern( $embed( $with ) ) ) ),
			array( 404, $embed( $pattern( 'No live blog' ) ) ),
			array( 404, $embed( $pattern( $block, 'draft' ) ) ),
			array( 404, $embed( 999999 ) ),
		);

		$loop = $pattern( '' );
		wp_update_post(
			array(
				'ID'           => $loop,
				'post_content' => $embed( $loop ),
			)
		);
		$cases[] = array( 404, $embed( $loop ) );

		foreach ( $cases as list( $status, $content ) ) {
			$post = $this->make_post( array( 'post_content' => $content ) );
			$this->assertSame( $status, $this->send( 'GET', '/updates', array(), $post )->get_status(), $content );
		}
	}

	/**
	 * Blocks in a template or a query loop do not show the entries of a password-protected post.
	 */
	public function test_password_in_template() {
		$post = $this->make_post( array( 'post_password' => 'sesame' ) );
		gaffr_save_entry(
			$post,
			self::ID,
			array(
				'content' => 'Secret',
				'pinned'  => true,
			)
		);
		gaffr_update_score( $post, self::ID, array( 'homeScore' => 'Secret' ) );
		$GLOBALS['post'] = get_post( $post ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$blocks          = '<!-- wp:gaffr/liveblog {"liveblogId":"' . self::ID . '"} /--><!-- wp:gaffr/timeline {"source":"liveblog","liveblogId":"' . self::ID . '"} /--><!-- wp:gaffr/scoreboard {"liveblogId":"' . self::ID . '"} /-->';
		$this->assertStringNotContainsString( 'Secret', do_blocks( $blocks ) );

		add_filter( 'post_password_required', '__return_false' );
		$this->assertSame( 3, preg_match_all( '/class="[^"]*wp-block-gaffr-/', do_blocks( $blocks ) ) );
	}

	/**
	 * The script's address for updates is not in markup that an author can imitate.
	 */
	public function test_no_url_in_markup() {
		$GLOBALS['post'] = get_post( $this->post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$html            = do_blocks( $GLOBALS['post']->post_content );
		$this->assertStringContainsString( 'data-gaffr-liveblog', $html );
		$this->assertStringNotContainsString( 'gaffr/v1', $html );
		// phpcs:ignore WordPress.NamingConventions
		$data = apply_filters( 'script_module_data_gaffr-liveblog-view-script-module', array() );
		$this->assertSame( rest_url( 'gaffr/v1/liveblogs/' ), $data['root'] );
	}

	/**
	 * A parameter cannot replace the post, live blog or entry in the URL.
	 */
	public function test_url_cannot_be_overridden() {
		wp_set_current_user( $this->author );
		foreach ( array(
			array( 'post' => $this->make_post() ),
			array( 'liveblog' => 'another-liveblog' ),
			array( 'liveblog' => 'score_' . self::ID ),
			array( 'liveblog' => array( 'x' ) ),
		) as $params ) {
			$this->assertSame( 400, $this->send( 'GET', '/updates', $params )->get_status() );
			$this->assertSame( 400, $this->send( 'PUT', '', $params + array( 'status' => 'live' ) )->get_status() );
		}
		$this->assertSame( 200, $this->send( 'GET', '/updates', array( 'post' => $this->post_id ) )->get_status() );
	}

	/**
	 * WordPress matches routes without regard to case, but an ID in capitals is refused.
	 */
	public function test_uppercase_id_is_refused() {
		wp_set_current_user( $this->author );
		$request = new WP_REST_Request( 'POST', '/gaffr/v1/liveblogs/' . $this->post_id . '/' . strtoupper( self::ID ) . '/entries' );
		$request->set_param( 'content', 'Hello' );
		$this->assertSame( 403, rest_do_request( $request )->get_status() );
	}

	/**
	 * Entries that were stored by other means, such as an import, reach the editor clean.
	 */
	public function test_editor_route_sanitizes() {
		wp_set_current_user( $this->author );
		self::factory()->post->create(
			array(
				'post_type'    => 'gaffr_entry',
				'post_parent'  => $this->post_id,
				'post_content' => '<img src=x onerror=x()>Raw',
				'meta_input'   => array( '_gaffr_liveblog' => self::ID ),
			)
		);
		$this->assertSame( 'Raw', $this->send( 'GET' )->get_data()['entries'][0]['content'] );
	}

	/**
	 * Errors are not kept by caches.
	 */
	public function test_errors_are_not_cached() {
		$request  = new WP_REST_Request( 'GET', '/gaffr/v1/liveblogs/999999/' . self::ID . '/updates' );
		$response = apply_filters( 'rest_post_dispatch', rest_do_request( $request ), rest_get_server(), $request ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals
		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'no-store', $response->get_headers()['Cache-Control'] );
	}

	/**
	 * Changes and order survive both ends of daylight saving time.
	 */
	public function test_daylight_saving_time() {
		update_option( 'timezone_string', 'Europe/London' );

		$entry   = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Skipped hour' ) );
		$skipped = strtotime( '2026-03-29 01:30:00 UTC' );
		$this->set_modified( $entry['id'], $skipped );
		$this->assertCount( 1, gaffr_get_entries( $this->post_id, self::ID, array( 'since' => $skipped ) ) );

		$repeated = strtotime( '2026-10-25 00:50:00 UTC' );
		$post     = $this->make_post();
		foreach ( array( 'First', 'Second' ) as $index => $content ) {
			gaffr_save_entry(
				$post,
				self::ID,
				array(
					'content' => $content,
					'date'    => $repeated + 20 * MINUTE_IN_SECONDS * $index,
				)
			);
		}
		$this->assertSame( array( 'First', 'Second' ), wp_list_pluck( gaffr_get_entries( $post, self::ID, array( 'order' => 'asc' ) ), 'content' ) );
		$this->assertSame( array( 'Second', 'First' ), wp_list_pluck( gaffr_get_entries( $post, self::ID ), 'content' ) );
	}

	/**
	 * The body of a photo without text is what the photo shows, or is left out.
	 */
	public function test_photo_in_structured_data() {
		$image = self::factory()->attachment->create_object( 'photo.jpg', 0, array( 'post_mime_type' => 'image/jpeg' ) );
		$entry = gaffr_save_entry( $this->post_id, self::ID, array( 'image' => $image ) );
		$read  = function () use ( $entry ) {
			return gaffr_get_schema( $this->post_id, self::ID, gaffr_get_state( $this->post_id, self::ID ), array( $entry ), array( 'labels' => array() ) )['liveBlogUpdate'][0];
		};
		$this->assertArrayNotHasKey( 'articleBody', $read() );
		update_post_meta( $image, '_wp_attachment_image_alt', 'The teams walk out' );
		$this->assertSame( 'The teams walk out', $read()['articleBody'] );
	}

	/**
	 * An entry that was published late can be put in its place, and open pages hear
	 * about it. It never goes to the future, where WordPress would hide it.
	 */
	public function test_publishing_time() {
		wp_set_current_user( $this->author );
		$late  = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Late' ) );
		$other = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Other' ) );
		$move  = function ( $data ) use ( $late ) {
			return $this->send( 'PUT', '/entries/' . $late['id'], $data )->get_data();
		};
		$moved = $move( array( 'date' => time() - HOUR_IN_SECONDS ) );
		$this->assertSame( array( $other['id'], $late['id'] ), wp_list_pluck( gaffr_get_entries( $this->post_id, self::ID ), 'id' ) );
		$this->assertNotSame( $late['version'], $moved['version'] );

		$this->assertSame( $moved['date'], $move( array( 'content' => 'Edited' ) )['date'] );
		$future = $move( array( 'date' => time() + HOUR_IN_SECONDS ) );
		$this->assertEqualsWithDelta( time(), $future['date'], 2 );
		$this->assertSame( 'publish', get_post_status( $late['id'] ) );
	}

	/**
	 * Editors of the post can list what was deleted, latest first, and bring it back.
	 */
	public function test_deleted_entries() {
		$ids = array();
		foreach ( array( 'First', 'Second', 'Kept' ) as $content ) {
			$ids[ $content ] = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => $content ) )['id'];
		}
		gaffr_set_entry_deleted( $this->post_id, self::ID, $ids['Second'], true );
		gaffr_set_entry_deleted( $this->post_id, self::ID, $ids['First'], true );
		$this->set_modified( $ids['Second'], time() - 60 );
		$list = function () {
			return $this->send( 'GET', '/entries', array( 'deleted' => true ) );
		};
		$this->assertSame( 401, $list()->get_status() );
		wp_set_current_user( $this->author );
		$this->assertSame( array( 'First', 'Second' ), wp_list_pluck( $list()->get_data(), 'content' ) );
		$this->send( 'POST', '/entries/' . $ids['First'] . '/restore' );
		$this->assertSame( array( 'Second' ), wp_list_pluck( $list()->get_data(), 'content' ) );
	}

	/**
	 * Images do not add queries for each entry.
	 */
	public function test_image_queries() {
		$count = function ( $images ) {
			$post = $this->make_post();
			for ( $i = 0; $i < $images; $i++ ) {
				$image = self::factory()->attachment->create_object( 'image-' . $i . '.jpg', 0, array( 'post_mime_type' => 'image/jpeg' ) );
				gaffr_save_entry( $post, self::ID, array( 'image' => $image ) );
			}
			wp_cache_flush();
			get_option( 'home' );
			$before = get_num_queries();
			$this->send( 'GET', '/updates', array(), $post );
			return get_num_queries() - $before;
		};
		$this->assertSame( $count( 2 ), $count( 8 ) );
	}

	/**
	 * What is heard after the name of a tab has the plural forms of the language, and a word of
	 * its own for entries and for scores.
	 */
	public function test_new_in_a_tab() {
		add_filter(
			'ngettext_with_context',
			static fn( $text, $single, $plural, $count, $context ) => ', %s ' . $context . ( 1 === $count ? ' one' : ' many' ),
			10,
			5
		);
		$this->assertSame( array( ', 1 entries one', ', 2 entries many' ), array_slice( gaffr_get_new_entries_labels(), 0, 2 ) );
		$scores = gaffr_competition_script_data( array() )['strings']['tabNew'];
		$this->assertSame( array( ', 1 scores one', ', 2 scores many' ), array_slice( $scores, 0, 2 ) );
		$this->assertSame( ', more than 20 new', end( $scores ) );
	}

	/**
	 * An apostrophe becomes a prime after a minute, not inside a word.
	 */
	public function test_minute_prime() {
		$this->assertSame( '45+2&#8242; from the 1990&#039;s', gaffr_minute( "45+2' from the 1990's" ) );
	}

	/**
	 * The feed has every kind of time label, so that its column has room for the widest.
	 */
	public function test_data_minutes() {
		foreach ( array( "9'", "8'", '7" <b>x</b> & \'y\'' ) as $age => $minute ) {
			gaffr_save_entry(
				$this->post_id,
				self::ID,
				array(
					'content' => 'Entry',
					'minute'  => $minute,
					'date'    => time() - $age * 60,
				)
			);
		}
		$GLOBALS['post'] = get_post( $this->post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$html            = do_blocks( $GLOBALS['post']->post_content );
		$this->assertSame( 1, preg_match( '/ data-minutes="([^"<>]*)"/', $html, $found ) );
		$this->assertSame(
			array( "0\u{2032}", "0\" x & 'y'" ),
			explode( "\n", html_entity_decode( $found[1], ENT_QUOTES | ENT_HTML5 ) )
		);
	}

	/**
	 * An untouched scoreboard prints nothing, unless a live blog can fill it in.
	 */
	public function test_untouched_scoreboard() {
		$render = static function ( $attributes ) {
			return do_blocks( get_comment_delimited_block_content( 'gaffr/scoreboard', $attributes, '' ) );
		};
		$this->assertSame( '', $render( array() ) );

		$crest = array( 'url' => 'https://example.org/crest.svg' );
		foreach ( array(
			array( 'awayName' => 'Visitors' ),
			array( 'homeScore' => '0' ),
			array( 'status' => '7:30 PM' ),
			array( 'awayScorers' => array( array( 'text' => 'Scorer' ) ) ),
			array( 'venue' => 'The ground' ),
			array( 'homeCrest' => $crest ),
		) as $attributes ) {
			$this->assertStringContainsString( 'gaffr-scoreboard__board', $render( $attributes ), wp_json_encode( $attributes ) );
		}

		$this->go_to( get_permalink( $this->post_id ) );
		the_post();
		$this->assertStringContainsString( 'data-gaffr-follows', $render( array( 'liveblogId' => self::ID ) ) );
	}

	/**
	 * Live blog entries are published content, so a plain uninstall keeps them.
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_uninstall_keeps_entries() {
		define( 'WP_UNINSTALL_PLUGIN', 'gaffr/gaffr.php' );
		$entry = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Kept' ) );
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );

		require dirname( __DIR__, 2 ) . '/uninstall.php';

		wp_cache_flush();
		$this->assertSame( 'Kept', get_post( $entry['id'] )->post_content );
		$this->assertSame( 'live', gaffr_get_state( $this->post_id, self::ID )['status'] );
	}

	/**
	 * Search engines get the live blog of the page's own post only.
	 */
	public function test_structured_data_of_own_post_only() {
		$entry   = gaffr_save_entry( $this->post_id, self::ID, array( 'content' => 'Text' ) );
		$collect = function () use ( $entry ) {
			$GLOBALS['gaffr_schema'] = array();
			gaffr_collect_schema( $this->post_id, self::ID, gaffr_get_state( $this->post_id, self::ID ), array( $entry ), array( 'labels' => array() ) );
			return array_keys( $GLOBALS['gaffr_schema'] );
		};
		$this->go_to( get_permalink( $this->make_post() ) );
		$this->assertSame( array(), $collect() );
		$this->go_to( get_permalink( $this->post_id ) );
		$this->assertSame( array( self::ID ), $collect() );
		$GLOBALS['gaffr_schema'] = array();
	}

	/**
	 * Uninstalling removes the data of every site.
	 *
	 * @runInSeparateProcess
	 * @preserveGlobalState disabled
	 */
	public function test_uninstall() {
		global $wpdb;
		define( 'WP_UNINSTALL_PLUGIN', 'gaffr/gaffr.php' );
		define( 'GAFFR_REMOVE_DATA', true );
		$sites = array( get_current_blog_id() );
		if ( is_multisite() ) {
			$sites[] = self::factory()->blog->create();
		}
		$run = function ( $callback ) use ( $sites ) {
			foreach ( $sites as $site ) {
				if ( is_multisite() ) {
					switch_to_blog( $site );
				}
				$callback();
				if ( is_multisite() ) {
					restore_current_blog();
				}
			}
		};
		$run(
			function () {
				$post = $this->make_post();
				gaffr_save_entry( $post, self::ID, array( 'content' => 'Gone' ) );
				gaffr_update_state( $post, self::ID, array( 'status' => 'live' ) );
			}
		);
		require dirname( __DIR__, 2 ) . '/uninstall.php';
		$run(
			function () use ( $wpdb ) {
				$this->assertSame( '0', $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts} WHERE post_type = 'gaffr_entry'" ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
				$this->assertSame( '0', $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->postmeta} WHERE meta_key LIKE '\_gaffr%'" ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			}
		);
	}
}
