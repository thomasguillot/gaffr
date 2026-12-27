<?php
/**
 * Tests how a match is counted from the entries of its live blog, and what
 * follows it.
 *
 * @package gaffr
 */

/**
 * Match tests.
 */
class Gaffr_Match_Test extends WP_UnitTestCase {

	const ID = 'test-liveblog-1';

	const LIVEBLOG = '<!-- wp:gaffr/liveblog {"liveblogId":"test-liveblog-1"} /-->';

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
		$this->post_id = self::factory()->post->create( array( 'post_content' => self::LIVEBLOG ) );
	}

	/**
	 * Turn short rows into entries, a minute apart in the order given.
	 *
	 * @param array[] $rows Minute, kind, team and player.
	 * @return array[]
	 */
	private static function entries( $rows ) {
		$entries = array();
		foreach ( $rows as $index => $row ) {
			list( $minute, $kind, $team, $player ) = $row + array( '', '', '', '' );

			$entries[] = array(
				'id'     => $index + 1,
				'date'   => 1000 + $index * 60,
				'minute' => $minute,
				'kind'   => $kind,
				'team'   => $team,
				'player' => $player,
			);
		}
		return $entries;
	}

	/**
	 * Minutes as people type them.
	 *
	 * @return array[]
	 */
	public function data_minutes() {
		return array(
			array( '67', "67'" ),
			array( "67'", "67'" ),
			array( ' 67’ ', "67'" ),
			array( '67′', "67'" ),
			array( '67 min', "67'" ),
			array( '45+2', "45+2'" ),
			array( "45'+2'", "45+2'" ),
			array( '90 + 11', "90+11'" ),
			array( 'Q3 4 left', 'Q3 4 left' ),
			array( '19:45', '' ),
			array( '7:45 PM', '' ),
			array( '7 pm', '' ),
			array( '19h', '' ),
			array( '19h45', '' ),
			array( '19.45 Uhr', '' ),
			array( '٦٧', "٦٧'" ),
			array( '۴۵+۲', "۴۵+۲'" ),
			array( '６７分', "６７'" ),
			array( '４５＋２', "４５+２'" ),
			array( '１９：４５', '' ),
			array( '7.45 p.m.', '' ),
			array( '', '' ),
		);
	}

	/**
	 * A minute reads the same however it was typed, and a time of day is not one.
	 *
	 * @dataProvider data_minutes
	 * @param string $typed    Minute as typed.
	 * @param string $expected Minute on the scoreboard.
	 */
	public function test_match_minute( $typed, $expected ) {
		$this->assertSame( $expected, gaffr_match_minute( $typed ) );
	}

	/**
	 * Entries in the order they were published, and what the scoreboard then says.
	 *
	 * @return array[]
	 */
	public function data_clock() {
		$first_half = array( array( "1'", 'kick-off' ), array( '30' ) );
		return array(
			'not started'                      => array( array(), 'not-started', 'Not started', 'scheduled' ),
			'live, no entry'                   => array( array(), 'live', 'Live', 'live' ),
			'live, only team news'             => array( array( array( '', 'update' ), array( '19:30' ) ), 'live', 'Live', 'live' ),
			'text before the start'            => array( array( array( 'Team news' ) ), 'not-started', 'Not started', 'scheduled' ),
			'minute before it is set to live'  => array( array( array( '3' ), array( 'Team news' ) ), 'not-started', '3&#039;', 'scheduled' ),
			'kick-off without a minute'        => array( array( array( '', 'kick-off' ) ), 'live', 'Kickoff', 'live' ),
			'newest minute'                    => array( $first_half, 'live', '30&#039;', 'live' ),
			'an entry without a minute'        => array( array_merge( $first_half, array( array( '', 'update' ) ) ), 'live', '30&#039;', 'live' ),
			'published late'                   => array( array( array( '46' ), array( '45+2' ) ), 'live', '46&#039;', 'live' ),
			'published late in Arabic digits'  => array( array( array( '٧٠' ), array( '٦٧' ) ), 'live', '٧٠&#039;', 'live' ),
			'stoppage time after the minute'   => array( array( array( '45+2' ), array( '45' ) ), 'live', '45+2&#039;', 'live' ),
			'half-time'                        => array( array( array( '45+2' ), array( '45+3', 'half-time' ) ), 'live', 'Halftime', 'live' ),
			'half-time, paused'                => array( array( array( '45+2' ), array( '', 'half-time' ) ), 'paused', 'Halftime', 'live' ),
			'half-time typed as 45, late goal' => array( array( array( '45', 'half-time' ), array( '45+2', 'goal' ) ), 'live', 'Halftime', 'live' ),
			'half-time after 44, late goal'    => array( array( array( '44' ), array( '', 'half-time' ), array( '45+2', 'goal' ) ), 'live', 'Halftime', 'live' ),
			'second half as 46'                => array( array( array( '45+2', 'half-time' ), array( '46', 'kick-off' ) ), 'live', 'Kickoff', 'live' ),
			'second half as 45'                => array( array( array( '45+2', 'half-time' ), array( '45', 'kick-off' ) ), 'live', 'Kickoff', 'live' ),
			'second half without a minute'     => array( array( array( '45+2', 'half-time' ), array( '', 'kick-off' ) ), 'live', 'Kickoff', 'live' ),
			'second half under way'            => array( array( array( '45+2', 'half-time' ), array( '46', 'kick-off' ), array( '46' ) ), 'live', '46&#039;', 'live' ),
			'halves of 40 minutes'             => array( array( array( '40' ), array( '', 'half-time' ), array( '41' ) ), 'live', '41&#039;', 'live' ),
			'no minutes at all'                => array( array( array( '', 'kick-off' ), array( '', 'half-time' ), array( '', 'kick-off' ), array( '', 'full-time' ) ), 'live', 'Full time', 'ended' ),
			'full-time'                        => array( array( array( '90+4', 'full-time' ), array( '', 'update' ) ), 'live', 'Full time', 'ended' ),
			'full-time, then ended'            => array( array( array( '90+4', 'full-time' ) ), 'ended', 'Full time', 'ended' ),
			'extra time'                       => array( array( array( '90+4', 'full-time' ), array( '91' ) ), 'live', '91&#039;', 'live' ),
			'full-time after a late entry'     => array( array( array( '88' ), array( '13', 'goal' ), array( '', 'full-time' ) ), 'live', 'Full time', 'ended' ),
			'ended without a full-time'        => array( $first_half, 'ended', 'Ended', 'ended' ),
			'ended at half-time'               => array( array( array( '', 'half-time' ) ), 'ended', 'Ended', 'ended' ),
			'periods of another sport'         => array( array( array( 'Q1 8 left' ), array( 'Q1 2 left' ) ), 'live', 'Q1 2 left', 'live' ),
		);
	}

	/**
	 * The minute follows the order of play, and the match's state before and after it.
	 *
	 * @dataProvider data_clock
	 * @param array[] $rows   Entries.
	 * @param string  $status Status of the live blog.
	 * @param string  $clock  Expected status text.
	 * @param string  $state  Expected state.
	 */
	public function test_clock( $rows, $status, $clock, $state ) {
		$match = gaffr_count_match( self::entries( $rows ), $status );
		$this->assertSame( $clock, $match['status'] );
		$this->assertSame( $state, $match['state'] );
	}

	/**
	 * Goals, and the score and scorers that come from them.
	 *
	 * @return array[]
	 */
	public function data_goals() {
		return array(
			'text before the start'     => array( array( array( 'Team news' ) ), '', '', array(), array(), 'not-started' ),
			'before the match'          => array( array( array( '', 'update' ) ), '', '', array(), array() ),
			'no goals'                  => array( array( array( '1', 'kick-off' ) ), '0', '0', array(), array() ),
			'one each'                  => array( array( array( '13', 'goal', 'home', 'Pellwick' ), array( '38', 'goal', 'away', 'Vintner' ) ), '1', '1', array( "Pellwick 13'" ), array( "Vintner 38'" ) ),
			'without a team'            => array( array( array( '13', 'goal', '', 'Pellwick' ), array( '20', 'goal' ) ), '0', '0', array(), array() ),
			'other kinds with a team'   => array( array( array( '13', 'red-card', 'home', 'Pellwick' ) ), '0', '0', array(), array() ),
			'two of one player'         => array( array( array( '13', 'goal', 'home', 'Pellwick' ), array( '20', 'goal', 'home', 'Kestrelby' ), array( '45+1', 'goal', 'home', 'pellwick ' ) ), '3', '0', array( "Pellwick 13', 45+1'", "Kestrelby 20'" ), array() ),
			'added late'                => array( array( array( '58', 'goal', 'home', 'Kestrelby' ), array( '13', 'goal', 'home', 'Pellwick' ) ), '2', '0', array( "Pellwick 13'", "Kestrelby 58'" ), array() ),
			'penalty'                   => array( array( array( '13', 'goal', 'home', 'Pellwick' ), array( '60', 'goal', 'home', 'Pellwick (pen)' ) ), '2', '0', array( "Pellwick 13', 60' (pen)" ), array() ),
			'own goal'                  => array( array( array( '13', 'goal', 'home', 'Vintner (og)' ), array( '60', 'goal', 'away', 'Vintner' ) ), '1', '1', array( "Vintner 13' (og)" ), array( "Vintner 60'" ) ),
			'without a player'          => array( array( array( '13', 'goal', 'home' ), array( '20', 'goal', 'home' ) ), '2', '0', array( "13', 20'" ), array() ),
			'without a minute'          => array( array( array( '', 'goal', 'home', 'Pellwick' ) ), '1', '0', array( 'Pellwick' ), array() ),
			'without player and minute' => array( array( array( '', 'goal', 'away' ) ), '0', '1', array(), array() ),
			'markup in a name'          => array( array( array( '9', 'goal', 'home', 'A & <b>' ) ), '1', '0', array( "A & <b> 9'" ), array() ),
		);
	}

	/**
	 * The score is the number of goals with a team, and scorers are listed once.
	 *
	 * @dataProvider data_goals
	 * @param array[]  $rows         Entries.
	 * @param string   $home         Expected home score.
	 * @param string   $away         Expected away score.
	 * @param string[] $home_scorers Expected home scorers.
	 * @param string[] $away_scorers Expected away scorers.
	 * @param string   $status       Status of the live blog.
	 */
	public function test_goals( $rows, $home, $away, $home_scorers, $away_scorers, $status = 'live' ) {
		$match = gaffr_count_match( self::entries( $rows ), $status );
		$this->assertSame( array( $home, $away ), array( $match['homeScore'], $match['awayScore'] ) );
		foreach ( array(
			'homeScorers' => $home_scorers,
			'awayScorers' => $away_scorers,
		) as $field => $expected ) {
			$this->assertSame( array_map( 'esc_html', $expected ), wp_list_pluck( $match[ $field ], 'text' ) );
		}
	}

	/**
	 * Renamed kinds, and kinds added by a site, show their label.
	 */
	public function test_period_labels() {
		$rows = array( array( '45+1', 'half-time' ) );
		$this->assertSame( 'The break', gaffr_count_match( self::entries( $rows ), 'live', array( 'half-time' => 'The break' ) )['status'] );

		add_filter(
			'gaffr_kinds',
			static function ( $kinds ) {
				$kinds['shootout'] = array(
					'label'  => 'Penalties',
					'period' => 'start',
				);
				return $kinds;
			}
		);
		$this->assertSame( 'Penalties', gaffr_count_match( self::entries( array( array( '120', 'full-time' ), array( '', 'shootout' ) ) ), 'live' )['status'] );
	}

	/**
	 * Only a kind that says so ends the match, whatever a site adds.
	 */
	public function test_kinds_that_end_the_match() {
		add_filter(
			'gaffr_kinds',
			static function ( $kinds ) {
				$kinds['quarter']  = array(
					'label'  => 'End of quarter',
					'period' => 'end',
				);
				$kinds['walkover'] = array(
					'label'      => 'Walkover',
					'ends_match' => true,
				);
				return $kinds;
			}
		);
		foreach ( array(
			array( 'quarter', 'live', 'End of quarter' ),
			array( 'walkover', 'ended', 'Walkover' ),
		) as list( $kind, $state, $label ) ) {
			$match = gaffr_count_match( self::entries( array( array( '', $kind ) ) ), 'live' );
			$this->assertSame( array( $state, $label ), array( $match['state'], $match['status'] ) );
		}
	}

	/**
	 * Publish a goal.
	 *
	 * @param array $data     Entry fields.
	 * @param int   $entry_id Entry to change.
	 * @return array
	 */
	private function goal( $data = array(), $entry_id = 0 ) {
		return gaffr_save_entry(
			$this->post_id,
			self::ID,
			$data + ( $entry_id ? array() : array(
				'minute' => '13',
				'kind'   => 'goal',
				'team'   => 'home',
				'player' => 'Pellwick',
				'pinned' => true,
			) ),
			$entry_id
		);
	}

	/**
	 * Ask for updates, as a reader's page does.
	 *
	 * @return array
	 */
	private function poll() {
		$request = new WP_REST_Request( 'GET', '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::ID . '/updates' );
		$request->set_query_params( array( 'timeline' => 1 ) );
		return rest_do_request( $request )->get_data();
	}

	/**
	 * Every change to a goal raises the revision once, and corrects the score,
	 * scorers and timeline in the next answer. Later polls get that same answer,
	 * without a query for entries.
	 */
	public function test_goal_changes_reach_open_pages() {
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );
		$before = $this->poll();
		$this->assertSame( '', $before['score']['home'] );

		$entry = array();
		$steps = array(
			'publish'         => array(
				function () use ( &$entry ) {
					$entry = $this->goal();
				},
				array( '1', '0', '<li>Pellwick 13&#8242;</li>', '', 'home' ),
			),
			'change the team' => array(
				function () use ( &$entry ) {
					$this->goal( array( 'team' => 'away' ), $entry['id'] );
				},
				array( '0', '1', '', '<li>Pellwick 13&#8242;</li>', 'away' ),
			),
			'change the rest' => array(
				function () use ( &$entry ) {
					$this->goal(
						array(
							'player' => 'Kestrelby',
							'minute' => '14',
						),
						$entry['id']
					);
				},
				array( '0', '1', '', '<li>Kestrelby 14&#8242;</li>', 'away' ),
			),
			'delete'          => array(
				function () use ( &$entry ) {
					gaffr_set_entry_deleted( $this->post_id, self::ID, $entry['id'], true );
				},
				array( '', '', '', '', '' ),
			),
			'undo'            => array(
				function () use ( &$entry ) {
					gaffr_set_entry_deleted( $this->post_id, self::ID, $entry['id'], false );
				},
				array( '0', '1', '', '<li>Kestrelby 14&#8242;</li>', 'away' ),
			),
			'change the kind' => array(
				function () use ( &$entry ) {
					$this->goal( array( 'kind' => 'update' ), $entry['id'] );
				},
				array( '0', '0', '', '', 'none' ),
			),
			'delete for good' => array(
				function () use ( &$entry ) {
					wp_delete_post( $entry['id'], true );
				},
				array( '', '', '', '', '' ),
			),
		);
		foreach ( $steps as $name => list( $change, $expected ) ) {
			$change();
			$after = $this->poll();
			$score = $after['score'];
			preg_match( '/gaffr-timeline__event--(\w+)/', $after['timeline'], $side );
			$this->assertSame( $expected, array( $score['home'], $score['away'], $score['homeScorers'], $score['awayScorers'], isset( $side[1] ) ? $side[1] : '' ), $name );
			$this->assertSame( $before['revision'] + 1, $after['revision'], $name );

			$entry_queries = 0;
			$count         = static function ( $query ) use ( &$entry_queries ) {
				$entry_queries += false === strpos( $query, 'gaffr_entry' ) ? 0 : 1;
				return $query;
			};
			add_filter( 'query', $count );
			$this->assertEquals( $after, $this->poll(), $name );
			remove_filter( 'query', $count );
			$this->assertSame( 0, $entry_queries, $name );
			$before = $after;
		}
	}

	/**
	 * An entry of a kind that has no team does not keep one.
	 */
	public function test_team_goes_with_the_kind() {
		$entry = $this->goal( array( 'kind' => 'update' ), $this->goal()['id'] );
		$this->assertSame( array( '', '' ), array( $entry['team'], $entry['player'] ) );
		$this->assertSame( '', $this->goal( array( 'team' => 'both' ), $this->goal()['id'] )['team'] );
	}

	/**
	 * An entry without a text has the player in its place, once.
	 */
	public function test_player_is_the_text() {
		$entry = $this->goal(
			array( 'player' => 'A & B' ) + array(
				'kind'   => 'goal',
				'team'   => 'home',
				'minute' => '13',
				'pinned' => true,
			)
		);
		$data  = $this->poll();
		$this->assertSame( 1, substr_count( $data['entries'][0]['html'], 'A &amp; B' ) );
		$this->assertStringContainsString( '>Goal · A &amp; B</a>', $data['keyEvents'] );
		$this->assertStringContainsString( '>A &amp; B</span>', $data['timeline'] );
		$schema = gaffr_get_schema( $this->post_id, self::ID, gaffr_get_state( $this->post_id, self::ID ), array( $entry ), array( 'labels' => array() ) );
		$this->assertSame( 'Goal · A & B', $schema['liveBlogUpdate'][0]['articleBody'] );
		$this->assertSame( "13' Goal · A & B", $schema['liveBlogUpdate'][0]['headline'] );
	}

	/**
	 * Nobody reads a synced pattern with a password, so it is not searched.
	 */
	public function test_protected_pattern_is_not_searched() {
		$found = static function ( $password ) {
			$id = self::factory()->post->create(
				array(
					'post_type'     => 'wp_block',
					'post_content'  => self::LIVEBLOG,
					'post_password' => $password,
				)
			);
			return count( gaffr_get_liveblog_ids( '<!-- wp:block {"ref":' . $id . '} /-->' ) );
		};
		$this->assertSame( 1, $found( '' ) );
		$this->assertSame( 0, $found( 'sesame' ) );
	}

	/**
	 * Readers see the player and the team next to the kind, whatever the text starts
	 * with.
	 */
	public function test_team_and_player_of_an_entry() {
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => '<!-- wp:gaffr/scoreboard {"homeName":"Tarrow Bay"} /-->' . self::LIVEBLOG,
			)
		);
		$goal = array(
			'minute' => '13',
			'kind'   => 'goal',
			'team'   => 'home',
			'player' => 'Pellwick (pen)',
			'pinned' => true,
		);
		foreach ( array(
			array( $goal + array( 'content' => 'Level.' ), 'Pellwick (pen) · Tarrow Bay' ),
			array( $goal + array( 'content' => '<strong>Tarrow Bay 1–0.</strong> At last.' ), 'Pellwick (pen) · Tarrow Bay' ),
			array( $goal + array( 'content' => 'Pellwick from the spot.' ), 'Pellwick (pen) · Tarrow Bay' ),
			array( $goal, 'Pellwick (pen) · Tarrow Bay' ),
			array( array( 'team' => 'away' ) + $goal, 'Pellwick (pen)' ),
			array( array( 'content' => 'No kind' ), '' ),
		) as list( $data, $expected ) ) {
			$entry = gaffr_save_entry( $this->post_id, self::ID, $data );
			$poll  = $this->poll();
			$html  = array_column( $poll['entries'], 'html', 'id' )[ $entry['id'] ];
			$this->assertSame( $expected, preg_match( '/__who">([^<]*)/', $html, $who ) ? $who[1] : '', wp_json_encode( $data ) );
			wp_delete_post( $entry['id'], true );
		}
	}

	/**
	 * A minute typed without its prime has one everywhere on the page.
	 */
	public function test_minute_has_a_prime_everywhere() {
		$this->goal();
		$poll = $this->poll();
		foreach ( array( $poll['entries'][0]['html'], $poll['keyEvents'], $poll['timeline'] ) as $html ) {
			$this->assertStringContainsString( '>13&#8242;<', $html );
		}
	}

	/**
	 * A value set by hand replaces the counted one for that field, until it is
	 * emptied. Another field is not touched.
	 */
	public function test_values_set_by_hand() {
		$this->goal();
		gaffr_update_score( $this->post_id, self::ID, array( 'homeScore' => '3' ) );
		gaffr_update_score( $this->post_id, self::ID, array( 'status' => 'Abandoned' ) );
		$score = $this->poll()['score'];
		$this->assertSame( array( '3', '0', 'Abandoned' ), array( $score['home'], $score['away'], $score['status'] ) );
		$this->assertSame( '<li>Pellwick 13&#8242;</li>', $score['homeScorers'] );
		$this->assertSame( array( 'home', 'status' ), $score['edited'] );

		$before = $this->poll()['revision'];
		gaffr_update_score(
			$this->post_id,
			self::ID,
			array(
				'homeScore' => '',
				'status'    => '',
			)
		);
		$after = $this->poll();
		$this->assertSame( array( '1', '13&#8242;' ), array( $after['score']['home'], $after['score']['status'] ) );
		$this->assertGreaterThan( $before, $after['revision'] );
	}

	/**
	 * Give the post other content and render it.
	 *
	 * @param string $content Content.
	 * @return string
	 */
	private function render( $content ) {
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => wp_slash( $content ),
			)
		);
		$GLOBALS['post'] = get_post( $this->post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		return do_blocks( $GLOBALS['post']->post_content );
	}

	/**
	 * Get the scores that scoreboards in some HTML show.
	 *
	 * @param string $html HTML.
	 * @return string Such as "1-0", with a space between scoreboards.
	 */
	private static function scores( $html ) {
		preg_match_all( '/__digits">([^<]*)<.*?__digits">([^<]*)</s', $html, $matches, PREG_SET_ORDER );
		return implode(
			' ',
			array_map(
				static function ( $digits ) {
					return $digits[1] . '-' . $digits[2];
				},
				$matches
			)
		);
	}

	/**
	 * Which live blog a scoreboard follows. The first one is at 1-0, the second at 0-2.
	 *
	 * @return array[]
	 */
	public function data_following() {
		$first  = self::LIVEBLOG;
		$second = str_replace( 'liveblog-1', 'liveblog-2', $first );
		$board  = '<!-- wp:gaffr/scoreboard /-->';
		return array(
			'before the live blog'        => array( $board . $first, '1-0' ),
			'after the live blog'         => array( $first . $board, '1-0' ),
			'two scoreboards'             => array( $board . $first . $board, '1-0 1-0' ),
			'first of two live blogs'     => array( $second . $board . $first, '0-2' ),
			'chosen by ID'                => array( '<!-- wp:gaffr/scoreboard {"liveblogId":"test-liveblog-2"} /-->' . $first . $second, '0-2' ),
			'entered manually'            => array( '<!-- wp:gaffr/scoreboard {"source":"manual","homeScore":"5"} /-->' . $first, '5-' ),
			'typed before the live blog'  => array( '<!-- wp:gaffr/scoreboard {"awayScore":"4"} /-->' . $first, '1-4' ),
			'no live blog'                => array( '<!-- wp:gaffr/scoreboard {"homeScore":"5"} /-->', '5-' ),
			'live blog was removed'       => array( '<!-- wp:gaffr/scoreboard {"liveblogId":"test-liveblog-2"} /-->', '0-2' ),
			'ID that was never used here' => array( '<!-- wp:gaffr/scoreboard {"liveblogId":"other-liveblog","homeScore":"5"} /-->', '5-' ),
		);
	}

	/**
	 * A scoreboard follows the live blog in its post without being told to.
	 *
	 * @dataProvider data_following
	 * @param string $content  Post content.
	 * @param string $expected Expected scores.
	 */
	public function test_following( $content, $expected ) {
		$this->goal();
		foreach ( array( '20', '30' ) as $minute ) {
			gaffr_save_entry(
				$this->post_id,
				'test-liveblog-2',
				array(
					'minute' => $minute,
					'kind'   => 'goal',
					'team'   => 'away',
				)
			);
		}
		$this->assertSame( $expected, self::scores( $this->render( $content ) ) );
	}

	/**
	 * A scoreboard in a template or a synced pattern follows the live blog of the
	 * post, and so does one next to a live blog in a synced pattern.
	 */
	public function test_following_in_templates_and_patterns() {
		$this->goal();
		$pattern = static function ( $content ) {
			$id = self::factory()->post->create(
				array(
					'post_type'    => 'wp_block',
					'post_content' => $content,
				)
			);
			return '<!-- wp:block {"ref":' . $id . '} /-->';
		};
		$board   = '<!-- wp:gaffr/scoreboard /-->';
		$this->assertSame( '1-0', self::scores( $this->render( $pattern( $board ) . self::LIVEBLOG ) ) );
		$this->assertSame( '1-0', self::scores( $this->render( $board . $pattern( self::LIVEBLOG ) ) ) );

		$this->render( self::LIVEBLOG );
		$this->assertSame( '1-0', self::scores( do_blocks( $board ) ) );
	}

	/**
	 * What was typed into a scoreboard stays when a poll arrives, unless the value
	 * was set through the live blog since.
	 */
	public function test_typed_values_are_marked() {
		$board = '<!-- wp:gaffr/scoreboard {"homeScore":"7","homeScorers":[{"text":"Someone"}]} /-->' . self::LIVEBLOG;
		$this->assertStringContainsString( 'data-gaffr-typed="home homeScorers"', $this->render( $board ) );
		gaffr_update_score( $this->post_id, self::ID, array( 'homeScore' => '' ) );
		$this->assertStringContainsString( 'data-gaffr-typed="homeScorers"', $this->render( $board ) );
	}

	/**
	 * The live dot is not next to "Live" twice for a screen reader.
	 */
	public function test_live_is_read_once() {
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );
		$this->assertStringContainsString( 'gaffr-visually-hidden" hidden>Live', $this->render( '<!-- wp:gaffr/scoreboard /-->' . self::LIVEBLOG ) );
		$this->goal();
		$this->assertStringContainsString( 'gaffr-visually-hidden">Live', $this->render( '<!-- wp:gaffr/scoreboard /-->' . self::LIVEBLOG ) );
	}

	/**
	 * A timeline follows as well, in the order of play, with the team names of the
	 * scoreboard. Events typed by hand stay.
	 */
	public function test_timeline() {
		$this->goal(
			array(
				'minute' => '58',
				'kind'   => 'goal',
				'team'   => 'away',
				'player' => 'Late',
				'pinned' => true,
			)
		);
		$this->goal();
		$board = '<!-- wp:gaffr/scoreboard {"homeName":"Hosts"} /-->' . self::LIVEBLOG;
		$html  = $this->render( $board . '<!-- wp:gaffr/timeline /-->' );
		$this->assertMatchesRegularExpression( '/has-sides.*Hosts: <\/span>.*Pellwick.*Away: <\/span>.*Late/s', $html );

		$html = $this->render( $board . '<!-- wp:gaffr/timeline --><!-- wp:gaffr/timeline-event {"text":"By hand"} /--><!-- /wp:gaffr/timeline -->' );
		$this->assertStringContainsString( 'By hand', $html );
		$this->assertStringNotContainsString( '>Late<', substr( $html, strpos( $html, 'wp-block-gaffr-timeline' ) ) );

		$this->assertStringNotContainsString( 'wp-block-gaffr-timeline', $this->render( $board . '<!-- wp:gaffr/timeline {"source":"manual"} /-->' ) );
	}

	/**
	 * Posts with match stats and a timeline typed by hand, and the names they show.
	 *
	 * @return array[]
	 */
	public function data_default_names() {
		$one   = '<!-- wp:gaffr/scoreboard {"homeName":"Hosts","awayName":"A &amp; B"} /-->';
		$other = '<!-- wp:gaffr/scoreboard {"homeName":"Reds","awayName":"Blues"} /-->';
		return array(
			'one scoreboard'       => array( $one, '', array( 'Hosts', 'A &amp; B' ) ),
			'the same one twice'   => array( $one . $one, '', array( 'Hosts', 'A &amp; B' ) ),
			'typed names win'      => array( $one, '{"homeName":"Own"}', array( 'Own', 'A &amp; B' ) ),
			'scoreboards of two'   => array( $one . $other, '', array( 'Home', 'Away' ) ),
			'without a scoreboard' => array( '', '', array( 'Home', 'Away' ) ),
		);
	}

	/**
	 * Match stats and a timeline take the names of the only match in the post, for
	 * everyone to see and to hear.
	 *
	 * @dataProvider data_default_names
	 * @param string   $boards     Scoreboards.
	 * @param string   $attributes Attributes of the two blocks.
	 * @param string[] $expected   Home and away.
	 */
	public function test_default_names( $boards, $attributes, $expected ) {
		list( $home, $away ) = $expected;

		$stats = strstr( $this->render( $boards . '<!-- wp:gaffr/match-stats ' . $attributes . ' --><!-- wp:gaffr/match-stat {"label":"Shots","home":"1","away":"2"} /--><!-- /wp:gaffr/match-stats -->' ), 'gaffr-match-stats__sides' );
		$this->assertStringContainsString( 'side--home">' . $home . '<', $stats );
		$this->assertStringContainsString( 'side--away">' . $away . '<', $stats );
		$this->assertStringContainsString( "Shots: $home 1, $away 2", $stats );

		$timeline = strstr( $this->render( $boards . '<!-- wp:gaffr/timeline ' . $attributes . ' --><!-- wp:gaffr/timeline-event {"side":"away","text":"Goal"} /--><!-- /wp:gaffr/timeline -->' ), 'gaffr-timeline__sides' );
		$this->assertStringContainsString( '__side">' . $home . '<', $timeline );
		$this->assertStringContainsString( '__team gaffr-visually-hidden">' . $away . ': <', $timeline );
	}
}
