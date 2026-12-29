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
		return self::factory()->post->create(
			array(
				'post_content' => wp_slash(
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

		$is_planned  = 'scheduled' === $status;
		$is_off      = str_starts_with( $status, 'abandoned' ) || 'postponed' === $status;
		$kickoff     = time() + ( $is_planned ? 1 : -1 ) * self::DISTANCES[ $distance ];
		$id          = gaffr_create_match(
			$this->competition,
			array(
				'home'    => 'alder',
				'away'    => 'birch',
				'kickoff' => $kickoff,
			)
		)['id'];
		$this->posts = array();
		if ( 'never had' !== $history ) {
			$this->posts['first'] = $this->create_post( self::FIRST, $kickoff );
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
