<?php
/**
 * Tests how the table of a competition is worked out.
 *
 * All expected numbers were worked out by hand.
 *
 * @package gaffr
 */

/**
 * The arithmetic of a league.
 */
class Gaffr_Table_Test extends WP_UnitTestCase {

	/**
	 * First kickoff of the round, a Saturday at 15:00 UTC.
	 */
	const KICKOFF = 1796482800;

	/**
	 * Four teams after three matches each.
	 *
	 * @param array $changes Attributes to replace.
	 * @return array
	 */
	private static function league( $changes = array() ) {
		$rows  = array(
			'alder'   => array( 3, 2, 1, 0, 6, 2, 7 ),
			'birch'   => array( 3, 2, 0, 1, 5, 4, 6 ),
			'cedar'   => array( 3, 1, 0, 2, 3, 5, 3 ),
			'dogwood' => array( 3, 0, 1, 2, 2, 5, 1 ),
		);
		$teams = array();
		foreach ( $rows as $id => $row ) {
			$teams[] = array(
				'id'    => $id,
				'name'  => ucfirst( $id ),
				'start' => array_combine( array( 'played', 'won', 'drawn', 'lost', 'for', 'against', 'points' ), $row ),
			);
		}
		return gaffr_clean_competition( $changes + array( 'teams' => $teams ) );
	}

	/**
	 * Make a match.
	 *
	 * @param string $home    Home team.
	 * @param string $away    Away team.
	 * @param string $score   Such as "1-0".
	 * @param array  $changes Other fields.
	 * @return array
	 */
	private static function play( $home, $away, $score = '0-0', $changes = array() ) {
		static $id           = 0;
		list( $own, $other ) = array_map( 'intval', explode( '-', $score ) );
		return $changes + array(
			'id'      => ++$id,
			'home'    => $home,
			'away'    => $away,
			'round'   => 4,
			'kickoff' => self::KICKOFF,
			'status'  => 'live',
			'started' => 0,
			'counts'  => false,
			'numbers' => array(
				'home' => array( 'score' => $own ),
				'away' => array( 'score' => $other ),
			),
		);
	}

	/**
	 * Work out a table and write it as text.
	 *
	 * @param array[] $matches Matches.
	 * @param array   $changes Attributes of the competition to replace.
	 * @param int     $later   Seconds since the first kickoff.
	 * @return string[] Such as "birch 4 3 0 1 6-4 9 up 1".
	 */
	private static function table( $matches, $changes = array(), $later = HOUR_IN_SECONDS ) {
		$table = gaffr_get_live_table( self::league( $changes ), $matches, gaffr_get_table_rules( 'soccer' ), self::KICKOFF + $later );
		$lines = array();
		foreach ( $table['rows'] as $id => $row ) {
			$numbers = $row['numbers'];
			$moved   = $row['moved'] ? ( $row['moved'] > 0 ? ' up ' : ' down ' ) . abs( $row['moved'] ) : '';
			$lines[] = "$id {$numbers['played']} {$numbers['won']} {$numbers['drawn']} {$numbers['lost']} {$numbers['for']}-{$numbers['against']} {$numbers['points']}$moved";
		}
		return $lines;
	}

	/**
	 * A kickoff is a draw, a goal turns it, and taking it back leaves no trace.
	 */
	public function test_goal_and_back() {
		$level = array( 'alder 4 2 2 0 6-2 8', 'birch 4 2 1 1 5-4 7', 'cedar 4 1 1 2 3-5 4', 'dogwood 4 0 2 2 2-5 2' );
		$rest  = self::play( 'cedar', 'dogwood' );
		$this->assertSame( $level, self::table( array( self::play( 'alder', 'birch' ), $rest ) ) );
		$this->assertSame(
			array( 'birch 4 3 0 1 6-4 9 up 1', 'alder 4 2 1 1 6-3 7 down 1', 'cedar 4 1 1 2 3-5 4', 'dogwood 4 0 2 2 2-5 2' ),
			self::table( array( self::play( 'alder', 'birch', '0-1' ), $rest ) )
		);
		$this->assertSame( $level, self::table( array( self::play( 'alder', 'birch' ), $rest ) ) );
	}

	/**
	 * The whistle changes no number.
	 */
	public function test_full_time_changes_nothing() {
		$tables = array();
		foreach ( array( 'live', 'half-time', 'full-time' ) as $status ) {
			$tables[] = self::table( array( self::play( 'alder', 'birch', '2-3', array( 'status' => $status ) ) ) );
		}
		$this->assertSame( array( 'birch 4 3 0 1 8-6 9 up 1', 'alder 4 2 1 1 8-5 7 down 1', 'cedar 3 1 0 2 3-5 3', 'dogwood 3 0 1 2 2-5 1' ), $tables[0] );
		$this->assertSame( $tables[0], $tables[1] );
		$this->assertSame( $tables[0], $tables[2] );
	}

	/**
	 * Matches that are to come, are postponed or were abandoned do not count, unless the
	 * editor says so for the last one.
	 */
	public function test_statuses_that_do_not_count() {
		$start = array( 'alder 3 2 1 0 6-2 7', 'birch 3 2 0 1 5-4 6', 'cedar 3 1 0 2 3-5 3', 'dogwood 3 0 1 2 2-5 1' );
		foreach ( array( 'scheduled', 'postponed', 'abandoned' ) as $status ) {
			$this->assertSame( $start, self::table( array( self::play( 'alder', 'birch', '0-4', array( 'status' => $status ) ) ) ), $status );
		}
		$counts = array(
			'status' => 'abandoned',
			'counts' => true,
		);
		$this->assertSame( 'birch 4 3 0 1 9-4 9 up 1', self::table( array( self::play( 'alder', 'birch', '0-4', $counts ) ) )[0] );
	}

	/**
	 * Level on points: the difference, then the goals, then the order of the teams.
	 */
	public function test_ties() {
		$teams = static function ( $rows ) {
			$teams = array();
			foreach ( $rows as $id => list( $scored, $against ) ) {
				$teams[] = array(
					'id'    => $id,
					'name'  => $id,
					'start' => array(
						'won'     => 2,
						'for'     => $scored,
						'against' => $against,
					),
				);
			}
			return array( 'teams' => $teams );
		};
		$ids   = static fn( $changes ) => array_map( static fn( $line ) => strtok( $line, ' ' ), self::table( array(), $changes ) );

		$this->assertSame(
			array( 'b', 'a' ),
			$ids(
				$teams(
					array(
						'a' => array( 5, 3 ),
						'b' => array( 4, 1 ),
					)
				)
			),
			'difference'
		);
		$this->assertSame(
			array( 'b', 'a' ),
			$ids(
				$teams(
					array(
						'a' => array( 4, 2 ),
						'b' => array( 5, 3 ),
					)
				)
			),
			'goals'
		);
		$this->assertSame(
			array( 'a', 'b' ),
			$ids(
				$teams(
					array(
						'a' => array( 5, 3 ),
						'b' => array( 5, 3 ),
					)
				)
			),
			'order'
		);
		$this->assertSame(
			array( 'a', 'b' ),
			$ids(
				array( 'ties' => 'hand' ) + $teams(
					array(
						'a' => array( 1, 9 ),
						'b' => array( 9, 1 ),
					)
				)
			),
			'by hand'
		);

		$level = gaffr_get_live_table(
			gaffr_clean_competition(
				$teams(
					array(
						'a' => array( 5, 3 ),
						'b' => array( 5, 3 ),
						'c' => array( 1, 0 ),
					)
				)
			),
			array(),
			gaffr_get_table_rules( 'soccer' ),
			0
		);
		$this->assertSame( array( false, true, false ), array_column( $level['rows'], 'level' ) );
	}

	/**
	 * Points that were taken away count before, during and after a round.
	 */
	public function test_points_taken_away() {
		$teams = self::league()['teams'];

		$teams[0]['deducted'] = 3;
		$this->assertSame(
			array( 'alder 4 3 1 0 8-2 7 up 1', 'birch 4 2 0 2 5-6 6 down 1' ),
			array_slice( self::table( array( self::play( 'alder', 'birch', '2-0' ) ), array( 'teams' => $teams ) ), 0, 2 )
		);
		$this->assertSame( 'birch 3 2 0 1 5-4 6', self::table( array(), array( 'teams' => $teams ) )[0] );
	}

	/**
	 * A match that was postponed counts from when it is played, and the arrows of that day
	 * include it, whatever its round is called.
	 */
	public function test_postponed_match_is_played_later() {
		$late    = 18 * DAY_IN_SECONDS;
		$matches = array(
			self::play( 'alder', 'birch', '1-0', array( 'status' => 'full-time' ) ),
			self::play( 'cedar', 'dogwood', '0-0', array( 'status' => 'postponed' ) ),
			self::play(
				'dogwood',
				'alder',
				'1-0',
				array(
					'round'   => 5,
					'status'  => 'full-time',
					'kickoff' => self::KICKOFF + 7 * DAY_IN_SECONDS,
				)
			),
		);
		$this->assertSame(
			array( 'alder 5 3 1 1 7-3 10', 'birch 4 2 0 2 5-5 6', 'dogwood 4 1 1 2 3-5 4 up 1', 'cedar 3 1 0 2 3-5 3 down 1' ),
			self::table( $matches, array(), 8 * DAY_IN_SECONDS )
		);

		$matches[1] = self::play( 'cedar', 'dogwood', '1-0', array( 'kickoff' => self::KICKOFF + $late ) );
		$groups     = gaffr_group_matches( $matches );
		$this->assertSame( array( 4, 5, 4 ), array_column( $groups, 'round' ) );
		$this->assertSame(
			array( 'alder 5 3 1 1 7-3 10', 'birch 4 2 0 2 5-5 6', 'cedar 4 2 0 2 4-5 6', 'dogwood 5 1 1 3 3-6 4' ),
			self::table( $matches, array(), $late + HOUR_IN_SECONDS )
		);
	}

	/**
	 * A match that was moved into another round is one of that day.
	 */
	public function test_moved_match_joins_the_round_of_its_date() {
		$week    = 7 * DAY_IN_SECONDS;
		$matches = array(
			self::play( 'alder', 'birch' ),
			self::play( 'cedar', 'dogwood', '0-0', array( 'kickoff' => self::KICKOFF + $week + DAY_IN_SECONDS ) ),
			self::play(
				'birch',
				'alder',
				'0-0',
				array(
					'round'   => 5,
					'kickoff' => self::KICKOFF + $week,
				)
			),
		);
		$groups  = gaffr_group_matches( $matches );
		$this->assertSame( array( 4, 5 ), array_column( $groups, 'round' ) );
		$this->assertSame( array( 1, 2 ), array_map( static fn( $group ) => count( $group['matches'] ), $groups ) );
	}

	/**
	 * A result that is corrected a week later changes the table of today, and its arrows.
	 */
	public function test_correction_a_week_later() {
		$later = array(
			'round'   => 5,
			'status'  => 'full-time',
			'kickoff' => self::KICKOFF + 7 * DAY_IN_SECONDS,
		);
		$done  = array( 'status' => 'full-time' );
		$next  = self::play( 'alder', 'cedar', '0-0', $later );
		$this->assertSame(
			array( 'alder 5 3 2 0 7-2 11', 'birch 4 2 0 2 5-5 6' ),
			array_slice( self::table( array( self::play( 'alder', 'birch', '1-0', $done ), $next ), array(), 8 * DAY_IN_SECONDS ), 0, 2 )
		);
		$this->assertSame(
			array( 'birch 4 3 0 1 6-4 9', 'alder 5 2 2 1 6-3 8' ),
			array_slice( self::table( array( self::play( 'alder', 'birch', '0-1', $done ), $next ), array(), 8 * DAY_IN_SECONDS ), 0, 2 )
		);
	}

	/**
	 * Results that a newer starting table has already are not added again. A match of the
	 * next round counts whenever it is played.
	 */
	public function test_table_until() {
		$until = array( 'tableUntil' => self::KICKOFF );
		$old   = self::play( 'alder', 'birch', '5-0', array( 'status' => 'full-time' ) );
		$this->assertSame( 'alder 3 2 1 0 6-2 7', self::table( array( $old ), $until )[0] );
		$this->assertSame( 'alder 4 3 1 0 11-2 10', self::table( array( $old ), array( 'tableUntil' => 0 ) )[0] );

		$next = static fn( $days ) => self::play(
			'alder',
			'birch',
			'5-0',
			array(
				'round'   => 5,
				'status'  => 'full-time',
				'kickoff' => self::KICKOFF + $days * DAY_IN_SECONDS,
			)
		);
		foreach ( array( 5, 6, 7 ) as $days ) {
			$this->assertSame( 'alder 4 3 1 0 11-2 10', self::table( array( $old, $next( $days ) ), $until, 8 * DAY_IN_SECONDS )[0], $days . ' days later' );
		}
	}

	/**
	 * A match of an earlier round, played after the last one, hides neither the round nor its
	 * arrows.
	 */
	public function test_moved_match_keeps_the_round() {
		$done    = static fn( $home, $away, $score, $round, $days ) => self::play(
			$home,
			$away,
			$score,
			array(
				'round'   => $round,
				'status'  => 'full-time',
				'kickoff' => self::KICKOFF + $days * DAY_IN_SECONDS,
			)
		);
		$week    = array( $done( 'alder', 'birch', '0-1', 5, 7 ), $done( 'cedar', 'dogwood', '0-0', 5, 7 ), $done( 'birch', 'dogwood', '1-0', 4, 0 ), $done( 'alder', 'cedar', '1-0', 4, 0 ) );
		$groups  = static fn( $days ) => gaffr_group_matches( array_merge( $week, array( $done( 'dogwood', 'cedar', '0-1', 3, $days ) ) ) );
		$rules   = gaffr_get_table_rules( 'soccer' );
		$current = static fn( $days, $later ) => $groups( $days )[ gaffr_get_current_group( $groups( $days ), $rules, self::KICKOFF + $later * DAY_IN_SECONDS ) ];
		$state   = static function ( $days, $later ) use ( $week, $done, $rules ) {
			$table = gaffr_get_live_table( self::league(), array_merge( $week, array( $done( 'dogwood', 'cedar', '0-1', 3, $days ) ) ), $rules, self::KICKOFF + $later * DAY_IN_SECONDS );
			return array( $table['state'], $table['round'], array_column( $table['rows'], 'moved' ) );
		};
		$this->assertCount( 3, $current( 8, 9 )['matches'], 'The next day it is one of the round.' );
		$this->assertSame( array( 'after', 5, array( 1, -1, 0, 0 ) ), $state( 8, 9 ) );
		$this->assertCount( 1, $current( 11, 12 )['matches'], 'Days later it is alone in the scores.' );
		$this->assertSame( array( 'after', 5, array( 1, -1, 0, 0 ) ), $state( 11, 12 ) );
	}

	/**
	 * A whole round that is played after a later one is the round that is on, for the scores
	 * and for the table. What is left of a round with many matches is not.
	 */
	public function test_round_played_after_a_later_one() {
		$league = self::league();
		$play   = static fn( $round, $days, $count, $status ) => array_map(
			static fn( $number ) => array( 'id' => 100 * $round + $number ) + self::play(
				'alder',
				'birch',
				'1-0',
				array(
					'round'   => $round,
					'status'  => $status,
					'kickoff' => self::KICKOFF + $days * DAY_IN_SECONDS + $number,
				)
			),
			range( 1, $count )
		);
		$rules  = gaffr_get_table_rules( 'soccer' );
		foreach ( array(
			array( 2, 3, 3 ),
			array( 5, 5, 3 ),
			array( 2, 10, 4 ),
			array( 1, 2, 4 ),
		) as list( $late, $early, $expected ) ) {
			$matches = array_merge( $play( 4, 0, $early, 'full-time' ), $play( 3, 7, $late, 'live' ) );
			$now     = self::KICKOFF + 7 * DAY_IN_SECONDS + HOUR_IN_SECONDS;
			$this->assertSame( $expected, gaffr_get_live_table( $league, $matches, $rules, $now )['round'], "$late after $early" );
			if ( 3 === $expected ) {
				$groups = gaffr_group_matches( $matches );
				$this->assertSame( 3, $groups[ gaffr_get_current_group( $groups, $rules, $now ) ]['round'], "$late after $early" );
			}
		}
	}

	/**
	 * A sport cannot count a column twice.
	 */
	public function test_numbers_that_are_taken() {
		$number = static fn( $label ) => array( 'label' => $label );
		$rules  = gaffr_clean_table_rules(
			array(
				'bonus_column' => 'extra',
				'numbers'      => array_fill_keys( array( 'score', 'points', 'for', 'won', 'extra', 'tries' ), $number( 'Tries' ) ),
			)
		);
		$this->assertSame( array( 'tries' ), array_keys( $rules['numbers'] ) );
	}

	/**
	 * A match without one of its teams, or against itself, counts for nobody.
	 */
	public function test_unknown_teams() {
		$start = self::table( array() );
		$this->assertSame( $start, self::table( array( self::play( 'alder', 'elm', '3-0' ), self::play( 'birch', 'birch', '3-0' ) ) ) );
	}

	/**
	 * What the line under the title says.
	 */
	public function test_state() {
		$state = static function ( $matches, $later = HOUR_IN_SECONDS ) {
			$table = gaffr_get_live_table( self::league(), $matches, gaffr_get_table_rules( 'soccer' ), self::KICKOFF + $later );
			return array( $table['state'], $table['round'], $table['open'] );
		};
		$soon  = array(
			'status'  => 'scheduled',
			'kickoff' => self::KICKOFF + DAY_IN_SECONDS,
		);
		$this->assertSame( array( '', null, 0 ), $state( array() ) );
		$this->assertSame( array( 'before', 4, 0 ), $state( array( self::play( 'alder', 'birch', '0-0', array( 'status' => 'scheduled' ) ) ), -DAY_IN_SECONDS ) );
		$this->assertSame( array( 'live', 4, 1 ), $state( array( self::play( 'alder', 'birch' ), self::play( 'cedar', 'dogwood', '0-0', $soon ) ) ) );
		$this->assertSame( array( 'after', 4, 1 ), $state( array( self::play( 'alder', 'birch', '0-0', array( 'status' => 'full-time' ) ), self::play( 'cedar', 'dogwood', '0-0', $soon ) ) ) );
		$this->assertSame( array( 'after', 4, 0 ), $state( array( self::play( 'alder', 'birch' ) ), 3 * HOUR_IN_SECONDS ), 'Nobody has closed it.' );
	}

	/**
	 * Three hours after the kickoff, or after a late start, nobody plays any more.
	 */
	public function test_forgotten_match() {
		$rules = gaffr_get_table_rules( 'soccer' );
		$game  = self::play( 'alder', 'birch' );
		$end   = self::KICKOFF + 3 * HOUR_IN_SECONDS;
		$this->assertTrue( gaffr_is_match_on( $game, $rules, $end - 1 ) );
		$this->assertFalse( gaffr_is_match_on( $game, $rules, $end ) );
		$this->assertTrue( gaffr_is_match_on( array( 'started' => self::KICKOFF + HOUR_IN_SECONDS ) + $game, $rules, $end ) );
		$this->assertCount( 4, self::table( array( $game ), array(), DAY_IN_SECONDS ) );
		$this->assertSame( 'alder 4 2 2 0 6-2 8', self::table( array( $game ), array(), DAY_IN_SECONDS )[0], 'The score still counts.' );
	}

	/**
	 * Pages ask from ten minutes before a kickoff until the round is over, and not between
	 * Saturday and Sunday.
	 */
	public function test_asking_time() {
		$rules    = gaffr_get_table_rules( 'soccer' );
		$at       = static fn( $hours, $status = 'scheduled' ) => self::play(
			'alder',
			'birch',
			'0-0',
			array(
				'status'  => $status,
				'kickoff' => self::KICKOFF + $hours * HOUR_IN_SECONDS,
			)
		);
		$ask      = static fn( $matches, $hours ) => array_map( static fn( $time ) => $time ? ( $time - self::KICKOFF ) / HOUR_IN_SECONDS : 0, gaffr_get_asking_time( $matches, $rules, self::KICKOFF + (int) ( $hours * HOUR_IN_SECONDS ) ) );
		$saturday = array( $at( 0 ), $at( 2 ), $at( 24 ) );
		$this->assertEquals( array( -1 / 6, 5 ), $ask( $saturday, -5 ) );
		$this->assertEquals( array( 24 - 1 / 6, 27 ), $ask( array( $at( 0, 'full-time' ), $at( 2, 'full-time' ), $at( 24 ) ), 6 ) );
		$this->assertEquals( array( 0, 0 ), $ask( array( $at( 0, 'full-time' ), $at( 0, 'postponed' ), $at( 0, 'abandoned' ) ), 1 ) );
		$this->assertEquals( array( 0, 0 ), $ask( array( $at( 0, 'live' ) ), 3 ) );
		foreach ( array( 'postponed', 'abandoned' ) as $status ) {
			$off = array( 'called' => self::KICKOFF + HOUR_IN_SECONDS ) + $at( 0, $status );
			$this->assertEquals( array( 1, 1.25 ), $ask( array( $off, $at( 24 ) ), 1.1 ), 'It can be a slip.' );
			$this->assertEquals( array( 24 - 1 / 6, 27 ), $ask( array( $off, $at( 24 ) ), 1.25 ) );
		}
	}

	/**
	 * The round that is on, then the one that is over, then the next one.
	 */
	public function test_current_round() {
		$rules  = gaffr_get_table_rules( 'soccer' );
		$week   = 7 * DAY_IN_SECONDS;
		$groups = static fn( $status ) => gaffr_group_matches(
			array(
				self::play( 'alder', 'birch', '0-0', array( 'status' => $status ) ),
				self::play(
					'birch',
					'alder',
					'0-0',
					array(
						'round'   => 5,
						'status'  => 'scheduled',
						'kickoff' => self::KICKOFF + $week,
					)
				),
			)
		);
		$at     = static fn( $groups, $time ) => gaffr_get_current_group( $groups, $rules, self::KICKOFF + $time );
		$this->assertNull( $at( array(), 0 ) );
		$this->assertSame( 0, $at( $groups( 'scheduled' ), -DAY_IN_SECONDS ) );
		$this->assertSame( 0, $at( $groups( 'live' ), HOUR_IN_SECONDS ) );
		$this->assertSame( 0, $at( $groups( 'full-time' ), DAY_IN_SECONDS ) );
		$this->assertSame( 1, $at( $groups( 'full-time' ), 3 * DAY_IN_SECONDS ) );
		$this->assertSame( 1, $at( $groups( 'full-time' ), 5 * $week ), 'The last one stays.' );
	}

	/**
	 * The function for bonus points gets all numbers of the sport, also those that a match does
	 * not have yet.
	 */
	public function test_bonus_function_gets_every_number() {
		$got   = array();
		$rules = gaffr_clean_table_rules(
			array(
				'numbers' => array( 'rings' => array( 'label' => 'Rings' ) ),
				'bonus'   => static function ( $own, $other ) use ( &$got ) {
					$got[] = array( $own, $other );
					return $own['rings'] > $other['rings'] ? 1 : 0;
				},
			)
		);
		$typed = self::play( 'alder', 'birch', '2-1' );

		$typed['numbers']['home']['rings'] = 3;
		$this->assertSame( 1, gaffr_get_bonus_points( $rules, self::league(), $typed, 'home' ) );
		$this->assertSame( 0, gaffr_get_bonus_points( $rules, self::league(), self::play( 'alder', 'birch' ), 'away' ) );
		$this->assertEquals(
			array(
				array(
					array(
						'score' => 2,
						'rings' => 3,
					),
					array(
						'score' => 1,
						'rings' => 0,
					),
				),
				array_fill(
					0,
					2,
					array(
						'score' => 0,
						'rings' => 0,
					)
				),
			),
			$got
		);
	}

	/**
	 * A made-up sport: 5 points for a win, 2 for a draw, 1 for a loss, one more for three
	 * rings, and one for a defeat by one. Rings decide before the difference.
	 */
	public function test_made_up_sport() {
		add_filter(
			'gaffr_sports',
			static function ( $sports ) {
				$column            = static fn( $label ) => array(
					'short' => $label[0],
					'label' => $label,
				);
				$sports['hoopla']  = array(
					'columns' => array(
						'played'       => $column( 'Played' ),
						'points'       => $column( 'Points' ),
						'rings'        => $column( 'Rings' ),
						'hoopla-bonus' => $column( 'Bonus' ),
					),
					'table'   => array(
						'win'          => 5,
						'draw'         => 2,
						'loss'         => 1,
						'numbers'      => array(
							'rings' => array(
								'label' => 'Rings',
								'kinds' => array( 'hoopla-ring' ),
							),
						),
						'options'      => array(
							'rings' => 'Bonus point for three rings',
							'close' => 'Bonus point for a defeat by one',
						),
						'bonus'        => static fn( $own, $other, $play ) => (int) ( ! empty( $play['options']['rings'] ) && $own['rings'] >= 3 ) + (int) ( ! empty( $play['options']['close'] ) && 1 === $other['score'] - $own['score'] ),
						'bonus_column' => 'hoopla-bonus',
						'order'        => array( 'points', 'rings', 'difference' ),
						'words'        => array(
							'score' => 'Pegs',
							'order' => 'Rings, then the difference',
							'round' => 'Fair %s',
						),
						'lasts'        => HOUR_IN_SECONDS,
					),
				);
				$sports['sailing'] = array( 'columns' => array( 'points' => $column( 'Points' ) ) );
				return $sports;
			}
		);
		$this->assertNull( gaffr_get_table_rules( 'sailing' ) );
		$this->assertNull( gaffr_get_table_rules( 'unknown' ) );
		$rules = gaffr_get_table_rules( 'hoopla' );
		$this->assertSame( 'Fair %s', $rules['words']['round'] );

		$teams = array(
			array(
				'id'    => 'ash',
				'name'  => 'Ash',
				'start' => array(
					'played' => 1,
					'points' => 5,
					'rings'  => 2,
				),
			),
			array(
				'id'    => 'elm',
				'name'  => 'Elm',
				'start' => array(
					'played'       => 1,
					'points'       => 2,
					'rings'        => 4,
					'hoopla-bonus' => 1,
				),
			),
		);
		$game  = array(
			'numbers' => array(
				'home' => array(
					'score' => 7,
					'rings' => 1,
				),
				'away' => array(
					'score' => 6,
					'rings' => 3,
				),
			),
		) + self::play( 'ash', 'elm' );
		$count = static function ( $options ) use ( $teams, $rules, $game ) {
			$league = gaffr_clean_competition(
				array(
					'sport'   => 'hoopla',
					'teams'   => $teams,
					'options' => $options,
				)
			);
			return array_map(
				static fn( $row ) => array( $row['points'], $row['rings'], $row['hoopla-bonus'] ),
				gaffr_count_table( $league, array( $game ), $rules )
			);
		};
		$this->assertSame(
			array(
				'ash' => array( 10, 3, 0 ),
				'elm' => array( 5, 7, 3 ),
			),
			$count( array() )
		);
		$this->assertSame( array( 4, 7, 2 ), $count( array( 'rings' => false ) )['elm'] );
		$this->assertFalse( gaffr_is_match_on( $game, $rules, self::KICKOFF + HOUR_IN_SECONDS ) );
	}
}
