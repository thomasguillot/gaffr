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
	 * A revision that was read before a change is not what is read after it.
	 */
	public function test_meta_cache_has_the_raised_revision() {
		gaffr_raise_revision( $this->post_id );
		$before = (int) get_post_meta( $this->post_id, GAFFR_REVISION_KEY, true );
		gaffr_raise_revision( $this->post_id );
		$this->assertSame( $before + 1, (int) get_post_meta( $this->post_id, GAFFR_REVISION_KEY, true ) );
	}

	/**
	 * All parts of an answer come from one list of entries, next to the latest
	 * changes, and so does everything on a page that follows the live blog, next to
	 * the time of the last change. A change in the same request is not missed.
	 */
	public function test_entries_are_read_once() {
		$lineup = '<!-- wp:gaffr/lineup {"players":[{"name":"Pellwick"}]} /-->';
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => '<!-- wp:gaffr/scoreboard /-->' . get_post( $this->post_id )->post_content . '<!-- wp:gaffr/timeline /-->' . $lineup . $lineup,
			)
		);
		$goal = function () {
			gaffr_save_entry(
				$this->post_id,
				self::ID,
				array(
					'kind'   => 'goal',
					'team'   => 'home',
					'player' => 'Pellwick',
					'pinned' => true,
				)
			);
		};
		$goal();
		$GLOBALS['post'] = get_post( $this->post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

		$html = '';
		$page = static function () use ( &$html ) {
			$html = do_blocks( $GLOBALS['post']->post_content );
		};
		$data = array();
		$poll = function () use ( &$data ) {
			$data = $this->poll( array( 'timeline' => 1 ) )->get_data();
		};
		foreach ( array( 1, 2 ) as $goals ) {
			wp_cache_flush();
			$this->assertSame( 2, $this->count_entry_queries( $page ) );
			$this->assertStringContainsString( '__digits">' . $goals . '<', $html );
			wp_cache_flush();
			$this->assertSame( 2, $this->count_entry_queries( $poll ) );
			$this->assertSame( (string) $goals, $data['score']['home'] );
			$this->assertSame( $goals, substr_count( $data['timeline'], '<li' ) );
			$this->assertCount( $goals, $data['ids'] );
			$goal();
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
	 * Mark the stored answers as due, as if the minute had passed.
	 */
	private function let_answers_run_out() {
		global $wpdb;
		foreach ( $wpdb->get_col( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE '\_transient\_gaffr\_updates\_%'" ) as $option ) { // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$name = substr( $option, strlen( '_transient_' ) );
			set_transient( $name, array( 'due' => time() ) + get_transient( $name ), HOUR_IN_SECONDS );
		}
	}

	/**
	 * An answer made while a database replica was behind is right a minute later,
	 * although nothing told WordPress that its caches are wrong.
	 */
	public function test_answer_heals_after_a_lagging_replica() {
		global $wpdb;
		$entry = $this->publish( 'Behind' );
		gaffr_update_score( $this->post_id, self::ID, array( 'homeScore' => '1' ) );
		$this->poll();

		$score = maybe_serialize( array( 'homeScore' => '2' ) );
		// phpcs:disable WordPress.DB
		$wpdb->update( $wpdb->posts, array( 'post_content' => 'Caught up' ), array( 'ID' => $entry['id'] ) );
		$wpdb->update(
			$wpdb->postmeta,
			array( 'meta_value' => '1' ),
			array(
				'post_id'  => $entry['id'],
				'meta_key' => '_gaffr_pinned',
			)
		);
		$wpdb->update( $wpdb->postmeta, array( 'meta_value' => $score ), array( 'meta_key' => '_gaffr_liveblog_score_' . self::ID ) );
		$wpdb->query( "INSERT INTO {$wpdb->posts} (post_type, post_status, post_parent, post_content, post_title, post_excerpt, to_ping, pinged, post_content_filtered, post_date, post_date_gmt, post_modified, post_modified_gmt) SELECT post_type, post_status, post_parent, 'Second', '', '', '', '', '', post_date, post_date_gmt, post_modified, post_modified_gmt FROM {$wpdb->posts} WHERE ID = {$entry['id']}" );
		$second = $wpdb->insert_id;
		$wpdb->insert(
			$wpdb->postmeta,
			array(
				'post_id'    => $second,
				'meta_key'   => '_gaffr_liveblog',
				'meta_value' => self::ID,
			)
		);
		// phpcs:enable

		$this->let_answers_run_out();
		$data = $this->poll()->get_data();
		$this->assertSame( array( $entry['id'], $second ), $data['ids'] );
		$this->assertStringContainsString( 'Caught up', $data['entries'][0]['html'] );
		$this->assertStringContainsString( 'is-pinned', $data['entries'][0]['html'] );
		$this->assertStringContainsString( 'Caught up', $data['keyEvents'] );
		$this->assertSame( '2', $data['score']['home'] );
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
		$this->assertSame( 'public, max-age=0, s-maxage=10, stale-if-error=60', $this->poll()->get_headers()['Cache-Control'] );

		add_filter(
			'gaffr_updates_max_age',
			static function () {
				return 2;
			}
		);
		add_filter( 'gaffr_updates_stale_if_error', '__return_zero' );
		$this->assertSame( 'public, max-age=0, s-maxage=2, stale-if-error=0', $this->poll()->get_headers()['Cache-Control'] );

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
	 * A body does not change what the URL asks for.
	 */
	public function test_options_come_from_the_url() {
		$this->publish();
		$body = wp_json_encode(
			array(
				'since'    => 4000000000,
				'time'     => 'clock',
				'timeline' => true,
			)
		);
		$this->assertSame( $this->serve()->sent_body, $this->serve( array( 'CONTENT_TYPE' => 'application/json' ), $body )->sent_body );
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
	 * While one request makes a new answer, after a change or when the minute has
	 * passed, others get the previous one, which caches may hardly keep.
	 */
	public function test_one_request_makes_the_answer() {
		$this->publish( 'First' );
		$reasons = array(
			'change' => function () {
				$this->publish( 'Second' );
			},
			'minute' => function () {
				$this->let_answers_run_out();
			},
		);
		foreach ( $reasons as $name => $make_due ) {
			$before = $this->poll()->get_data();
			$make_due();

			$builds = 0;
			$nested = null;
			$filter = function ( $order ) use ( &$builds, &$nested ) {
				++$builds;
				if ( 1 === $builds ) {
					$nested = $this->poll();
				}
				return $order;
			};
			add_filter( 'posts_orderby', $filter );
			$after = $this->poll()->get_data();
			remove_filter( 'posts_orderby', $filter );

			$this->assertSame( gaffr_get_revision( $this->post_id ), $after['revision'], $name );
			$this->assertSame( $before['revision'], $nested->get_data()['revision'], $name );
			$this->assertSame( 'public, max-age=0, s-maxage=1', $nested->get_headers()['Cache-Control'], $name );
			$this->assertSame( 0, $this->count_entry_queries( array( $this, 'poll' ) ), $name );
		}
	}

	/**
	 * A cursor that a page sends is not a reason to store another answer.
	 */
	public function test_answers_to_cursors_are_not_stored() {
		$this->publish();
		$builds = 0;
		add_action(
			'pre_get_posts',
			static function () use ( &$builds ) {
				++$builds;
			}
		);
		foreach ( array(
			5 => true,
			0 => false,
		) as $since => $is_made_again ) {
			$this->poll( array( 'since' => $since ) );
			$builds = 0;
			$this->poll( array( 'since' => $since ) );
			$this->assertSame( $is_made_again, $builds > 0, 'since ' . $since );
		}
	}

	/**
	 * Hosts hear once about every change, and about a post that closes to the
	 * public, loses the block or is deleted for good.
	 */
	public function test_purge_action() {
		$urls    = array();
		$is_gone = false;
		add_action(
			'gaffr_updates_changed',
			static function ( $post_id, $url ) use ( &$urls, &$is_gone ) {
				$urls[]  = $url;
				$is_gone = ! get_post( $post_id );
			},
			10,
			2
		);
		$update  = function ( $fields ) {
			wp_update_post( array( 'ID' => $this->post_id ) + $fields );
		};
		$changes = array(
			'entry'    => array(
				2,
				function () {
					$this->publish();
					$this->publish();
				},
			),
			'title'    => array(
				0,
				static function () use ( $update ) {
					$update( array( 'post_title' => 'New title' ) );
				},
			),
			'password' => array(
				1,
				static function () use ( $update ) {
					$update( array( 'post_password' => 'sesame' ) );
				},
			),
			'draft'    => array(
				1,
				static function () use ( $update ) {
					$update( array( 'post_status' => 'draft' ) );
				},
			),
			'block'    => array(
				1,
				static function () use ( $update ) {
					$update( array( 'post_content' => 'No block' ) );
				},
			),
			'deletion' => array(
				1,
				function () {
					wp_delete_post( $this->post_id, true );
				},
			),
		);
		foreach ( $changes as $name => list( $expected, $change ) ) {
			$urls = array();
			$change();
			$this->assertSame( array_fill( 0, $expected, rest_url( 'gaffr/v1/liveblogs/' . $this->post_id . '/' ) ), $urls, $name );
		}
		$this->assertTrue( $is_gone, 'The purge has to wait until the post is gone.' );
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
	 * Deleting a post leaves no revision behind.
	 */
	public function test_deleted_post_leaves_nothing() {
		global $wpdb;
		$this->publish();
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );
		wp_delete_post( $this->post_id, true );
		$this->assertSame( '0', $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->postmeta} WHERE post_id = %d", $this->post_id ) ) ); // phpcs:ignore WordPress.DB
	}
}
