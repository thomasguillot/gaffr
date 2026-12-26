<?php
/**
 * Tests how the answers to readers' polls are kept and renewed.
 *
 * @package gaffr
 */

/**
 * Cache tests.
 */
class Gaffr_Cache_Test extends WP_UnitTestCase {

	const ID = 'test-liveblog-1';

	/**
	 * Post that contains the block.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * Create a published post with a live blog.
	 */
	public function set_up() {
		parent::set_up();
		$this->post_id = self::factory()->post->create( array( 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"' . self::ID . '"} /-->' ) );
	}

	/**
	 * Ask for updates, as a reader's page does.
	 *
	 * @param array  $params Parameters.
	 * @param string $etag   If-None-Match header.
	 * @return WP_REST_Response
	 */
	private function poll( $params = array(), $etag = '' ) {
		$request = new WP_REST_Request( 'GET', '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::ID . '/updates' );
		$request->set_query_params( $params );
		if ( $etag ) {
			$request->set_header( 'If-None-Match', $etag );
		}
		return rest_do_request( $request );
	}

	/**
	 * Publish an entry.
	 *
	 * @param string $content Text.
	 * @return array
	 */
	private function publish( $content = 'Hello' ) {
		return gaffr_save_entry( $this->post_id, self::ID, array( 'content' => $content ) );
	}

	/**
	 * Count the queries for entries that a callback makes.
	 *
	 * @param callable $callback Callback.
	 * @return int
	 */
	private function count_entry_queries( $callback ) {
		$count  = 0;
		$filter = static function ( $query ) use ( &$count ) {
			$count += false === strpos( $query, 'gaffr_entry' ) ? 0 : 1;
			return $query;
		};
		add_filter( 'query', $filter );
		$callback();
		remove_filter( 'query', $filter );
		return $count;
	}

	/**
	 * Every kind of change reaches the very next poll, with a higher revision.
	 */
	public function test_every_change_is_in_the_next_answer() {
		$entry   = $this->publish();
		$edit    = function ( $data ) use ( $entry ) {
			gaffr_save_entry( $this->post_id, self::ID, $data, $entry['id'] );
		};
		$state   = function ( $changes ) {
			gaffr_update_state( $this->post_id, self::ID, $changes );
		};
		$html    = static function ( $data ) {
			return implode( wp_list_pluck( $data['entries'], 'html' ) );
		};
		$changes = array(
			'edit'    => array(
				function () use ( $edit ) {
					$edit( array( 'content' => 'Edited' ) );
				},
				static function ( $data ) use ( $html ) {
					return false !== strpos( $html( $data ), 'Edited' );
				},
			),
			'pin'     => array(
				function () use ( $edit ) {
					$edit( array( 'pinned' => true ) );
				},
				static function ( $data ) {
					return '' !== $data['keyEvents'];
				},
			),
			'status'  => array(
				function () use ( $state ) {
					$state( array( 'status' => 'live' ) );
				},
				static function ( $data ) {
					return 'live' === $data['status'];
				},
			),
			'labels'  => array(
				function () use ( $state ) {
					$state( array( 'labels' => array( 'goal' => 'Try' ) ) );
				},
				static function ( $data ) {
					return 'Try' === $data['labels']->goal;
				},
			),
			'score'   => array(
				function () {
					gaffr_update_score( $this->post_id, self::ID, array( 'homeScore' => '3' ) );
				},
				static function ( $data ) {
					return '3' === ( $data['score']['home'] ?? '' );
				},
			),
			'delete'  => array(
				function () use ( $entry ) {
					gaffr_set_entry_deleted( $this->post_id, self::ID, $entry['id'], true );
				},
				static function ( $data ) {
					return array() === $data['ids'];
				},
			),
			'restore' => array(
				function () use ( $entry ) {
					gaffr_set_entry_deleted( $this->post_id, self::ID, $entry['id'], false );
				},
				static function ( $data ) use ( $entry ) {
					return array( $entry['id'] ) === $data['ids'];
				},
			),
			'erase'   => array(
				function () use ( $entry ) {
					wp_delete_post( $entry['id'], true );
				},
				static function ( $data ) {
					return array() === $data['ids'];
				},
			),
		);

		$before = $this->poll()->get_data();
		foreach ( $changes as $name => list( $change, $is_visible ) ) {
			$this->assertFalse( $is_visible( $before ), $name );
			$change();
			$after = $this->poll()->get_data();
			$this->assertTrue( $is_visible( $after ), $name );
			$this->assertGreaterThan( $before['revision'], $after['revision'], $name );
			$before = $after;
		}
	}

	/**
	 * A poll without news makes no queries for entries, also on a site without
	 * an object cache, where every request starts with an empty one.
	 */
	public function test_unchanged_poll_reads_no_entries() {
		$this->publish();
		$this->poll();
		wp_cache_flush();
		$this->assertSame(
			0,
			$this->count_entry_queries(
				function () {
					$this->assertCount( 1, $this->poll()->get_data()['entries'] );
				}
			)
		);
	}

	/**
	 * Raising the revision counts in the database, not from a copy that another
	 * editor's change has made out of date.
	 */
	public function test_two_editors_at_once() {
		global $wpdb;
		$this->publish();
		$first = gaffr_get_revision( $this->post_id );
		get_post_meta( $this->post_id );
		$wpdb->update( $wpdb->postmeta, array( 'meta_value' => $first + 1 ), array( 'meta_key' => GAFFR_REVISION_KEY ) ); // phpcs:ignore WordPress.DB
		gaffr_raise_revision( $this->post_id );
		$this->assertSame( $first + 2, gaffr_get_revision( $this->post_id ) );
	}

	/**
	 * The shared answer holds the latest changes and says how far back it goes.
	 */
	public function test_latest_changes() {
		global $wpdb;
		$start = time() - 1000;
		$ids   = array();
		for ( $i = 0; $i < GAFFR_LATEST_CHANGES + 5; $i++ ) {
			$ids[] = $this->publish( 'Entry ' . $i )['id'];
			$wpdb->update( $wpdb->posts, array( 'post_modified_gmt' => gmdate( 'Y-m-d H:i:s', $start + $i * 20 ) ), array( 'ID' => $ids[ $i ] ) ); // phpcs:ignore WordPress.DB
			clean_post_cache( $ids[ $i ] );
		}
		gaffr_raise_revision( $this->post_id );

		$data = $this->poll()->get_data();
		$this->assertSame( array_slice( $ids, 5 ), wp_list_pluck( $data['entries'], 'id' ) );
		$this->assertSame( $ids, $data['ids'] );
		$this->assertSame( $start + 4 * 20 + 1 + GAFFR_CURSOR_OVERLAP, $data['from'] );

		// A page just below that point is told to ask again, and gets the rest.
		$behind = $this->poll( array( 'since' => $data['from'] - 1 ) )->get_data();
		$this->assertContains( $ids[4], wp_list_pluck( $behind['entries'], 'id' ) );
		$this->assertSame( 0, $behind['from'] );
	}

	/**
	 * The latest changes are the latest ones while the clocks go back, too.
	 */
	public function test_latest_changes_in_repeated_hour() {
		global $wpdb;
		update_option( 'timezone_string', 'Europe/London' );
		$first = strtotime( '2026-10-25 00:50:00 UTC' );
		$ids   = array();
		foreach ( array( $first, $first + 20 * MINUTE_IN_SECONDS ) as $time ) {
			$id     = $this->publish()['id'];
			$ids[]  = $id;
			$values = array(
				'post_modified'     => wp_date( 'Y-m-d H:i:s', $time ),
				'post_modified_gmt' => gmdate( 'Y-m-d H:i:s', $time ),
			);
			$wpdb->update( $wpdb->posts, $values, array( 'ID' => $id ) ); // phpcs:ignore WordPress.DB
			clean_post_cache( $id );
		}
		$this->assertSame( array( $ids[1] ), wp_list_pluck( gaffr_get_entries( $this->post_id, self::ID, array( 'latest' => 1 ) ), 'id' ) );
	}

	/**
	 * A page that has the answer already gets a 304, also when a server that
	 * compresses has changed the tag.
	 */
	public function test_not_modified() {
		$this->publish();
		$etag = $this->poll()->get_headers()['ETag'];
		foreach ( array( $etag, 'W/' . $etag, str_replace( '"', '', $etag ) . '-gzip"' ) as $sent ) {
			$response = $this->poll( array(), $sent );
			$this->assertSame( 304, $response->get_status() );
			$this->assertNull( $response->get_data() );
			$this->assertSame( $etag, $response->get_headers()['ETag'] );
		}
		$this->publish();
		$this->assertSame( 200, $this->poll( array(), $etag )->get_status() );
	}

	/**
	 * Shared caches may keep what everyone sees, and nothing made for a user.
	 */
	public function test_cache_control() {
		$this->assertSame( 'public, max-age=0, s-maxage=10, stale-if-error=300', $this->poll()->get_headers()['Cache-Control'] );

		add_filter(
			'gaffr_updates_max_age',
			static function () {
				return 2;
			}
		);
		$this->assertStringContainsString( 's-maxage=2,', $this->poll()->get_headers()['Cache-Control'] );

		wp_set_current_user( self::factory()->user->create() );
		$this->assertSame( 'private, no-store', $this->poll()->get_headers()['Cache-Control'] );
	}

	/**
	 * Send a request the way a web server does.
	 *
	 * @param array  $server Entries of $_SERVER to add or replace.
	 * @param string $body   Request body.
	 * @param array  $query  Query parameters to add.
	 * @return Spy_REST_Server With what was sent.
	 */
	private function serve( $server = array(), $body = '', $query = array() ) {
		$previous = array( $_SERVER, $_GET ); // phpcs:ignore WordPress.Security.NonceVerification
		$_SERVER  = array_merge( $_SERVER, array( 'REQUEST_METHOD' => 'GET' ), $server );
		$_GET     = $query + array(
			'time'  => 'label',
			'kinds' => '1',
		);

		$GLOBALS['HTTP_RAW_POST_DATA'] = $body; // phpcs:ignore PHPCompatibility.Variables.RemovedPredefinedGlobalVariables, WordPress.NamingConventions.PrefixAllGlobals
		$GLOBALS['wp_rest_server']     = new Spy_REST_Server(); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		do_action( 'rest_api_init', $GLOBALS['wp_rest_server'] ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals
		$spy = $GLOBALS['wp_rest_server'];
		$spy->serve_request( '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::ID . '/updates' );

		list( $_SERVER, $_GET ) = $previous;
		unset( $GLOBALS['HTTP_RAW_POST_DATA'], $GLOBALS['wp_rest_server'] );
		return $spy;
	}

	/**
	 * Requests for the readers' URL that try to change its answer.
	 *
	 * @return array[]
	 */
	public function data_same_url() {
		$json   = array( 'CONTENT_TYPE' => 'application/json' );
		$shared = array(
			'accept'          => array( 'HTTP_ACCEPT' => 'text/html' ),
			'accept-language' => array( 'HTTP_ACCEPT_LANGUAGE' => 'fr' ),
			'cookies'         => array( 'HTTP_COOKIE' => 'wp_lang=fr_FR; wp-postpass_x=y' ),
			'origin'          => array( 'HTTP_ORIGIN' => 'https://other.example' ),
			'only the type'   => $json,
		);
		$cases  = array(
			'form body'    => array( array( 'CONTENT_TYPE' => 'application/x-www-form-urlencoded' ), 'since=4000000000&_fields=x' ),
			'empty object' => array( $json, '{}' ),
			'HEAD'         => array( array( 'REQUEST_METHOD' => 'HEAD' ), '' ),
			'POST as GET'  => array( array( 'REQUEST_METHOD' => 'POST' ), '', false, array( '_method' => 'GET' ) ),
			'wrong nonce'  => array( array( 'HTTP_X_WP_NONCE' => 'wrong' ), '' ),
		);
		foreach ( $shared as $name => $server ) {
			$cases[ $name ] = array( $server, '', true );
		}
		foreach ( array( 'GET', 'HEAD', 'OPTIONS', 'POST', 'DELETE' ) as $method ) {
			$cases[ 'override ' . $method ] = array( array( 'HTTP_X_HTTP_METHOD_OVERRIDE' => $method ), '' );
		}
		foreach ( array(
			'since'     => 4000000000,
			'time'      => 'clock',
			'kinds'     => false,
			'timeline'  => true,
			'post'      => 1,
			'_fields'   => 'x',
			'_envelope' => 1,
			'_method'   => 'HEAD',
			'_jsonp'    => 'x',
			'_locale'   => 'user',
			'_pretty'   => 1,
		) as $param => $value ) {
			$cases[ 'body with ' . $param ] = array( $json, wp_json_encode( array( $param => $value ) ) );
		}
		return $cases;
	}

	/**
	 * A shared cache is only ever allowed to keep the answer that belongs to the URL.
	 *
	 * @dataProvider data_same_url
	 *
	 * @param array  $server    Entries of $_SERVER.
	 * @param string $body      Request body.
	 * @param bool   $is_shared Whether the request is as good as a reader's.
	 * @param array  $query     Query parameters to add.
	 */
	public function test_shared_answer_cannot_be_replaced( $server, $body, $is_shared = false, $query = array() ) {
		gaffr_save_entry(
			$this->post_id,
			self::ID,
			array(
				'content' => 'Hello',
				'minute'  => '12',
				'kind'    => 'goal',
			)
		);
		$plain = $this->serve();
		$this->assertStringStartsWith( 'public', $plain->sent_headers['Cache-Control'] );
		$this->assertStringContainsString( 'Hello', $plain->sent_body );

		$sent = $this->serve( $server, $body, $query );
		if ( $is_shared ) {
			foreach ( array( 'Cache-Control', 'Access-Control-Allow-Origin' ) as $header ) {
				$this->assertSame( $plain->sent_headers[ $header ], $sent->sent_headers[ $header ] );
			}
			$this->assertSame( $plain->sent_body, $sent->sent_body );
		} else {
			$this->assertStringContainsString( 'no-store', $sent->sent_headers['Cache-Control'] );
			$this->assertStringNotContainsString( 'public', $sent->sent_headers['Cache-Control'] );
		}
		$this->assertSame( $plain->sent_body, $this->serve()->sent_body );
	}

	/**
	 * What a filter shows someone who is logged in is not kept for others.
	 */
	public function test_answers_are_not_shared_with_users() {
		add_filter(
			'wp_get_attachment_image',
			static function ( $html ) {
				return $html . ( is_user_logged_in() ? ' for members' : '' );
			}
		);
		$image = self::factory()->attachment->create_object( 'image.jpg', 0, array( 'post_mime_type' => 'image/jpeg' ) );
		gaffr_save_entry( $this->post_id, self::ID, array( 'image' => $image ) );

		wp_set_current_user( self::factory()->user->create() );
		$this->assertStringContainsString( 'for members', $this->poll()->get_data()['entries'][0]['html'] );
		wp_set_current_user( 0 );
		$this->assertStringNotContainsString( 'for members', $this->poll()->get_data()['entries'][0]['html'] );
	}

	/**
	 * A stored answer is not given out once the live blog is no longer public.
	 */
	public function test_stored_answer_stays_private() {
		$public = get_post( $this->post_id, ARRAY_A );
		$this->publish( 'Secret' );
		foreach ( array(
			array( 'post_password' => 'sesame' ),
			array( 'post_status' => 'draft' ),
			array( 'post_status' => 'private' ),
			array( 'post_status' => 'trash' ),
			array( 'post_content' => 'No block' ),
		) as $change ) {
			$this->assertSame( 200, $this->poll()->get_status() );
			wp_update_post( array( 'ID' => $this->post_id ) + $change );
			$this->assertSame( 404, $this->poll()->get_status(), wp_json_encode( $change ) );
			wp_update_post( wp_slash( $public ) );
		}
	}

	/**
	 * A change to a setting that is part of the markup makes a new answer.
	 */
	public function test_settings_are_part_of_the_answer() {
		$this->publish();
		$before = $this->poll()->get_data()['entries'][0]['html'];
		update_option( 'time_format', '\\a\\t H:i' );
		$this->assertNotSame( $before, $this->poll()->get_data()['entries'][0]['html'] );
	}

	/**
	 * While one request makes a new answer, others get the previous one, which
	 * caches may hardly keep.
	 */
	public function test_one_request_makes_the_answer() {
		$this->publish( 'First' );
		$before = $this->poll()->get_data();
		$this->publish( 'Second' );

		$nested = null;
		$filter = function ( $order ) use ( &$filter, &$nested ) {
			remove_filter( 'posts_orderby', $filter );
			$nested = $this->poll();
			return $order;
		};
		add_filter( 'posts_orderby', $filter );
		$after = $this->poll()->get_data();

		$this->assertCount( 2, $after['entries'] );
		$this->assertSame( $before['revision'], $nested->get_data()['revision'] );
		$this->assertSame( 'public, max-age=0, s-maxage=1', $nested->get_headers()['Cache-Control'] );
		$this->assertSame( $after['revision'], $this->poll()->get_data()['revision'] );
	}

	/**
	 * Hosts hear about changes, and about a post that closes to the public.
	 */
	public function test_purge_action() {
		$urls = array();
		add_action(
			'gaffr_updates_changed',
			static function ( $post_id, $url ) use ( &$urls ) {
				$urls[] = $url;
			},
			10,
			2
		);
		$this->publish();
		$this->assertSame( array( rest_url( 'gaffr/v1/liveblogs/' . $this->post_id . '/' ) ), $urls );

		wp_update_post(
			array(
				'ID'         => $this->post_id,
				'post_title' => 'New title',
			)
		);
		$this->assertCount( 1, $urls );
		wp_update_post(
			array(
				'ID'          => $this->post_id,
				'post_status' => 'draft',
			)
		);
		$this->assertCount( 2, $urls );
	}

	/**
	 * The page prints the revision it shows.
	 */
	public function test_revision_in_page() {
		$this->publish();
		$GLOBALS['post'] = get_post( $this->post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$processor       = new WP_HTML_Tag_Processor( do_blocks( $GLOBALS['post']->post_content ) );
		$processor->next_tag( array( 'class_name' => 'wp-block-gaffr-liveblog' ) );
		$config = json_decode( $processor->get_attribute( 'data-gaffr-liveblog' ), true );
		$this->assertSame( $this->poll()->get_data()['revision'], $config['revision'] );
	}

	/**
	 * Deleting a post leaves no revision behind, and does not purge once per entry.
	 */
	public function test_deleted_post_leaves_nothing() {
		global $wpdb;
		$this->publish();
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );
		$purges = did_action( 'gaffr_updates_changed' );
		wp_delete_post( $this->post_id, true );
		$this->assertSame( $purges, did_action( 'gaffr_updates_changed' ) );
		$this->assertSame( '0', $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->postmeta} WHERE post_id = %d", $this->post_id ) ) ); // phpcs:ignore WordPress.DB
	}
}
