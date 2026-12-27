<?php
/**
 * Tests a table that is pasted in the middle of a season, in every order of work.
 *
 * @package gaffr
 */

/**
 * The official table has some of the matches. Whatever is typed before or after it is pasted,
 * each result counts once.
 */
class Gaffr_Pasted_Table_Test extends WP_UnitTestCase {

	/**
	 * What really happens: teams, round, days from now, and the score.
	 */
	const SEASON = array(
		array( 'alder', 'birch', 4, -8, 1, 0 ),
		array( 'cedar', 'dogwood', 4, -8, 2, 2 ),
		array( 'alder', 'cedar', 5, -2, 0, 3 ),
		array( 'birch', 'dogwood', 5, -1, 1, 1 ),
		array( 'alder', 'dogwood', 6, 5, 2, 0 ),
		array( 'birch', 'cedar', 6, 6, 0, 1 ),
	);

	/**
	 * Competition.
	 *
	 * @var int
	 */
	private $competition;

	/**
	 * When the test began. Nothing is played in the seconds that it takes.
	 *
	 * @var int
	 */
	private $now;

	/**
	 * Create a league, as an editor.
	 */
	public function set_up() {
		parent::set_up();
		do_action( 'rest_api_init', rest_get_server() ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$this->now         = time();
		$this->competition = self::factory()->post->create( array( 'post_type' => 'gaffr_competition' ) );
		$this->save( array() );
	}

	/**
	 * Work out a table by hand, from the one after three rounds.
	 *
	 * @param array[] $matches Matches as in SEASON.
	 * @return array[] Numbers keyed by team.
	 */
	private function work_out( $matches ) {
		$table = array();
		foreach ( array(
			'alder'   => array( 3, 2, 1, 0, 6, 2, 7 ),
			'birch'   => array( 3, 2, 0, 1, 5, 4, 6 ),
			'cedar'   => array( 3, 1, 0, 2, 3, 5, 3 ),
			'dogwood' => array( 3, 0, 1, 2, 2, 5, 1 ),
		) as $id => $row ) {
			$table[ $id ] = array_combine( array( 'played', 'won', 'drawn', 'lost', 'for', 'against', 'points' ), $row );
		}
		foreach ( $matches as list( $home, $away, , , $for, $against ) ) {
			foreach ( array( array( $home, $for, $against ), array( $away, $against, $for ) ) as list( $team, $own, $other ) ) {
				++$table[ $team ]['played'];
				++$table[ $team ][ array( 'lost', 'drawn', 'won' )[ ( $own <=> $other ) + 1 ] ];
				$table[ $team ]['for']     += $own;
				$table[ $team ]['against'] += $other;
				$table[ $team ]['points']  += array( 0, 1, 3 )[ ( $own <=> $other ) + 1 ];
			}
		}
		return $table;
	}

	/**
	 * Save the competition with a starting table.
	 *
	 * @param array[] $matches What the table has.
	 * @param array   $time    What the editor saves with it.
	 */
	private function save( $matches, $time = array() ) {
		$teams = array();
		foreach ( $this->work_out( $matches ) as $id => $start ) {
			$teams[] = compact( 'id', 'start' ) + array( 'name' => ucfirst( $id ) );
		}
		wp_update_post(
			array(
				'ID'           => $this->competition,
				'post_content' => wp_slash( get_comment_delimited_block_content( 'gaffr/competition', compact( 'teams' ) + $time, '' ) ),
			)
		);
	}

	/**
	 * Ask for what the editor knows.
	 *
	 * @return array
	 */
	private function read() {
		return rest_do_request( new WP_REST_Request( 'GET', '/gaffr/v1/competitions/' . $this->competition ) )->get_data();
	}

	/**
	 * Paste the table of the league, as getTableTime() in src/competition/teams.js does.
	 *
	 * @param array[] $season What happens.
	 * @param int     $before Number of the round that it is from before, or 0 for the next one.
	 */
	private function paste( $season, $before = 0 ) {
		$data   = $this->read();
		$rounds = array_column( $data['rounds'], null, 'number' );
		$first  = $before ? min( array_column( array_filter( $season, static fn( $matchup ) => $matchup[2] === $before ), 3 ) ) : 0;
		$this->save(
			array_filter( $season, static fn( $matchup ) => $matchup[2] !== $before && $matchup[3] < min( 0, $first ) ),
			array(
				'tableUntil'  => $before ? $rounds[ $before ]['tableUntil'] : $data['time'],
				'tableBefore' => $before,
			)
		);
	}

	/**
	 * Add a match.
	 *
	 * @param array $matchup As in SEASON.
	 * @param float $shift   Days that its date is wrong.
	 * @return int Match ID.
	 */
	private function add( $matchup, $shift = 0 ) {
		list( $home, $away, $round, $days ) = $matchup;
		$added                              = gaffr_create_match( $this->competition, compact( 'home', 'away', 'round' ) + array( 'kickoff' => $this->get_kickoff( $days + $shift ) ) );
		$this->assertNotWPError( $added );
		return $added['id'];
	}

	/**
	 * Get a kickoff.
	 *
	 * @param float $days Days from now.
	 * @return int
	 */
	private function get_kickoff( $days ) {
		return $this->now + (int) ( $days * DAY_IN_SECONDS );
	}

	/**
	 * Change a match.
	 *
	 * @param int   $id      Match ID.
	 * @param array $changes See gaffr_update_match().
	 */
	private function change( $id, $changes ) {
		$this->assertNotWPError( gaffr_update_match( $this->competition, $id, $changes ) );
	}

	/**
	 * Type the score of a match.
	 *
	 * @param int   $id      Match ID.
	 * @param array $matchup As in SEASON.
	 */
	private function type( $id, $matchup ) {
		$this->change(
			$id,
			array(
				'status' => 'full-time',
				'home'   => array( 'score' => $matchup[4] ),
				'away'   => array( 'score' => $matchup[5] ),
			)
		);
	}

	/**
	 * Check that the table has each match once.
	 *
	 * @param array[] $season  Matches.
	 * @param string  $message What was done.
	 */
	private function check( $season, $message ) {
		wp_cache_delete( $this->competition, 'gaffr_matches' );
		$competition = gaffr_get_competition( $this->competition );
		$rows        = gaffr_count_table( $competition, gaffr_get_matches( $this->competition ), gaffr_get_table_rules( 'soccer' ) );
		$expected    = $this->work_out( $season );
		foreach ( $expected as $id => $row ) {
			$this->assertSame( $row, array_intersect_key( array_merge( $row, $rows[ $id ] ), $row ), $message . ', ' . $id );
		}
	}

	/**
	 * Orders of work with one match, which begins with a wrong date where it is moved.
	 *
	 * @return array[]
	 */
	public function data_orders() {
		return array(
			array( 'paste add type' ),
			array( 'add paste type' ),
			array( 'add type paste' ),
			array( 'paste add type move' ),
			array( 'paste add move type' ),
			array( 'add paste type move' ),
			array( 'add paste move type' ),
			array( 'add type paste move' ),
			array( 'add move paste type' ),
			array( 'add type move paste' ),
			array( 'add move type paste' ),
		);
	}

	/**
	 * Each match of the season in turn is the one that somebody forgot, typed late or moved.
	 *
	 * @dataProvider data_orders
	 * @param string $order Steps.
	 */
	public function test_every_order( $order ) {
		$steps  = explode( ' ', $order );
		$shifts = in_array( 'move', $steps, true ) ? array( -1 / 48, 1 / 48, -1, 1, 2 ) : array( 0 );
		foreach ( self::SEASON as $index => $matchup ) {
			$ids = array();
			foreach ( array_diff_key( self::SEASON, array( $index => 1 ) ) as $other ) {
				$ids[] = $this->add( $other );
				$this->type( end( $ids ), $other );
			}
			foreach ( array( 0, 5, 6 ) as $before ) {
				foreach ( $shifts as $shift ) {
					$this->save( array() );
					$id = 0;
					foreach ( $steps as $step ) {
						if ( 'paste' === $step ) {
							$this->paste( self::SEASON, $before );
						} elseif ( 'add' === $step ) {
							$id = $this->add( $matchup, $shift );
						} elseif ( 'type' === $step ) {
							$this->type( $id, $matchup );
						} else {
							$this->change( $id, array( 'kickoff' => $this->get_kickoff( $matchup[3] ) ) );
						}
					}
					$this->check( self::SEASON, sprintf( '%s v %s, before round %d, %.2f days wrong', $matchup[0], $matchup[1], $before, $shift ) );
					wp_delete_post( $id, true );
				}
			}
			foreach ( $ids as $other ) {
				wp_delete_post( $other, true );
			}
		}
	}

	/**
	 * A match of round 4 is called off. It is played before or after the table is pasted, and
	 * somebody says so before or after.
	 */
	public function test_postponed_match() {
		foreach ( array( -1.5, -0.5, 3 ) as $days ) {
			$season       = self::SEASON;
			$season[1][3] = $days;
			foreach ( array( 0, 5, 6 ) as $before ) {
				foreach ( array( 'postpone move type paste', 'postpone move paste type', 'postpone paste move type', 'paste postpone move type', 'paste move type' ) as $order ) {
					$ids = array();
					foreach ( $season as $index => $matchup ) {
						$ids[ $index ] = $this->add( self::SEASON[ $index ] );
						if ( 1 !== $index ) {
							$this->type( $ids[ $index ], $matchup );
						}
					}
					$this->save( array() );
					foreach ( explode( ' ', $order ) as $step ) {
						if ( 'paste' === $step ) {
							$this->paste( $season, $before );
						} elseif ( 'postpone' === $step ) {
							$this->change( $ids[1], array( 'status' => 'postponed' ) );
						} elseif ( 'move' === $step ) {
							$this->change( $ids[1], array( 'kickoff' => $this->get_kickoff( $days ) ) );
						} else {
							$this->type( $ids[1], $season[1] );
						}
					}
					$this->check( $season, sprintf( '%s, played after %.1f days, before round %d', $order, $days, $before ) );
					foreach ( $ids as $id ) {
						wp_delete_post( $id, true );
					}
				}
			}
		}
	}

	/**
	 * A match of the round before is added when only the next round is in the competition. A
	 * live blog cannot ask for the round, so it takes the one that the table has.
	 */
	public function test_late_match_without_a_round() {
		$season = array(
			array( 'alder', 'birch', 4, -3, 1, 0 ),
			array( 'cedar', 'dogwood', 4, -3, 2, 2 ),
			array( 'alder', 'cedar', 5, 0.01, 0, 3 ),
			array( 'birch', 'dogwood', 5, 1, 1, 1 ),
		);
		$first  = $this->add( $season[2] );
		$this->paste( $season, 5 );
		$late = gaffr_create_match(
			$this->competition,
			array(
				'home'    => 'cedar',
				'away'    => 'dogwood',
				'kickoff' => $this->get_kickoff( -3 ),
			)
		);
		$this->assertSame( 4, $late['round'] );
		$this->type( $late['id'], $season[1] );
		$this->type( $first, $season[2] );
		$this->type( $this->add( $season[3] ), $season[3] );
		$this->check( $season, 'added late' );
	}

	/**
	 * A match of a late round was played long before it, so the table has it. That neither
	 * hides the matches in between, nor makes them count twice.
	 */
	public function test_match_played_early() {
		$season       = self::SEASON;
		$season[4][3] = -6;
		foreach ( $season as $matchup ) {
			$this->type( $this->add( $matchup ), $matchup );
		}
		foreach ( array( 0, 5 ) as $before ) {
			$this->paste( $season, $before );
			$this->check( $season, 'before round ' . $before );
		}
		$this->save(
			array_filter( $season, static fn( $matchup ) => $matchup[3] < 0 ),
			array(
				'tableUntil'  => array_column( $this->read()['rounds'], 'tableUntil', 'number' )[6],
				'tableBefore' => 6,
			)
		);
		$this->check( $season, 'before round 6' );
	}

	/**
	 * A second table, a corrected result, and one that is taken off and put back.
	 */
	public function test_paste_twice_and_correct() {
		$ids = array();
		foreach ( self::SEASON as $index => $matchup ) {
			$ids[ $index ] = $this->add( $matchup );
			$this->type( $ids[ $index ], $matchup );
		}
		$this->paste( self::SEASON, 5 );
		$this->check( self::SEASON, 'once' );
		$season       = self::SEASON;
		$season[3][4] = 4;
		$this->type( $ids[3], $season[3] );
		$this->check( $season, 'corrected' );
		$this->paste( $season );
		$this->check( $season, 'twice' );
		gaffr_set_match_deleted( $this->competition, $ids[3], true );
		gaffr_set_match_deleted( $this->competition, $ids[3], false );
		$this->check( $season, 'taken off and put back' );
	}

	/**
	 * While a match is on, a table from before its round takes its goals, and the editor hears
	 * that one from before the next round does not.
	 */
	public function test_match_that_is_on() {
		$season       = array_slice( self::SEASON, 0, 4 );
		$season[3][3] = -1 / 24;
		foreach ( array_slice( $season, 0, 3 ) as $matchup ) {
			$this->type( $this->add( $matchup ), $matchup );
		}
		$id = $this->add( $season[3] );
		foreach ( array( 'scheduled', 'live' ) as $status ) {
			$this->change( $id, array( 'status' => $status ) );
			$rounds = array_column( $this->read()['rounds'], null, 'number' );
			$this->assertSame( array( false, true ), array( $rounds[4]['isOn'], $rounds[5]['isOn'] ), $status );
			$this->assertSame( array( true, false ), array( $rounds[4]['isOver'], $rounds[5]['isOver'] ), $status );
		}
		$this->paste( $season, 5 );
		$this->type( $id, $season[3] );
		$this->check( $season, 'before its round' );
	}

	/**
	 * A round is over when its matches must be, also when nobody has typed a score. The editor
	 * then proposes the next one.
	 */
	public function test_round_without_scores_is_over() {
		foreach ( array_slice( self::SEASON, 0, 4 ) as $matchup ) {
			$this->add( $matchup );
		}
		$this->assertSame( array( true, true ), array_column( $this->read()['rounds'], 'isOver' ) );
	}

	/**
	 * The first table of a new competition, before it has any match: from before today's
	 * matches, or from now.
	 */
	public function test_first_table() {
		$data = $this->read();
		$this->assertSame( array(), $data['rounds'] );
		$add = function ( $home, $away, $kickoff ) {
			$id = gaffr_create_match(
				$this->competition,
				array(
					'home'    => $home,
					'away'    => $away,
					'kickoff' => $kickoff,
				)
			)['id'];
			$this->type( $id, array( $home, $away, 0, 0, 1, 0 ) );
		};
		foreach ( array(
			array( $data['today'] - 1, array( 0, 1 ) ),
			array( $data['time'], array( 0, 0 ) ),
		) as list( $until, $more ) ) {
			$this->save( array(), array( 'tableUntil' => $until ) );
			$add( 'alder', 'birch', $data['today'] - 3 * HOUR_IN_SECONDS );
			$add( 'cedar', 'dogwood', $data['today'] );
			wp_cache_delete( $this->competition, 'gaffr_matches' );
			$matches = gaffr_get_matches( $this->competition );
			$rows    = gaffr_count_table( gaffr_get_competition( $this->competition ), $matches, gaffr_get_table_rules( 'soccer' ) );
			$this->assertSame( $more, array( $rows['alder']['played'] - 3, $rows['cedar']['played'] - 3 ) );
			$this->assertSame( 3, $matches[0]['round'], 'The last round of the table.' );
			foreach ( $matches as $matchup ) {
				wp_delete_post( $matchup['id'], true );
			}
		}
	}
}
