<?php
/**
 * Tests competitions, their matches, and what pages show of them.
 *
 * @package gaffr
 */

/**
 * Competitions.
 */
class Gaffr_Competition_Test extends WP_UnitTestCase {

	const ID = 'aaaa1111bbbb2222cccc';

	/**
	 * Competition.
	 *
	 * @var int
	 */
	private $competition;

	/**
	 * Create a competition with four teams, and be nobody.
	 */
	public function set_up() {
		parent::set_up();
		do_action( 'rest_api_init', rest_get_server() ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals
		$this->competition = $this->create_competition();
	}

	/**
	 * Create a competition.
	 *
	 * @param array $changes Attributes to replace.
	 * @param array $post    Fields of the post to replace.
	 * @return int
	 */
	private function create_competition( $changes = array(), $post = array() ) {
		$teams = array();
		foreach ( array(
			'alder'   => array( 3, 2, 1, 0, 6, 2, 7 ),
			'birch'   => array( 3, 2, 0, 1, 5, 4, 6 ),
			'cedar'   => array( 3, 1, 0, 2, 3, 5, 3 ),
			'dogwood' => array( 3, 0, 1, 2, 2, 5, 1 ),
		) as $id => $row ) {
			$teams[] = array(
				'id'    => $id,
				'name'  => ucfirst( $id ) . ' & Co',
				'start' => array_combine( array( 'played', 'won', 'drawn', 'lost', 'for', 'against', 'points' ), $row ),
			);
		}
		$attributes = $changes + array(
			'teams' => $teams,
			'zones' => array(
				array(
					'label' => 'Champions',
					'from'  => 1,
					'to'    => 1,
				),
				array(
					'label' => 'Relegation',
					'from'  => 4,
					'to'    => 4,
				),
			),
		);
		return self::factory()->post->create(
			$post + array(
				'post_type'    => 'gaffr_competition',
				'post_title'   => 'Meridian Coast League',
				'post_content' => wp_slash( get_comment_delimited_block_content( 'gaffr/competition', $attributes, '' ) ),
			)
		);
	}

	/**
	 * Create a post with a live blog and all that follows.
	 *
	 * @param array $changes Attributes of the live blog.
	 * @param array $post    Fields of the post.
	 * @return int
	 */
	private function create_post( $changes = array(), $post = array() ) {
		return self::factory()->post->create(
			$post + array(
				'post_title'   => 'Secret title',
				'post_content' => wp_slash( $this->get_content( $changes ) ),
			)
		);
	}

	/**
	 * Get the content of a post with a live blog.
	 *
	 * @param array $changes Attributes of the live blog.
	 * @return string
	 */
	private function get_content( $changes = array() ) {
		return get_comment_delimited_block_content( 'gaffr/scoreboard', array(), '' )
			. get_comment_delimited_block_content(
				'gaffr/liveblog',
				$changes + array(
					'liveblogId'  => self::ID,
					'competition' => $this->competition,
					'homeTeam'    => 'alder',
					'awayTeam'    => 'birch',
				),
				''
			)
			. $this->get_blocks();
	}

	/**
	 * Get the blocks that follow the competition.
	 *
	 * @return string
	 */
	private function get_blocks() {
		return get_comment_delimited_block_content( 'gaffr/live-scores', array( 'competition' => $this->competition ), '' )
			. get_comment_delimited_block_content(
				'gaffr/standings',
				array(
					'source'       => 'competition',
					'competition'  => $this->competition,
					'showMovement' => true,
				),
				''
			);
	}

	/**
	 * Add a match.
	 *
	 * @param string $home    Home team.
	 * @param string $away    Away team.
	 * @param int    $kickoff Seconds from now.
	 * @return array
	 */
	private function add( $home, $away, $kickoff = 0 ) {
		return gaffr_create_match(
			$this->competition,
			array(
				'home'    => $home,
				'away'    => $away,
				'kickoff' => time() + $kickoff,
			)
		);
	}

	/**
	 * Publish an entry.
	 *
	 * @param int    $post_id Post ID.
	 * @param string $kind    Kind.
	 * @param string $team    Team.
	 * @param array  $more    Other fields.
	 * @return array
	 */
	private function publish( $post_id, $kind, $team = '', $more = array() ) {
		return gaffr_save_entry(
			$post_id,
			self::ID,
			$more + array(
				'kind'   => $kind,
				'team'   => $team,
				'minute' => '12',
			)
		);
	}

	/**
	 * Send a request.
	 *
	 * @param string $method Method.
	 * @param string $path   Path after the competition.
	 * @param array  $params Parameters.
	 * @return WP_REST_Response
	 */
	private function request( $method, $path = '', $params = array() ) {
		$request = new WP_REST_Request( $method, '/gaffr/v1/competitions/' . $this->competition . $path );
		if ( 'GET' === $method ) {
			$request->set_query_params( $params );
		} else {
			$request->set_header( 'Content-Type', 'application/json' );
			$request->set_body( wp_json_encode( $params ) );
		}
		return rest_do_request( $request );
	}

	/**
	 * Get the only match, or none.
	 *
	 * @return array|null
	 */
	private function match() {
		wp_cache_delete( $this->competition, 'gaffr_matches' );
		$matches = gaffr_get_matches( $this->competition );
		$this->assertLessThan( 2, count( $matches ) );
		return $matches[0] ?? null;
	}

	/**
	 * Get the score of the only match as text.
	 *
	 * @return string
	 */
	private function score() {
		$matchup = $this->match();
		return $matchup['status'] . ' ' . $matchup['numbers']['home']['score'] . '-' . $matchup['numbers']['away']['score'];
	}

	/**
	 * Entries change the match, and so does taking one back.
	 */
	public function test_entries_change_the_match() {
		$this->add( 'alder', 'birch' );
		$post_id = $this->create_post();
		$this->assertSame( $post_id . '/' . self::ID, $this->match()['liveblog'] );
		$this->assertSame( 'scheduled 0-0', $this->score() );

		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->assertSame( 'live 0-0', $this->score() );
		$goal = $this->publish( $post_id, 'goal', 'home' );
		$this->assertSame( 'live 1-0', $this->score() );
		$this->assertSame( "12'", $this->match()['minute'][0] );
		$own = $this->publish( $post_id, 'goal', 'away', array( 'player' => 'Kestrelby (og)' ) );
		$this->assertSame( 'live 1-1', $this->score(), 'An own goal counts for the team in the entry.' );
		$this->publish( $post_id, 'half-time', '', array( 'minute' => '45' ) );
		$this->assertSame( 'half-time 1-1', $this->score() );
		gaffr_set_entry_deleted( $post_id, self::ID, $goal['id'], true );
		$this->assertSame( 'half-time 0-1', $this->score() );
		$this->publish( $post_id, 'kick-off', '', array( 'minute' => '46' ) );
		$this->publish( $post_id, 'full-time', '', array( 'minute' => '90' ) );
		$this->assertSame( 'full-time 0-1', $this->score() );

		gaffr_save_entry( $post_id, self::ID, array( 'team' => 'home' ), $own['id'] );
		$this->assertSame( 'full-time 1-0', $this->score(), 'A correction after the end.' );
		gaffr_update_score( $post_id, self::ID, array( 'homeScore' => '4 (2)' ) );
		$this->assertSame( 'full-time 4-0', $this->score(), 'A score that was typed over.' );
	}

	/**
	 * A match that is not there is added when the post is public, and not before.
	 */
	public function test_match_is_added_when_the_post_is_public() {
		$post_id = $this->create_post( array( 'kickoff' => 1796482800 ), array( 'post_status' => 'draft' ) );
		$this->publish( $post_id, 'goal', 'home' );
		$this->assertNull( $this->match() );
		wp_publish_post( $post_id );
		$this->assertSame( 'live 1-0', $this->score() );
		$this->assertSame( 4, $this->match()['round'], 'The teams have played three.' );
		wp_update_post( array( 'ID' => $post_id ) );
		$this->assertSame( 'live 1-0', $this->score() );
	}

	/**
	 * Ways in which a live blog stops being public.
	 *
	 * @return array[]
	 */
	public function data_no_longer_public() {
		return array(
			'draft'    => array( array( 'post_status' => 'draft' ) ),
			'private'  => array( array( 'post_status' => 'private' ) ),
			'password' => array( array( 'post_password' => 'sesame' ) ),
			'trash'    => array( array( 'post_status' => 'trash' ) ),
			'no block' => array( array( 'post_content' => 'Nothing' ) ),
			'deleted'  => array( null ),
		);
	}

	/**
	 * The last score stays and can be typed. Nothing says where it came from, and what is
	 * published there later does not get out. A post that is public again takes over.
	 *
	 * @dataProvider data_no_longer_public
	 *
	 * @param array|null $change Fields of the post, or null to delete it.
	 */
	public function test_live_blog_goes_away( $change ) {
		$this->add( 'alder', 'birch' );
		$post_id = $this->create_post();
		$before  = get_post( $post_id, ARRAY_A );
		$this->publish( $post_id, 'goal', 'home' );
		$this->assertStringContainsString( 'gaffr-live-scores__link', gaffr_get_competition_updates( $this->competition )['data']['scores'] );

		if ( $change ) {
			wp_update_post( array( 'ID' => $post_id ) + $change );
			$this->publish( $post_id, 'goal', 'home' );
		} else {
			wp_delete_post( $post_id, true );
		}
		$this->assertSame( 'live 1-0', $this->score() );
		$this->assertSame( '', $this->match()['liveblog'] );
		$sent = wp_json_encode( gaffr_get_competition_updates( $this->competition )['data'] );
		$this->assertStringNotContainsString( '__link', $sent );
		$this->assertStringNotContainsString( 'secret', strtolower( $sent ) );
		$this->assertSame( 'live 2-0', $this->type( array( 'add' => array( 'home' => array( 'score' => 1 ) ) ) ) );

		if ( $change ) {
			$this->type( array( 'add' => array( 'home' => array( 'score' => 1 ) ) ) );
			wp_update_post( wp_slash( $before ) );
			$this->assertSame( 'live 2-0', $this->score(), 'The live blog has two goals.' );
			$this->assertNotSame( '', $this->match()['liveblog'] );
		}
	}

	/**
	 * Change the only match as an editor.
	 *
	 * @param array $changes See gaffr_update_match().
	 * @return string Score, or the code of an error.
	 */
	private function type( $changes ) {
		$saved = gaffr_update_match( $this->competition, $this->match()['id'], $changes );
		return is_wp_error( $saved ) ? $saved->get_error_code() : $this->score();
	}

	/**
	 * A live blog that is on before the kickoff changes nothing, and neither does one that
	 * ends without a match.
	 */
	public function test_before_the_kickoff() {
		$this->add( 'alder', 'birch', HOUR_IN_SECONDS );
		$post_id = $this->create_post();
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->publish( $post_id, '', '', array( 'content' => 'Rain.', 'minute' => 'Team news' ) ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing.AssociativeArrayFound
		$this->assertSame( 'scheduled 0-0', $this->score() );
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'ended' ) );
		$this->assertSame( 'scheduled 0-0', $this->score() );
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$kickoff = $this->publish( $post_id, 'kick-off' );
		$this->assertSame( 'live 0-0', $this->score() );

		$goal = $this->publish( $post_id, 'goal', 'home' );
		$this->assertSame( 'live 1-0', $this->score() );
		gaffr_set_entry_deleted( $post_id, self::ID, $goal['id'], true );
		gaffr_set_entry_deleted( $post_id, self::ID, $kickoff['id'], true );
		$this->assertSame( 'scheduled 0-0', $this->score(), 'All of it was a mistake.' );
	}

	/**
	 * Without an entry about the kickoff, the match is on once its time has come.
	 */
	public function test_kickoff_without_an_entry() {
		$this->add( 'alder', 'birch', -60 );
		$post_id = $this->create_post();
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->assertSame( 'live 0-0', $this->score() );
	}

	/**
	 * Hosts hear about a competition, also when it is gone.
	 */
	public function test_purge_action() {
		$heard = array();
		add_action(
			'gaffr_competition_changed',
			static function ( $id, $url ) use ( &$heard ) {
				$heard[] = $url;
			},
			10,
			2
		);
		add_action(
			'gaffr_updates_changed',
			function () {
				$this->fail( 'A competition is no live blog.' );
			}
		);
		$url = rest_url( 'gaffr/v1/competitions/' . $this->competition . '/' );
		$this->add( 'alder', 'birch' );
		wp_update_post( array( 'ID' => $this->competition, 'post_status' => 'draft' ) ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing.AssociativeArrayFound
		wp_delete_post( $this->competition, true );
		$this->assertSame( array( $url, $url, $url ), $heard );
	}

	/**
	 * A typed score stays until the live blog has one.
	 */
	public function test_typed_score_stays_until_the_live_blog_starts() {
		$this->add( 'alder', 'birch' );
		$this->type( array( 'add' => array( 'away' => array( 'score' => 1 ) ) ) );
		$post_id = $this->create_post();
		wp_update_post( array( 'ID' => $post_id ) );
		$this->assertSame( 'live 0-1', $this->score() );
		$this->assertSame( 'gaffr_match_has_liveblog', $this->type( array( 'add' => array( 'home' => array( 'score' => 1 ) ) ) ) );
		$this->publish( $post_id, 'goal', 'home' );
		$this->assertSame( 'live 1-0', $this->score() );
	}

	/**
	 * A match that a live blog has added with the wrong team does not stay in the table. One
	 * that was there before does.
	 */
	public function test_wrong_team() {
		$post_id = $this->create_post( array( 'awayTeam' => 'cedar' ) );
		$this->publish( $post_id, 'goal', 'home' );
		wp_update_post(
			array(
				'ID'           => $post_id,
				'post_content' => wp_slash( $this->get_content() ),
			)
		);
		$this->assertSame( 'birch', $this->match()['away'] );
		$this->assertSame( 'live 1-0', $this->score() );

		$other = $this->add( 'cedar', 'dogwood' );
		wp_update_post(
			array(
				'ID'           => $post_id,
				'post_content' => wp_slash(
					$this->get_content(
						array(
							'homeTeam' => 'cedar',
							'awayTeam' => 'dogwood',
						)
					)
				),
			)
		);
		$this->assertSame( $other['id'], $this->match()['id'] );
	}

	/**
	 * Two live blogs for one match, a match that was typed the other way around, and a team
	 * that already plays.
	 */
	public function test_one_match_only() {
		$this->add( 'alder', 'birch' );
		$first  = $this->create_post();
		$second = $this->create_post( array( 'liveblogId' => 'dddd1111bbbb2222cccc' ) );
		$this->publish( $first, 'goal', 'home' );
		gaffr_save_entry(
			$second,
			'dddd1111bbbb2222cccc',
			array(
				'kind' => 'goal',
				'team' => 'away',
			)
		);
		$this->assertSame( 'live 1-0', $this->score() );
		$link = array(
			'competition' => $this->competition,
			'home'        => 'alder',
			'away'        => 'birch',
			'kickoff'     => 0,
		);
		$this->assertSame( 'taken', gaffr_look_up_match( $link, $second . '/dddd1111bbbb2222cccc' )['state'] );
		$swapped = array(
			'home' => 'birch',
			'away' => 'alder',
		) + $link;
		$this->assertSame( 'busy', gaffr_look_up_match( $swapped, $second . '/dddd1111bbbb2222cccc' )['state'] );
		$this->assertSame( 'gaffr_team_busy', $this->add( 'cedar', 'alder', HOUR_IN_SECONDS )->get_error_code() );
		$this->assertSame( 'gaffr_unknown_team', $this->add( 'cedar', 'elm' )->get_error_code() );
		$this->assertSame( 'gaffr_unknown_team', $this->add( 'cedar', 'cedar' )->get_error_code() );
	}

	/**
	 * The editor calls a match off, although its live blog goes on. A new live blog plays it
	 * another day.
	 */
	public function test_match_with_live_blog_is_called_off() {
		$this->add( 'alder', 'birch', -10 * DAY_IN_SECONDS );
		$post_id = $this->create_post( array( 'kickoff' => time() - 10 * DAY_IN_SECONDS ) );
		$this->publish( $post_id, 'goal', 'home', array( 'date' => time() - 10 * DAY_IN_SECONDS + 60 ) );
		$this->assertSame( 'abandoned 1-0', $this->type( array( 'status' => 'abandoned' ) ) );
		$this->publish( $post_id, 'update' );
		$this->assertSame( 'abandoned 1-0', $this->score() );
		$this->assertSame( 'live 1-0', $this->type( array( 'status' => '' ) ) );
		$this->type( array( 'status' => 'postponed' ) );

		$again = $this->create_post( array( 'liveblogId' => 'dddd1111bbbb2222cccc' ) );
		gaffr_update_state( $again, 'dddd1111bbbb2222cccc', array( 'status' => 'live' ) );
		$matchup = $this->match();
		$this->assertSame( 'live', $matchup['status'] );
		$this->assertSame( 4, $matchup['round'] );
		$this->assertEqualsWithDelta( time(), $matchup['kickoff'], 5, 'It counts from the day that it is played.' );
	}

	/**
	 * The replay is one match, whether an editor adds it before or after the new post, and with a
	 * kickoff in the post or without.
	 */
	public function test_replay_in_every_order() {
		$new = time() + 3 * DAY_IN_SECONDS;
		foreach ( array( 'add post', 'post add', 'post' ) as $order ) {
			foreach ( array( $new, 0 ) as $kickoff ) {
				$this->competition  = $this->create_competition();
				list( $id, $first ) = $this->abandon( $kickoff ? -HOUR_IN_SECONDS : -5 * HOUR_IN_SECONDS );
				foreach ( explode( ' ', $order ) as $step ) {
					if ( 'add' === $step ) {
						// Refused when the post has added it.
						$this->add( 'alder', 'birch', 3 * DAY_IN_SECONDS );
					} else {
						$again = $this->create_post(
							array(
								'liveblogId' => 'dddd1111bbbb2222cccc',
								'kickoff'    => $kickoff,
							)
						);
					}
					wp_update_post( array( 'ID' => $first ) );
				}
				gaffr_save_entry( $again, 'dddd1111bbbb2222cccc', array( 'kind' => 'goal', 'team' => 'away', 'minute' => '5', 'date' => time() ) ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing.AssociativeArrayFound
				$scores = $this->scores();
				$label  = $order . ( $kickoff ? ', with a kickoff' : ', without a kickoff' );
				$this->assertSame( 'abandoned 1-0', $scores[ $id ], $label );
				$this->assertSame( array( 'abandoned 1-0', 'live 0-1' ), array_values( $scores ), $label );
				$this->assertSame( 1, $this->added( 'birch' ), $label );
			}
		}
	}

	/**
	 * A live blog that somebody fills in days later keeps the date of its match, also when the
	 * match was added by hand first. The starting table has that match, so it does not count again.
	 *
	 * @dataProvider data_filled_in_later
	 *
	 * @param bool $is_added Whether an editor has added the match.
	 * @param bool $is_real  Whether the entries get their real times.
	 */
	public function test_live_blog_that_is_filled_in_later( $is_added, $is_real ) {
		$kickoff           = time() - 5 * DAY_IN_SECONDS;
		$this->competition = $this->create_competition(
			array(
				'teams'      => gaffr_get_competition( $this->competition )['teams'],
				'tableUntil' => time() - DAY_IN_SECONDS,
			)
		);
		if ( $is_added ) {
			$this->add( 'alder', 'birch', -5 * DAY_IN_SECONDS );
		}
		$post_id = $this->create_post( array( 'kickoff' => $kickoff ) );
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->assertEqualsWithDelta( $kickoff, $this->match()['kickoff'], 5 );
		foreach ( array( 10, 20 ) as $minute ) {
			$this->publish( $post_id, 'goal', 'home', $is_real ? array( 'date' => $kickoff + $minute * MINUTE_IN_SECONDS ) : array() );
		}
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'ended' ) );
		$this->assertSame( 'full-time 2-0', $this->score() );
		$this->assertEqualsWithDelta( $kickoff, $this->match()['kickoff'], 5 );
		$this->assertSame( 0, $this->added( 'alder' ) );
	}

	/**
	 * Ways to fill in a live blog later.
	 *
	 * @return array[]
	 */
	public function data_filled_in_later() {
		return array(
			'new match'                 => array( false, false ),
			'new match, real times'     => array( false, true ),
			'match by hand'             => array( true, false ),
			'match by hand, real times' => array( true, true ),
		);
	}

	/**
	 * A postponed match begins on the day on which its live blog is set to Live again, also when
	 * it was on before.
	 */
	public function test_postponed_match_begins_on_its_day() {
		$old     = time() - 5 * DAY_IN_SECONDS;
		$id      = $this->add( 'alder', 'birch', -5 * DAY_IN_SECONDS )['id'];
		$post_id = $this->create_post( array( 'kickoff' => $old ) );
		update_post_meta(
			$post_id,
			'_gaffr_liveblog_' . self::ID,
			array(
				'status'   => 'ended',
				'started'  => $old,
				'ended'    => $old + 60,
				'modified' => $old + 60,
			)
		);
		gaffr_update_match( $this->competition, $id, array( 'status' => 'postponed' ) );
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->assertSame( 'live 0-0', $this->score() );
		$this->assertEqualsWithDelta( time(), $this->match()['kickoff'], 5 );
	}

	/**
	 * Nobody moves an abandoned match, unless it is on after all.
	 */
	public function test_abandoned_match_keeps_its_kickoff() {
		$id = $this->add( 'alder', 'birch' )['id'];
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$this->type( array( 'status' => 'abandoned' ) );
		$kickoff = $this->match()['kickoff'];
		$answer  = $this->request( 'PUT', '/matches/' . $id, array( 'kickoff' => $kickoff + WEEK_IN_SECONDS ) );
		$this->assertSame( array( 400, 'gaffr_match_abandoned' ), array( $answer->get_status(), $answer->get_data()['code'] ) );
		$this->assertSame( $kickoff, $this->match()['kickoff'] );
		$answer = $this->request(
			'PUT',
			'/matches/' . $id,
			array(
				'status'  => 'scheduled',
				'kickoff' => $kickoff + WEEK_IN_SECONDS,
			)
		);
		$this->assertSame( 200, $answer->get_status() );
		$this->assertSame( $kickoff + WEEK_IN_SECONDS, $this->match()['kickoff'] );
	}

	/**
	 * The editor says which post has a match, with a link that this person can use, and gives
	 * away no post that is not public.
	 */
	public function test_which_post_has_the_match() {
		$this->add( 'alder', 'birch' );
		$first = $this->create_post( array(), array( 'post_title' => 'Alder &amp; <em>Birch</em>, live' ) );
		$user  = self::factory()->user->create( array( 'role' => 'author' ) );
		$again = $this->create_post( array( 'liveblogId' => 'dddd1111bbbb2222cccc' ), array( 'post_author' => $user ) );
		$get   = fn() => $this->request(
			'GET',
			'',
			array(
				'home'     => 'alder',
				'away'     => 'birch',
				'liveblog' => $again . '/dddd1111bbbb2222cccc',
			)
		)->get_data()['found'];
		wp_set_current_user( $user );
		$this->assertSame( 'taken', $get()['state'] );
		$this->assertSame(
			array(
				'title'   => 'Alder & Birch, live',
				'url'     => get_permalink( $first ),
				'canEdit' => false,
			),
			$get()['other']
		);
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$this->assertStringContainsString( "post=$first", $get()['other']['url'] );
		$this->assertTrue( $get()['other']['canEdit'] );

		gaffr_update_match( $this->competition, $this->match()['id'], array( 'status' => 'abandoned' ) );
		wp_update_post(
			array(
				'ID'          => $first,
				'post_status' => 'draft',
			)
		);
		$this->assertSame( 'Alder & Birch, live', $get()['other']['title'] );
		wp_set_current_user( $user );
		$this->assertSame( 'taken', $get()['state'] );
		$this->assertNull( $get()['other'] );
	}

	/**
	 * Get the matches as text.
	 *
	 * @return string[] Status and score, keyed by match ID.
	 */
	private function scores() {
		wp_cache_delete( $this->competition, 'gaffr_matches' );
		$scores = array();
		foreach ( gaffr_get_matches( $this->competition ) as $matchup ) {
			$scores[ $matchup['id'] ] = $matchup['status'] . ' ' . $matchup['numbers']['home']['score'] . '-' . $matchup['numbers']['away']['score'];
		}
		return $scores;
	}

	/**
	 * Get how many matches the table has added for a team.
	 *
	 * @param string $team ID of the team.
	 * @return int
	 */
	private function added( $team ) {
		$competition = gaffr_get_competition( $this->competition );
		return gaffr_count_table( $competition, gaffr_get_matches( $this->competition ), gaffr_get_table_rules( 'soccer' ) )[ $team ]['played'] - 3;
	}

	/**
	 * Play a match with its live blog, and call it off.
	 *
	 * @param int $kickoff Seconds from now.
	 * @return int[] Match ID and post ID.
	 */
	private function abandon( $kickoff ) {
		$id      = $this->add( 'alder', 'birch', $kickoff )['id'];
		$post_id = $this->create_post( array( 'kickoff' => time() + $kickoff ) );
		$this->publish( $post_id, 'goal', 'home', array( 'date' => time() + $kickoff + 60 ) );
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'ended' ) );
		gaffr_update_match( $this->competition, $id, array( 'status' => 'abandoned' ) );
		$this->assertSame( 'abandoned 1-0', $this->scores()[ $id ] );
		return array( $id, $post_id );
	}

	/**
	 * Play the match again, with a live blog in another post.
	 *
	 * @param int $kickoff Kickoff in the block, or 0 for none.
	 * @return int Post ID.
	 */
	private function replay( $kickoff = 0 ) {
		$again = $this->create_post(
			array(
				'liveblogId' => 'dddd1111bbbb2222cccc',
				'kickoff'    => $kickoff,
			)
		);
		gaffr_save_entry(
			$again,
			'dddd1111bbbb2222cccc',
			array(
				'kind'   => 'goal',
				'team'   => 'away',
				'minute' => '5',
			)
		);
		return $again;
	}

	/**
	 * When a match is played again.
	 *
	 * @return array[]
	 */
	public function data_replays() {
		return array(
			'the next day'        => array( -DAY_IN_SECONDS, true ),
			'without a kickoff'   => array( -DAY_IN_SECONDS, false ),
			'weeks later'         => array( -20 * DAY_IN_SECONDS, true ),
			'later in the season' => array( -120 * DAY_IN_SECONDS, false ),
		);
	}

	/**
	 * A replay is a match of its own. The abandoned one keeps its kickoff, its score and its
	 * live blog, and only the replay counts.
	 *
	 * @dataProvider data_replays
	 *
	 * @param int  $kickoff  When the first match began, in seconds from now.
	 * @param bool $is_typed Whether the new live blog has a kickoff.
	 */
	public function test_replay_of_an_abandoned_match( $kickoff, $is_typed ) {
		list( $id, $post_id ) = $this->abandon( $kickoff );

		$again  = $this->replay( $is_typed ? time() - 60 : 0 );
		$scores = $this->scores();
		$this->assertCount( 2, $scores );
		$this->assertSame( 'abandoned 1-0', $scores[ $id ] );
		$this->assertContains( 'live 0-1', $scores );
		$first = gaffr_get_competition_match( $this->competition, $id );
		$this->assertEqualsWithDelta( time() + $kickoff, $first['kickoff'], 5 );
		$this->assertSame( $post_id . '/' . self::ID, $first['liveblog'] );
		$this->assertSame( 1, $this->added( 'birch' ) );

		// Saving either post again changes nothing.
		wp_update_post( array( 'ID' => $post_id ) );
		wp_update_post( array( 'ID' => $again ) );
		$this->publish( $post_id, 'update' );
		$this->assertSame( $scores, $this->scores() );

		// An editor says that the first one counts after all, and it stays one match.
		gaffr_update_match( $this->competition, $id, array( 'status' => '' ) );
		wp_update_post( array( 'ID' => $post_id ) );
		$scores[ $id ] = 'full-time 1-0';
		$this->assertSame( $scores, $this->scores() );
	}

	/**
	 * One that counts stays as it is when the teams meet again.
	 */
	public function test_abandoned_match_that_counts() {
		list( $id ) = $this->abandon( -90 * DAY_IN_SECONDS );
		$this->type( array( 'counts' => true ) );
		$this->assertSame( 1, $this->added( 'alder' ) );
		$this->replay();
		$this->assertSame( 'abandoned 1-0', $this->scores()[ $id ] );
		$this->assertSame( 2, $this->added( 'alder' ) );
	}

	/**
	 * Another live blog of the same match, at the same time, does not bring it back.
	 */
	public function test_second_live_blog_of_an_abandoned_match() {
		list( $id, $post_id ) = $this->abandon( -HOUR_IN_SECONDS );

		$link   = array(
			'competition' => $this->competition,
			'home'        => 'alder',
			'away'        => 'birch',
			'kickoff'     => time() - HOUR_IN_SECONDS,
		);
		$second = $this->replay( $link['kickoff'] );
		$this->assertSame( 'taken', gaffr_look_up_match( $link, $second . '/dddd1111bbbb2222cccc' )['state'] );
		$this->assertSame( array( $id => 'abandoned 1-0' ), $this->scores() );

		// The first post is gone, and this one is there in its place.
		wp_trash_post( $post_id );
		wp_update_post( array( 'ID' => $second ) );
		$this->assertSame( array( $id => 'abandoned 0-1' ), $this->scores() );
		$this->assertSame( $second . '/dddd1111bbbb2222cccc', $this->match()['liveblog'] );
		$this->assertSame( 0, $this->added( 'alder' ) );
	}

	/**
	 * A post that is unpublished for a while finds its abandoned match again.
	 */
	public function test_live_blog_of_an_abandoned_match_comes_back() {
		list( $id, $post_id ) = $this->abandon( -20 * DAY_IN_SECONDS );
		foreach ( array( 'draft', 'publish' ) as $status ) {
			wp_update_post(
				array(
					'ID'          => $post_id,
					'post_status' => $status,
				)
			);
		}
		$this->assertSame( array( $id => 'abandoned 1-0' ), $this->scores() );
		$this->assertSame( $post_id . '/' . self::ID, $this->match()['liveblog'] );
	}

	/**
	 * A replay in the days after belongs to the same round. The next match of a team does not.
	 */
	public function test_round_of_a_replay() {
		$this->add( 'cedar', 'dogwood', -DAY_IN_SECONDS );
		$this->abandon( -DAY_IN_SECONDS );
		$this->assertSame( 4, $this->add( 'alder', 'birch', DAY_IN_SECONDS )['round'] );
		$this->assertSame( 5, $this->add( 'alder', 'cedar', 2 * DAY_IN_SECONDS )['round'] );
	}

	/**
	 * The scoreboard in the post, its open pages and the editor follow a match that an editor
	 * calls off, and follow the live blog again after that.
	 */
	public function test_scoreboard_follows_a_match_that_is_called_off() {
		$id      = $this->add( 'alder', 'birch' )['id'];
		$post_id = $this->create_post();
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->publish( $post_id, 'goal', 'home' );
		$GLOBALS['post'] = get_post( $post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

		$route  = '/gaffr/v1/liveblogs/' . $post_id . '/' . self::ID . '/updates';
		$get    = static fn() => rest_do_request( $route )->get_data();
		$board  = static fn() => explode( '<div class="gaffr-scoreboard__board">', do_blocks( '<!-- wp:gaffr/scoreboard /-->' ) );
		$before = $get();
		$this->assertSame( array( 'live', '12&#8242;', '' ), array( $before['state'], $before['score']['status'], $before['calledOff'] ) );

		gaffr_update_match( $this->competition, $id, array( 'status' => 'abandoned' ) );
		$after = $get();
		$this->assertGreaterThan( $before['revision'], $after['revision'], 'Open pages hear of it at their next request.' );
		$this->assertSame( array( 'ended', 'Abandoned', 'Abandoned', 0 ), array( $after['state'], $after['score']['status'], $after['calledOff'], $after['score']['until'] ) );
		$this->assertSame( array( '1', '0' ), array( $after['score']['home'], $after['score']['away'] ) );
		list( $root, $html ) = $board();
		$this->assertStringContainsString( 'is-ended', $root );
		$this->assertStringContainsString( '<span class="gaffr-scoreboard__status-text">Abandoned</span>', $html );
		$this->assertStringContainsString( 'class="gaffr-scoreboard__dot" aria-hidden="true" hidden', $html );
		$request = new WP_REST_Request( 'GET', '/gaffr/v1/liveblogs/' . $post_id . '/' . self::ID );
		$request->set_param( 'counted', true );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$counted = rest_do_request( $request )->get_data()['counted'];
		$this->assertSame( array( 'ended', 'Abandoned' ), array( $counted['state'], $counted['status'] ) );
		wp_set_current_user( 0 );

		$this->publish( $post_id, 'goal', 'home', array( 'minute' => '13' ) );
		$this->assertSame( 'abandoned 2-0', $this->score(), 'The status on the scoreboard does not feed back into the match.' );
		gaffr_update_match( $this->competition, $id, array( 'status' => '' ) );
		$this->assertSame( array( 'live', '13&#8242;', '' ), array( $get()['state'], $get()['score']['status'], $get()['calledOff'] ) );
		$this->assertSame( 'live 2-0', $this->score() );
	}

	/**
	 * A match that is postponed has not begun, until its live blog does.
	 */
	public function test_scoreboard_of_a_postponed_match() {
		$id      = $this->add( 'alder', 'birch', DAY_IN_SECONDS )['id'];
		$post_id = $this->create_post();
		$get     = static fn() => gaffr_get_match( $post_id, self::ID );
		gaffr_update_match( $this->competition, $id, array( 'status' => 'postponed' ) );
		$this->assertSame( array( 'scheduled', 'Postponed' ), array( $get()['state'], $get()['score']['status'] ) );

		// What somebody has typed over the status comes first.
		gaffr_update_score( $post_id, self::ID, array( 'status' => 'Waterlogged' ) );
		$this->assertSame( 'Waterlogged', $get()['score']['status'] );
		gaffr_update_score( $post_id, self::ID, array( 'status' => '' ) );

		$revision = gaffr_get_revision( $this->competition );
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->assertSame( array( 'live', 'Live' ), array( $get()['state'], $get()['score']['status'] ) );
		$this->assertGreaterThan( $revision, gaffr_get_revision( $this->competition ), 'Live scores no longer say Postponed.' );
	}

	/**
	 * A page that was printed after the end asks for nothing, so its copy in a cache has to go.
	 */
	public function test_page_cache_of_an_ended_live_blog() {
		list( $id, $post_id ) = $this->abandon( -HOUR_IN_SECONDS );
		$cleaned              = array();
		add_action(
			'clean_post_cache',
			static function ( $cleaned_id ) use ( &$cleaned ) {
				$cleaned[] = $cleaned_id;
			}
		);
		gaffr_update_match( $this->competition, $id, array( 'note' => 'Fog.' ) );
		$this->assertNotContains( $post_id, $cleaned );
		gaffr_update_match( $this->competition, $id, array( 'status' => '' ) );
		$this->assertContains( $post_id, $cleaned );
	}

	/**
	 * Other plugins hear of a new match, and then of each change with the match before it.
	 */
	public function test_match_saved_action() {
		$heard = array();
		add_action(
			'gaffr_match_saved',
			static function ( $matchup, $competition_id, $previous ) use ( &$heard ) {
				$heard[] = array( $competition_id, $previous ? $previous['numbers']['home']['score'] : null, $matchup['numbers']['home']['score'], $matchup['status'] );
			},
			10,
			3
		);
		$this->add( 'alder', 'birch' );
		$post_id = $this->create_post();
		$heard   = array_slice( $heard, 0, 1 );
		$this->assertSame( array( array( $this->competition, null, 0, 'scheduled' ) ), $heard );
		$this->publish( $post_id, 'goal', 'home' );
		$this->publish( $post_id, 'goal', 'home' );
		$this->assertSame(
			array(
				array( $this->competition, 0, 1, 'live' ),
				array( $this->competition, 1, 2, 'live' ),
			),
			array_slice( $heard, -2 )
		);
	}

	/**
	 * Plus is one more, and a number replaces only the one that was seen.
	 */
	public function test_two_editors() {
		$this->add( 'alder', 'birch' );
		$plus = array( 'add' => array( 'home' => array( 'score' => 1 ) ) );
		$this->type( $plus );
		$this->assertSame( 'live 2-0', $this->type( $plus ) );
		$set = static fn( $score, $seen ) => array(
			'home' => array( 'score' => $score ),
			'seen' => array( 'home' => array( 'score' => $seen ) ),
		);
		$this->assertSame( 'gaffr_match_changed', $this->type( $set( 5, 1 ) ) );
		$this->assertSame( 'live 5-0', $this->type( $set( 5, 2 ) ) );
		$this->assertSame( 'live 5-0', $this->type( array( 'add' => array( 'away' => array( 'score' => -1 ) ) ) ) );
		$this->assertSame(
			'gaffr_match_changed',
			$this->type(
				array(
					'status' => 'full-time',
					'seen'   => array( 'status' => 'scheduled' ),
				)
			)
		);
	}

	/**
	 * A score of another day is a result. One of now is live.
	 */
	public function test_status_follows_a_typed_score() {
		$this->add( 'alder', 'birch', -WEEK_IN_SECONDS );
		$this->assertSame( 'full-time 2-0', $this->type( array( 'home' => array( 'score' => 2 ) ) ) );
		$this->assertSame( 'postponed 2-0', $this->type( array( 'status' => 'postponed' ) ) );
		$this->assertSame( 'gaffr_match_postponed', $this->type( array( 'home' => array( 'score' => 3 ) ) ) );
		$this->assertSame( 'scheduled 2-0', $this->type( array( 'kickoff' => time() + DAY_IN_SECONDS ) ) );
	}

	/**
	 * Plus and then minus before the kickoff was a slip, and no draw.
	 */
	public function test_slip_before_the_kickoff() {
		$this->add( 'alder', 'birch', 2 * HOUR_IN_SECONDS );
		$step = static fn( $by ) => array( 'add' => array( 'home' => array( 'score' => $by ) ) );
		$this->assertSame( 'live 1-0', $this->type( $step( 1 ) ) );
		$this->assertSame( 'scheduled 0-0', $this->type( $step( -1 ) ) );
		$this->assertSame( 0, $this->match()['started'] );

		$this->type( array( 'kickoff' => time() - 60 ) );
		$this->type( $step( 1 ) );
		$this->assertSame( 'live 0-0', $this->type( $step( -1 ) ), 'A goal that is taken back.' );
	}

	/**
	 * Nobody guesses a kickoff. The last one that was typed counts, in the live blog or in
	 * the competition.
	 */
	public function test_kickoff() {
		$post_id = $this->create_post();
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->assertNull( $this->match() );
		$save    = fn( $kickoff ) => wp_update_post(
			array(
				'ID'           => $post_id,
				'post_content' => wp_slash( $this->get_content( array( 'kickoff' => $kickoff ) ) ),
			)
		);
		$evening = time() + 7 * HOUR_IN_SECONDS;
		$save( $evening );
		$this->assertSame( $evening, $this->match()['kickoff'] );
		$this->type( array( 'kickoff' => $evening + 900 ) );
		$save( $evening );
		$this->assertSame( $evening + 900, $this->match()['kickoff'], 'Saving the post again changes nothing.' );
		$save( $evening + 1800 );
		$this->assertSame( $evening + 1800, $this->match()['kickoff'] );

		$this->type( array( 'status' => 'postponed' ) );
		$save( $evening + WEEK_IN_SECONDS );
		$this->assertSame( 'scheduled 0-0', $this->score() );
		$this->assertSame( $evening + WEEK_IN_SECONDS, $this->match()['kickoff'] );
	}

	/**
	 * A match that comes back from the trash must not be there twice.
	 */
	public function test_restore_with_another_one() {
		$id = $this->add( 'alder', 'birch' )['id'];
		gaffr_set_match_deleted( $this->competition, $id, true );
		$this->add( 'alder', 'birch' );
		$this->assertSame( 'gaffr_team_busy', gaffr_set_match_deleted( $this->competition, $id, false )->get_error_code() );
	}

	/**
	 * Somebody who has waited in vain for the others leaves their lock alone.
	 */
	public function test_lock_of_somebody_else() {
		global $wpdb;
		$name = 'gaffr_adding_' . $this->competition;
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$wpdb->insert(
			$wpdb->options,
			array(
				'option_name'  => $name,
				'option_value' => time() + MINUTE_IN_SECONDS,
			)
		);
		$count = static fn() => (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->options} WHERE option_name = %s", $name ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$this->assertNotWPError( $this->add( 'alder', 'birch' ) );
		$this->assertSame( 1, $count() );
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$wpdb->delete( $wpdb->options, array( 'option_name' => $name ) );
		$this->add( 'cedar', 'dogwood' );
		$this->assertSame( 0, $count() );
	}

	/**
	 * Who may do what.
	 */
	public function test_permissions() {
		$id      = $this->add( 'alder', 'birch' )['id'];
		$plus    = array( 'add' => array( 'home' => array( 'score' => 1 ) ) );
		$writes  = array(
			array( 'PUT', '/matches/' . $id, $plus ),
			array( 'DELETE', '/matches/' . $id, array() ),
			array( 'POST', '/matches/' . $id . '/restore', array() ),
			array( 'POST', '/matches', array( 'home' => 'cedar', 'away' => 'dogwood', 'kickoff' => time() ) ), // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing.AssociativeArrayFound
			array( 'PUT', '/rounds/4', array( 'name' => 'Cup' ) ),
		);
		$expects = array(
			''            => array( 401, 401 ),
			'subscriber'  => array( 403, 403 ),
			'contributor' => array( 200, 403 ),
			'author'      => array( 200, 403 ),
			'editor'      => array( 200, 200 ),
		);
		foreach ( $expects as $role => list( $read, $write ) ) {
			wp_set_current_user( $role ? self::factory()->user->create( array( 'role' => $role ) ) : 0 );
			$this->assertSame( $read, $this->request( 'GET' )->get_status(), $role );
			$this->assertSame( $read, rest_do_request( '/gaffr/v1/competitions' )->get_status(), $role );
			foreach ( $writes as list( $method, $path, $params ) ) {
				$status = $this->request( $method, $path, $params )->get_status();
				$this->assertSame( $write, min( $status, 200 === $write && $status < 300 ? 200 : $status ), "$role $method $path" );
			}
			foreach ( array( '', '/' . $this->competition ) as $path ) {
				$status = rest_do_request( '/wp/v2/gaffr_competition' . $path )->get_status();
				$this->assertSame( 200 === $write ? 200 : $write, $status, $role . $path );
			}
		}
	}

	/**
	 * Nobody can put strange things into a match.
	 */
	public function test_bad_input() {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$id = $this->add( 'alder', 'birch' )['id'];
		foreach ( array(
			array( 'home' => array( 'score' => 1000 ) ),
			array( 'home' => array( 'score' => 'x' ) ),
			array( 'add' => array( 'home' => array( 'score' => 100 ) ) ),
			array( 'add' => array( 'middle' => array( 'score' => 1 ) ) ),
			array( 'status' => 'won' ),
			array( 'kickoff' => -1 ),
			array( 'note' => str_repeat( 'x', 201 ) ),
		) as $params ) {
			$this->assertSame( 400, $this->request( 'PUT', '/matches/' . $id, $params )->get_status(), wp_json_encode( $params ) );
		}
		$this->request(
			'PUT',
			'/matches/' . $id,
			array(
				'note'   => '<img src=x onerror=alert(1)>Frozen "field"',
				'status' => 'postponed',
				'home'   => array( 'evil' => 3 ),
			)
		);
		$this->assertSame( array( 'score' => 0 ), $this->match()['numbers']['home'] );
		$html = gaffr_get_competition_updates( $this->competition )['data']['scores'];
		$this->assertStringContainsString( '>Frozen &quot;field&quot;<', $html );
		$this->assertStringContainsString( 'Alder &amp; Co', $html );

		$other = $this->create_competition();
		$path  = '/gaffr/v1/competitions/' . $other . '/matches/' . $id;
		$this->assertSame( 404, rest_do_request( new WP_REST_Request( 'PUT', $path ) )->get_status(), 'A match of another competition.' );
	}

	/**
	 * Readers get the answer only when the competition is public.
	 */
	public function test_public_answer() {
		$path = '/updates';
		$this->assertSame( 200, $this->request( 'GET', $path )->get_status() );
		foreach ( array( array( 'post_status' => 'draft' ), array( 'post_status' => 'private' ), array( 'post_status' => 'trash' ), array( 'post_password' => 'sesame' ) ) as $change ) {
			$public = get_post( $this->competition, ARRAY_A );
			wp_update_post( array( 'ID' => $this->competition ) + $change );
			$this->assertSame( 404, $this->request( 'GET', $path )->get_status() );
			$this->assertSame( '', trim( do_blocks( $this->get_blocks() ) ) );
			wp_update_post( wp_slash( $public ) );
		}
		$this->assertSame( 200, $this->request( 'GET', $path )->get_status() );
		$this->assertFalse( is_post_type_viewable( 'gaffr_competition' ) );
		$this->assertFalse( is_post_type_viewable( 'gaffr_match' ) );
		$this->assertTrue( get_post_type_object( 'gaffr_competition' )->exclude_from_search );
		$this->assertArrayNotHasKey( 'gaffr_competition', ( new WP_Sitemaps_Posts() )->get_object_subtypes() );
	}

	/**
	 * A goal makes the competition old, and not the live blogs of other matches. A minute
	 * makes nothing old.
	 */
	public function test_what_gets_old() {
		$post_id = $this->create_post();
		$other   = $this->create_post(
			array(
				'liveblogId' => 'dddd1111bbbb2222cccc',
				'homeTeam'   => 'cedar',
				'awayTeam'   => 'dogwood',
			)
		);
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->publish( $post_id, 'kick-off' );
		$get    = fn() => array( gaffr_get_revision( $this->competition ), gaffr_get_revision( $other ) );
		$before = $get();
		$this->publish( $post_id, 'update', '', array( 'minute' => '14' ) );
		$this->assertSame( $before, $get() );
		$this->assertSame( "14'", gaffr_prepare_match( get_post( gaffr_get_fed_matches( $post_id . '/' )[0]->ID ) )['minute'][0] );
		$this->publish( $post_id, 'goal', 'home' );
		list( $competition, $liveblog ) = $get();
		$this->assertSame( $before[0] + 1, $competition );
		$this->assertSame( $before[1], $liveblog );

		$answer = rest_do_request( '/gaffr/v1/liveblogs/' . $other . '/dddd1111bbbb2222cccc/updates' );
		$data   = $answer->get_data()['competitions'];
		$this->assertSame( $competition, $data->{$this->competition}['revision'] );
		$this->assertStringContainsString( 'Alder &amp; Co 1, Birch &amp; Co 0', esc_html( implode( ' ', array_column( (array) $data->{$this->competition}['games'], 'sentence' ) ) ) );
	}

	/**
	 * Asking again reads no matches from the database.
	 */
	public function test_answer_is_stored() {
		$this->add( 'alder', 'birch' );
		$this->request( 'GET', '/updates' );
		$queries = 0;
		add_action(
			'pre_get_posts',
			static function () use ( &$queries ) {
				++$queries;
			}
		);
		wp_cache_delete( $this->competition, 'gaffr_matches' );
		$this->request( 'GET', '/updates' );
		$this->assertSame( 0, $queries );
	}

	/**
	 * All readers share one answer, also those who are signed in. It is the one of somebody who
	 * is not, so nothing that only one of them may see gets into it.
	 */
	public function test_answer_is_shared_with_signed_in_readers() {
		$this->add( 'alder', 'birch' );
		$this->create_post();
		add_filter( 'post_link', static fn( $url ) => is_user_logged_in() ? $url . '#member' : $url );
		$made = 0;
		add_action(
			'pre_get_posts',
			static function ( $query ) use ( &$made ) {
				$made += 'gaffr_match' === $query->get( 'post_type' ) ? 1 : 0;
			}
		);
		$get    = function ( $user_id ) {
			wp_cache_delete( $this->competition, 'gaffr_matches' );
			wp_set_current_user( $user_id );
			$scores = gaffr_get_competition_updates( $this->competition )['data']['scores'];
			$this->assertSame( $user_id, get_current_user_id() );
			return $scores;
		};
		$member = $get( self::factory()->user->create() );
		$this->assertStringContainsString( 'gaffr-live-scores__link', $member );
		$this->assertStringNotContainsString( '#member', $member );
		$this->assertSame( $member, $get( self::factory()->user->create() ) );
		$this->assertSame( $member, $get( 0 ) );
		$this->assertSame( 1, $made );
	}

	/**
	 * Somebody whose WordPress is in another language gets that one, and nobody else does.
	 */
	public function test_answer_in_the_language_of_a_user() {
		$is_other = false;
		add_filter(
			'determine_locale',
			static function ( $locale ) use ( &$is_other ) {
				return $is_other ? 'de_DE' : $locale;
			}
		);
		add_filter(
			'gettext_gaffr',
			static function ( $text ) use ( &$is_other ) {
				return $is_other ? 'Andere Sprache' : $text;
			}
		);
		$this->add( 'alder', 'birch' );
		$scores   = fn() => gaffr_get_competition_updates( $this->competition )['data']['scores'];
		$is_other = true;
		$this->assertStringContainsString( 'Andere Sprache', $scores() );
		$is_other = false;
		$this->assertStringNotContainsString( 'Andere Sprache', $scores() );
	}

	/**
	 * What a page prints.
	 */
	public function test_page() {
		$this->add( 'cedar', 'dogwood' );
		$post_id         = $this->create_post();
		$GLOBALS['post'] = get_post( $post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		gaffr_update_state( $post_id, self::ID, array( 'status' => 'live' ) );
		$this->publish( $post_id, 'goal', 'away' );
		$html = do_blocks( $GLOBALS['post']->post_content );

		$this->assertStringContainsString( '<span class="gaffr-scoreboard__name">Alder &amp; Co</span>', $html );
		$this->assertStringContainsString( 'Meridian Coast League, Matchday 4', $html );
		$this->assertStringContainsString( 'has-room', $html );
		$this->assertMatchesRegularExpression( '/<li class="gaffr-live-scores__game is-live is-here"/', $html );
		$this->assertStringContainsString( '<strong>As it stands</strong>, Matchday 4', $html );

		$processor = new WP_HTML_Tag_Processor( $html );
		$rows      = array();
		while ( $processor->next_tag( array( 'class_name' => 'gaffr-standings__row' ) ) ) {
			$rows[] = $processor->get_attribute( 'data-gaffr-key' ) . ( $processor->has_class( 'is-highlighted' ) ? '*' : '' ) . ( $processor->has_class( 'gaffr-standings__row--zone-1' ) ? ' 1' : '' );
		}
		$this->assertSame( array( 'birch* 1', 'alder*', 'cedar', 'dogwood' ), $rows );
	}

	/**
	 * Zones, notes and movement are about places and teams.
	 */
	public function test_table_data() {
		$teams = gaffr_get_competition( $this->competition )['teams'];

		$teams[3]['deducted'] = 2;
		$teams[3]['note']     = 'Late <b>accounts</b>.';
		$this->competition    = $this->create_competition( array( 'teams' => $teams ) );
		$table                = gaffr_get_competition_updates( $this->competition )['data']['table'];
		$this->assertSame( '', $table['stand'] );
		$this->assertSame( array( 1, 'Champions' ), $table['rows'][0]['zone'] );
		$this->assertNull( $table['rows'][1]['zone'] );
		$this->assertSame( '−1', $table['rows'][3]['cells']['points'] );
		$this->assertSame( '+4', $table['rows'][0]['cells']['difference'] );
		$this->assertSame( '<li>Dogwood &amp; Co: 2 points taken away. Late accounts.</li>', $table['notes'] );
	}

	/**
	 * Deleting a competition deletes its matches. The trash brings them back.
	 */
	public function test_delete() {
		$id = $this->add( 'alder', 'birch' )['id'];
		wp_trash_post( $this->competition );
		$this->assertInstanceOf( 'WP_Post', get_post( $id ) );
		wp_untrash_post( $this->competition );
		gaffr_set_match_deleted( $this->competition, $id, true );
		$this->assertNull( $this->match() );
		gaffr_set_match_deleted( $this->competition, $id, false );
		$this->assertSame( $id, $this->match()['id'] );
		wp_delete_post( $this->competition, true );
		$this->assertNull( get_post( $id ) );
	}

	/**
	 * After an import, blocks and matches point to the new posts.
	 */
	public function test_import() {
		$this->add( 'alder', 'birch' );
		$post_id = $this->create_post();
		$this->publish( $post_id, 'goal', 'home' );
		$old_match = $this->match()['id'];
		$new       = $this->create_competition();
		$new_post  = self::factory()->post->create( array( 'post_content' => wp_slash( get_post( $post_id )->post_content ) ) );
		gaffr_save_entry( $new_post, self::ID, array( 'kind' => 'goal', 'team' => 'away' ) ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing.AssociativeArrayFound
		$new_match = self::factory()->post->create(
			array(
				'post_type'   => 'gaffr_match',
				'post_parent' => $new,
				'meta_input'  => array_map( static fn( $value ) => maybe_unserialize( $value[0] ), get_post_meta( $old_match ) ),
			)
		);
		gaffr_correct_links(
			array(
				$this->competition => $new,
				$post_id           => $new_post,
				$old_match         => $new_match,
			)
		);
		preg_match_all( '/"competition":(\d+)/', get_post( $new_post )->post_content, $found );
		$this->assertSame( array_fill( 0, 3, (string) $new ), $found[1] );
		$this->assertSame( $new_post . '/' . self::ID, get_post_meta( $new_match, '_gaffr_match_liveblog', true ) );
		$this->assertCount( 1, gaffr_get_matches( $new ) );
		$this->assertSame( 1, gaffr_get_matches( $new )[0]['numbers']['away']['score'], 'Counted once everything is there.' );
		do_action( 'wp_import_insert_post', 12, 7 ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals
		$this->assertSame( 12, gaffr_remember_import()[7], 'WP-CLI has an importer of its own.' );
		$this->assertSame( $post_id . '/' . self::ID, $this->match()['liveblog'] );
	}

	/**
	 * A post stays as it is when its blocks cannot be read.
	 */
	public function test_import_never_empties_a_post() {
		$content = get_comment_delimited_block_content( 'gaffr/live-scores', array( 'competition' => $this->competition ), '' );
		$post_id = self::factory()->post->create( array( 'post_content' => $content ) );
		$ids     = array(
			$this->competition => $this->create_competition(),
			$post_id           => $post_id,
		);
		array_map( 'get_post', $ids );
		$saved = array();
		add_filter(
			'wp_insert_post_empty_content',
			static function ( $is_empty, $post ) use ( &$saved ) {
				$saved[] = $post['post_content'];
				return $is_empty;
			},
			10,
			2
		);
		$limit = ini_set( 'pcre.backtrack_limit', '1' ); // phpcs:ignore WordPress.PHP.IniSet.Risky -- put back below.
		gaffr_correct_links( $ids );
		ini_set( 'pcre.backtrack_limit', $limit ); // phpcs:ignore WordPress.PHP.IniSet.Risky
		$this->assertSame( array(), $saved );
		$this->assertSame( $content, get_post( $post_id )->post_content );
	}

	/**
	 * Rounds: a new date starts one, and a name can be changed.
	 */
	public function test_rounds() {
		$rounds = array();
		foreach ( array( array( 'alder', 'birch', 0 ), array( 'cedar', 'dogwood', 1 ), array( 'birch', 'cedar', 7 ), array( 'dogwood', 'alder', 8 ), array( 'alder', 'cedar', 9 ) ) as list( $home, $away, $days ) ) {
			$rounds[] = $this->add( $home, $away, $days * DAY_IN_SECONDS )['round'];
		}
		$this->assertSame( array( 4, 4, 5, 5, 6 ), $rounds );
		gaffr_rename_round( $this->competition, 5, 'Boxing Day' );
		$competition = gaffr_get_competition( $this->competition );
		$this->assertSame( array( 'Matchday 4', 'Boxing Day' ), array( gaffr_get_round_name( $competition, 4 ), gaffr_get_round_name( $competition, 5 ) ) );
	}

	/**
	 * A post without a competition asks no more of the database than before.
	 */
	public function test_other_posts_are_left_alone() {
		$queries = 0;
		add_action(
			'pre_get_posts',
			static function ( $query ) use ( &$queries ) {
				$queries += 'gaffr_match' === $query->get( 'post_type' ) ? 1 : 0;
			}
		);
		$post_id = self::factory()->post->create( array( 'post_content' => get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => self::ID ), '' ) ) );
		$this->publish( $post_id, 'goal', 'home' );
		do_blocks( get_post( $post_id )->post_content );
		$this->assertSame( 0, $queries );
	}
}
