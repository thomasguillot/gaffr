<?php
/**
 * Tests which match a live blog gets, by the rules in docs/develop/data.md.
 *
 * @package gaffr
 */

/**
 * The first live blog has a match, had it or never did. The second one has the same teams.
 */
class Gaffr_Match_Owner_Test extends WP_UnitTestCase {

	const FIRST  = 'aaaa1111bbbb2222cccc';
	const SECOND = 'dddd1111bbbb2222cccc';

	/**
	 * Seconds between the kickoff of the match and that of the second live blog.
	 */
	const DISTANCES = array(
		'the same time' => HOUR_IN_SECONDS,
		'near'          => DAY_IN_SECONDS,
		'far'           => 20 * DAY_IN_SECONDS,
	);

	/**
	 * What the second live blog gets at the same time, near and far.
	 */
	const RULES = array(
		'scheduled'         => array(
			'has one'   => array( 'taken', 'taken', 'add' ),
			'had one'   => array( 'found', 'found', 'found' ),
			'never had' => array( 'found', 'found', 'found' ),
		),
		'scheduled again'   => array(
			'has one'   => array( 'found', 'found', 'found' ),
			'had one'   => array( 'found', 'found', 'found' ),
			'never had' => array( 'found', 'found', 'found' ),
		),
		'live'              => array(
			'has one'   => array( 'taken', 'taken', 'add' ),
			'had one'   => array( 'found', 'found', 'add' ),
			'never had' => array( 'found', 'found', 'add' ),
		),
		'full-time'         => array(
			'has one'   => array( 'taken', 'taken', 'add' ),
			'had one'   => array( 'found', 'found', 'add' ),
			'never had' => array( 'found', 'found', 'add' ),
		),
		'postponed'         => array(
			'has one'   => array( 'taken', 'found', 'found' ),
			'had one'   => array( 'found', 'found', 'found' ),
			'never had' => array( 'found', 'found', 'found' ),
		),
		'abandoned'         => array(
			'has one'   => array( 'taken', 'add', 'add' ),
			'had one'   => array( 'found', 'add', 'add' ),
			'never had' => array( 'add', 'add', 'add' ),
		),
		'abandoned counted' => array(
			'has one'   => array( 'taken', 'add', 'add' ),
			'had one'   => array( 'found', 'add', 'add' ),
			'never had' => array( 'add', 'add', 'add' ),
		),
	);

	/**
	 * Competition.
	 *
	 * @var int
	 */
	private $competition;

	/**
	 * Posts with the first and the second live blog.
	 *
	 * @var int[]
	 */
	private $posts;

	/**
	 * Every combination of the rules.
	 *
	 * @return array[]
	 */
	public function data_rules() {
		$data = array();
		foreach ( self::RULES as $status => $histories ) {
			foreach ( $histories as $history => $states ) {
				foreach ( array_keys( self::DISTANCES ) as $index => $distance ) {
					$data[ "$status, $history, $distance" ] = array( $status, $history, $distance, $states[ $index ] );
				}
			}
		}
		return $data;
	}

	/**
	 * Create a post with a live blog.
	 *
	 * @param string $liveblog_id Live blog ID.
	 * @param int    $kickoff     Unix timestamp, or 0.
	 * @return int
	 */
	private function create_post( $liveblog_id, $kickoff ) {
		// The first one is from before the match was called off.
		$date = gmdate( 'Y-m-d H:i:s', self::FIRST === $liveblog_id ? time() - 40 * DAY_IN_SECONDS : time() );
		return self::factory()->post->create(
			array(
				'post_date'     => $date,
				'post_date_gmt' => $date,
				'post_content'  => wp_slash(
					get_comment_delimited_block_content(
						'gaffr/liveblog',
						array(
							'liveblogId'  => $liveblog_id,
							'competition' => $this->competition,
							'homeTeam'    => 'alder',
							'awayTeam'    => 'birch',
							'kickoff'     => $kickoff,
						),
						''
					)
				),
			)
		);
	}

	/**
	 * Set up a match with its history, and the post with the second live blog.
	 *
	 * @param string $status   Status, as in RULES.
	 * @param string $history  Whether it has a live blog.
	 * @param string $distance How far away the second kickoff is.
	 * @return int Match ID.
	 */
	private function set_up_match( $status, $history, $distance ) {
		$teams = array();
		foreach ( array( 'alder', 'birch' ) as $id ) {
			$teams[] = array(
				'id'   => $id,
				'name' => ucfirst( $id ),
			);
		}
		$this->competition = self::factory()->post->create(
			array(
				'post_type'    => 'gaffr_competition',
				'post_content' => get_comment_delimited_block_content( 'gaffr/competition', array( 'teams' => $teams ), '' ),
			)
		);

		$is_again    = 'scheduled again' === $status;
		$is_planned  = $is_again || 'scheduled' === $status;
		$is_off      = str_starts_with( $status, 'abandoned' ) || 'postponed' === $status;
		$kickoff     = time() + ( $is_planned ? 1 : -1 ) * self::DISTANCES[ $distance ];
		$old         = time() - 30 * DAY_IN_SECONDS;
		$id          = gaffr_create_match(
			$this->competition,
			array(
				'home'    => 'alder',
				'away'    => 'birch',
				'kickoff' => $is_again ? $old : $kickoff,
			)
		)['id'];
		$this->posts = array();
		if ( 'never had' !== $history ) {
			$this->posts['first'] = $this->create_post( self::FIRST, $is_again ? $old : $kickoff );
			if ( in_array( $status, array( 'live', 'full-time', 'abandoned', 'abandoned counted' ), true ) ) {
				$entry = array(
					'kind'   => 'goal',
					'team'   => 'home',
					'minute' => '3',
					'date'   => $kickoff + 60,
				);
				gaffr_save_entry( $this->posts['first'], self::FIRST, $entry );
				gaffr_update_state( $this->posts['first'], self::FIRST, array( 'status' => 'live' === $status ? 'live' : 'ended' ) );
			}
		} elseif ( ! $is_planned && 'postponed' !== $status ) {
			gaffr_write_match(
				$id,
				array(
					'status'     => 'live' === $status ? 'live' : 'full-time',
					'started'    => $kickoff,
					'home_score' => 1,
				)
			);
		}
		if ( $is_off ) {
			gaffr_update_match(
				$this->competition,
				$id,
				array(
					'status' => explode( ' ', $status )[0],
					'counts' => 'abandoned counted' === $status,
				)
			);
		}
		if ( $is_again ) {
			gaffr_update_match( $this->competition, $id, array( 'status' => 'postponed' ) );
			gaffr_update_match( $this->competition, $id, array( 'kickoff' => $kickoff ) );
		}
		if ( 'had one' === $history ) {
			wp_trash_post( $this->posts['first'] );
		}
		return $id;
	}

	/**
	 * Get the matches: status and score, keyed by ID.
	 *
	 * @return string[]
	 */
	private function read() {
		wp_cache_delete( $this->competition, 'gaffr_matches' );
		$found = array();
		foreach ( gaffr_get_matches( $this->competition ) as $matchup ) {
			$found[ $matchup['id'] ] = $matchup['status'] . ' ' . $matchup['numbers']['home']['score'] . '-' . $matchup['numbers']['away']['score'] . ' ' . $matchup['kickoff'] . ' ' . $matchup['liveblog'];
		}
		return $found;
	}

	/**
	 * Get how many matches the table counts.
	 *
	 * @return int
	 */
	private function count_counted() {
		return count( array_filter( gaffr_get_matches( $this->competition ), 'gaffr_is_match_counted' ) );
	}

	/**
	 * Save a post, or give it another status.
	 *
	 * @param string $which  "first" or "second".
	 * @param string $status Status of the post, or an empty string.
	 */
	private function save( $which, $status = '' ) {
		if ( isset( $this->posts[ $which ] ) ) {
			wp_update_post( array( 'ID' => $this->posts[ $which ] ) + ( $status ? array( 'post_status' => $status ) : array() ) );
		}
	}

	/**
	 * The second live blog gets what the table of rules says, and after that nothing adds a
	 * match: no order of saving, and no way of taking a post away and bringing it back.
	 *
	 * @dataProvider data_rules
	 *
	 * @param string $status   Status, as in RULES.
	 * @param string $history  Whether the match has a live blog.
	 * @param string $distance How far away the second kickoff is.
	 * @param string $expected What the second live blog gets.
	 */
	public function test_rules( $status, $history, $distance, $expected ) {
		$id      = $this->set_up_match( $status, $history, $distance );
		$before  = $this->read()[ $id ];
		$counted = $this->count_counted();
		$link    = array(
			'competition' => $this->competition,
			'home'        => 'alder',
			'away'        => 'birch',
			'kickoff'     => time(),
		);
		$this->assertSame( $expected, gaffr_look_up_match( $link, '999999/' . self::SECOND )['state'] );

		$this->posts['second'] = $this->create_post( self::SECOND, time() );
		gaffr_update_state( $this->posts['second'], self::SECOND, array( 'status' => 'live' ) );
		$goal = array(
			'kind'   => 'goal',
			'team'   => 'away',
			'minute' => '5',
		);
		gaffr_save_entry( $this->posts['second'], self::SECOND, $goal );

		$is_off  = str_starts_with( $status, 'abandoned' );
		$settled = $this->read();
		$this->assertCount( 'add' === $expected ? 2 : 1, $settled );
		if ( 'found' === $expected ) {
			$this->assertStringStartsWith( $is_off ? 'abandoned 0-1' : 'live 0-1', $settled[ $id ] );
			$this->assertStringEndsWith( ' ' . $this->posts['second'] . '/' . self::SECOND, $settled[ $id ] );
			$this->assertSame( $is_off ? $counted : 1, $this->count_counted() );
		} else {
			$this->assertSame( $before, $settled[ $id ] );
			$this->assertSame( $counted + ( 'add' === $expected ? 1 : 0 ), $this->count_counted() );
		}

		foreach ( array( 'first second', 'second first', 'first second first', 'second second first first' ) as $order ) {
			foreach ( explode( ' ', $order ) as $which ) {
				$this->save( $which );
			}
			$this->assertSame( $settled, $this->read(), $order );
		}

		// An abandoned match that does not count never starts to.
		$most = count( $settled ) - ( 'abandoned' === $status ? 1 : 0 );
		foreach ( array( 'draft', 'trash' ) as $away ) {
			foreach ( array( array( 'first', 'second' ), array( 'second', 'first' ), array( 'first', 'first' ), array( 'second', 'second' ) ) as list( $which, $other ) ) {
				foreach ( array( array( $which, $away ), array( $other, '' ), array( $which, 'publish' ), array( $other, '' ), array( $which, '' ) ) as list( $name, $change ) ) {
					$this->save( $name, $change );
					$this->assert_sound( $settled, $most, "$which, $away, $other: $name $change" );
				}
			}
		}
		foreach ( array( 'second', 'first' ) as $which ) {
			if ( isset( $this->posts[ $which ] ) ) {
				wp_delete_post( $this->posts[ $which ], true );
				unset( $this->posts[ $which ] );
			}
			$this->save( 'first' );
			$this->assert_sound( $settled, $most, "$which deleted" );
		}
	}

	/**
	 * Check that no match was added or lost, that none counts that must not, and that no live
	 * blog feeds two.
	 *
	 * @param string[] $settled Matches as they were.
	 * @param int      $most    How many can count.
	 * @param string   $step    What was done last.
	 */
	private function assert_sound( $settled, $most, $step ) {
		$this->assertSame( array_keys( $settled ), array_keys( array_intersect_key( $settled, $this->read() ) ), $step );
		$this->assertCount( count( $settled ), $this->read(), $step );
		$this->assertLessThanOrEqual( $most, $this->count_counted(), $step );
		$feeds = array_filter( array_column( gaffr_get_matches( $this->competition ), 'liveblog' ) );
		$this->assertSame( array_unique( $feeds ), $feeds, $step );
	}

	/**
	 * The first post of a postponed match keeps out of it for good, also when its live blog was
	 * on and has no entry. Its scoreboard still says Postponed.
	 */
	public function test_first_live_blog_of_a_postponed_match() {
		foreach ( array( 'live', 'ended' ) as $state ) {
			$id    = $this->set_up_match( 'postponed', 'has one', 'far' );
			$first = $this->posts['first'];
			// Since the day on which it was to be played.
			$began = time() - self::DISTANCES['far'];
			update_post_meta(
				$first,
				'_gaffr_liveblog_' . self::FIRST,
				array(
					'status'   => $state,
					'started'  => $began,
					'ended'    => 'ended' === $state ? $began : 0,
					'modified' => $began,
				)
			);
			$this->posts['second'] = $this->create_post( self::SECOND, time() + HOUR_IN_SECONDS );
			$settled               = $this->read();
			$this->assertStringStartsWith( 'scheduled 0-0', $settled[ $id ] );
			$this->save( 'first' );
			gaffr_save_entry( $first, self::FIRST, array( 'content' => 'See the new page.' ) );
			$this->assertSame( $settled, $this->read() );
			$match = gaffr_get_match( $first, self::FIRST );
			$this->assertSame( array( 'Postponed', 'scheduled' ), array( $match['score']['status'], $match['state'] ) );
			$this->assertSame( '', gaffr_get_match( $this->posts['second'], self::SECOND )['called_off'] );
		}
	}

	/**
	 * The second post was a mistake. The first one has the match again, on the date that it has
	 * by now, until the second one has played it.
	 */
	public function test_first_live_blog_comes_back() {
		$id                    = $this->set_up_match( 'postponed', 'has one', 'far' );
		$kickoff               = time() + HOUR_IN_SECONDS;
		$this->posts['second'] = $this->create_post( self::SECOND, $kickoff );
		$this->save( 'second', 'draft' );
		$this->save( 'first' );
		$this->assertStringEndsWith( " $kickoff ", $this->read()[ $id ], 'The second one is only a draft.' );
		$this->save( 'second', 'trash' );
		$this->save( 'first' );
		$this->assertStringEndsWith( " $kickoff " . $this->posts['first'] . '/' . self::FIRST, $this->read()[ $id ] );
	}

	/**
	 * Every order in which an editor gives a postponed match its new kickoff, and an author makes
	 * the new post, with the kickoff or without.
	 *
	 * @return array[]
	 */
	public function data_new_dates() {
		$data = array();
		foreach ( array( 'postpone kickoff second', 'postpone second kickoff', 'second postpone kickoff' ) as $order ) {
			foreach ( array( 'with a kickoff', 'without a kickoff' ) as $kickoff ) {
				if ( 'second postpone kickoff with a kickoff' === "$order $kickoff" ) {
					// Nobody has said yet that the match is postponed, so this is another one.
					continue;
				}
				foreach ( array( 'untouched', 'live', 'begun' ) as $first ) {
					$data[ "$order, $kickoff, $first" ] = array( $order, 'with a kickoff' === $kickoff, $first );
				}
			}
		}
		return $data;
	}

	/**
	 * The new post has the match on its new date, whatever comes first and whoever saves between.
	 *
	 * @dataProvider data_new_dates
	 *
	 * @param string $order    Steps.
	 * @param bool   $is_typed Whether the new post has the kickoff.
	 * @param string $state    Of the first live blog.
	 */
	public function test_new_date_of_a_postponed_match( $order, $is_typed, $state ) {
		$id  = $this->set_up_match( 'full-time', 'never had', 'far' );
		$new = time() + 3 * DAY_IN_SECONDS;
		$old = time() - self::DISTANCES['far'];
		gaffr_write_match(
			$id,
			array(
				'status'     => 'scheduled',
				'started'    => 0,
				'home_score' => 0,
			)
		);
		$this->posts['first'] = $this->create_post( self::FIRST, $old );
		if ( 'untouched' !== $state ) {
			update_post_meta(
				$this->posts['first'],
				'_gaffr_liveblog_' . self::FIRST,
				array(
					'status'   => 'live',
					'started'  => $old,
					'modified' => $old,
				)
			);
		}
		if ( 'begun' === $state ) {
			$entry = array(
				'kind'   => 'kick-off',
				'minute' => '1',
				'date'   => $old,
			);
			gaffr_save_entry( $this->posts['first'], self::FIRST, $entry );
		}
		foreach ( explode( ' ', $order ) as $step ) {
			if ( 'postpone' === $step ) {
				gaffr_update_match( $this->competition, $id, array( 'status' => 'postponed' ) );
			} elseif ( 'kickoff' === $step ) {
				gaffr_update_match( $this->competition, $id, array( 'kickoff' => $new ) );
			} else {
				$this->posts['second'] = $this->create_post( self::SECOND, $is_typed ? $new : 0 );
			}
			if ( 'second' !== explode( ' ', $order )[0] ) {
				$this->save( 'first' );
				$this->assertCount( 1, $this->read(), $step );
			}
		}
		$this->save( 'second' );
		if ( ! str_starts_with( $order, 'second' ) ) {
			$this->assertSame( array( $id => "scheduled 0-0 $new " . $this->posts['second'] . '/' . self::SECOND ), $this->read() );
			$this->assertSame( 'begun' === $state ? '' : 'Postponed', gaffr_get_match( $this->posts['first'], self::FIRST )['called_off'] );
		}
		$goal = array(
			'kind'   => 'goal',
			'team'   => 'away',
			'minute' => '5',
		);
		gaffr_save_entry( $this->posts['second'], self::SECOND, $goal );
		$settled = $this->read();
		$this->assertStringStartsWith( "live 0-1 $new", $settled[ $id ] );
		foreach ( array( 'first', 'second', 'first' ) as $which ) {
			$this->save( $which );
			$this->assertSame( $settled, $this->read() );
		}
	}

	/**
	 * The first post goes on with the match on the new date, in one of the ways that say so. A
	 * second one is then too late.
	 */
	public function test_first_live_blog_goes_on() {
		foreach ( array( 'kickoff', 'live', 'entry' ) as $way ) {
			$id    = $this->set_up_match( 'scheduled again', 'has one', 'the same time' );
			$first = $this->posts['first'];
			gaffr_write_match( $id, array( 'called' => time() - 60 ) );
			$kickoff = time() + HOUR_IN_SECONDS;
			if ( 'kickoff' === $way ) {
				wp_update_post(
					array(
						'ID'           => $first,
						'post_content' => wp_slash( preg_replace( '/"kickoff":\d+/', '"kickoff":' . $kickoff, get_post( $first )->post_content ) ),
					)
				);
			} elseif ( 'live' === $way ) {
				gaffr_update_state( $first, self::FIRST, array( 'status' => 'live' ) );
			} else {
				gaffr_save_entry( $first, self::FIRST, array( 'content' => 'The teams are out.' ) );
			}
			$this->posts['second'] = $this->create_post( self::SECOND, $kickoff );
			$this->assertStringEndsWith( " $first/" . self::FIRST, $this->read()[ $id ], $way );
			$this->assertCount( 1, $this->read(), $way );
		}
	}

	/**
	 * Two live blogs that take a match at the same moment: the one that comes second to the lock
	 * finds it taken, and the news of one that has lost the match change nothing.
	 */
	public function test_two_at_once() {
		$id    = $this->set_up_match( 'scheduled', 'never had', 'the same time' );
		$other = $this->create_post( self::FIRST, 0 );
		gaffr_write_match(
			$id,
			array(
				'liveblog' => '',
				'former'   => array(),
			)
		);
		$is_late = false;
		add_filter(
			'query',
			static function ( $query ) use ( $id, $other, &$is_late ) {
				if ( ! $is_late && str_contains( $query, 'gaffr_adding_' ) ) {
					$is_late = true;
					gaffr_write_match( $id, array( 'liveblog' => $other . '/' . self::FIRST ) );
				}
				return $query;
			}
		);
		$this->create_post( self::SECOND, 0 );
		$this->assertTrue( $is_late );
		$this->assertStringEndsWith( " $other/" . self::FIRST, $this->read()[ $id ] );
		$this->assertCount( 1, $this->read() );

		$before = $this->read();
		$news   = array(
			'status'  => 'live',
			'started' => time(),
			'began'   => time(),
			'minute'  => array( '', 0 ),
			'numbers' => array(
				'home' => array( 'score' => 9 ),
				'away' => array( 'score' => 0 ),
			),
		);
		gaffr_feed_match( $this->competition, $id, '999999/' . self::SECOND, $news, false );
		$this->assertSame( $before, $this->read() );
	}

	/**
	 * A third live blog, and the first two still add nothing.
	 */
	public function test_three_live_blogs() {
		$id = $this->set_up_match( 'postponed', 'has one', 'far' );

		$this->posts['second'] = $this->create_post( self::SECOND, time() + 8 * DAY_IN_SECONDS );
		gaffr_update_match( $this->competition, $id, array( 'status' => 'postponed' ) );
		$this->posts['third'] = $this->create_post( 'eeee1111bbbb2222cccc', time() + 30 * DAY_IN_SECONDS );
		$settled              = $this->read();
		$this->assertStringEndsWith( '/eeee1111bbbb2222cccc', $settled[ $id ] );
		foreach ( array( 'first', 'second', 'third', 'second', 'first' ) as $which ) {
			$this->save( $which );
			$this->assertSame( $settled, $this->read() );
		}
	}

	/**
	 * A match whose score was typed, abandoned, and played again in the evening: the new post has
	 * no kickoff until somebody types it, or until it begins.
	 */
	public function test_replay_of_a_typed_match() {
		$id                    = $this->set_up_match( 'abandoned', 'never had', 'the same time' );
		$this->posts['second'] = $this->create_post( self::SECOND, 0 );
		$before                = $this->read();
		$this->assertCount( 1, $before );
		gaffr_save_entry( $this->posts['second'], self::SECOND, array( 'kind' => 'goal', 'team' => 'away', 'minute' => '5' ) ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing.AssociativeArrayFound
		$this->assertCount( 2, $this->read() );
		$this->assertSame( $before[ $id ], $this->read()[ $id ] );
		$this->assertSame( 1, $this->count_counted() );
	}
}
