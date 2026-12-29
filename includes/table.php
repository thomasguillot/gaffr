<?php
/**
 * Works out the table of a competition from its starting table and its results.
 *
 * Nothing of it is saved, so a goal that is taken back, or a result that is corrected a
 * week later, needs no more than the match itself.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Seconds that a match of a round can be away from the others. One that is farther away was
 * moved, and is played with another round or alone.
 */
define( 'GAFFR_ROUND_SPAN', 4 * DAY_IN_SECONDS );

/**
 * Seconds that a round stays the current one after its last match.
 */
define( 'GAFFR_ROUND_STAYS', 2 * DAY_IN_SECONDS );

/**
 * Get the statuses that a match can have.
 *
 * @return string[] Labels keyed by status.
 */
function gaffr_get_match_statuses() {
	return array(
		'scheduled' => __( 'Not started', 'gaffr' ),
		'live'      => __( 'Live', 'gaffr' ),
		'half-time' => __( 'Halftime', 'gaffr' ),
		'full-time' => __( 'Full time', 'gaffr' ),
		'postponed' => __( 'Postponed', 'gaffr' ),
		'abandoned' => __( 'Abandoned', 'gaffr' ),
	);
}

/**
 * Get how a sport counts its table.
 *
 * @param string $sport Slug of a sport.
 * @return array|null See gaffr_clean_table_rules(). Null for a sport without tables, and for
 *                    one whose plugin is turned off.
 */
function gaffr_get_table_rules( $sport ) {
	if ( 'soccer' === $sport ) {
		return gaffr_clean_table_rules(
			array(
				'win'  => 3,
				'draw' => 1,
				'loss' => 0,
			)
		);
	}
	return gaffr_get_sports()[ $sport ]['table'] ?? null;
}

/**
 * Fill in and check how a sport counts its table.
 *
 * @param mixed $rules See the gaffr_sports filter.
 * @return array|null {
 *     Null when there are none.
 *
 *     @type int           $win          Points for a win.
 *     @type int           $draw         Points for a draw.
 *     @type int           $loss         Points for a loss.
 *     @type callable|null $bonus        Works out bonus points.
 *     @type string        $bonus_column Column that adds them up, or an empty string.
 *     @type string[]      $options      Labels of the rules that can be turned off, keyed by slug.
 *     @type array[]       $numbers      What is counted besides the score: "label" and "kinds",
 *                                       keyed by slug.
 *     @type string[]      $order        Columns that decide the order.
 *     @type string[]      $words        "score", "order" and "round".
 *     @type int           $lasts        Seconds after which a match is taken for over.
 * }
 */
function gaffr_clean_table_rules( $rules ) {
	if ( ! is_array( $rules ) ) {
		return null;
	}
	$text  = static fn( $values, $key, $fallback ) => is_array( $values ) && isset( $values[ $key ] ) && is_scalar( $values[ $key ] ) && '' !== (string) $values[ $key ] ? (string) $values[ $key ] : $fallback;
	$words = $rules['words'] ?? array();
	/* translators: %s: number of a round in a league. */
	$round = $text( $words, 'round', __( 'Matchday %s', 'gaffr' ) );
	$clean = array(
		'bonus'        => isset( $rules['bonus'] ) && is_callable( $rules['bonus'] ) ? $rules['bonus'] : null,
		'bonus_column' => sanitize_key( $text( $rules, 'bonus_column', '' ) ),
		'options'      => array(),
		'numbers'      => array(),
		'order'        => array_values( array_filter( array_map( 'sanitize_key', array_filter( (array) ( $rules['order'] ?? array() ), 'is_string' ) ) ) ),
		'words'        => array(
			'score' => $text( $words, 'score', __( 'Goals', 'gaffr' ) ),
			'order' => $text( $words, 'order', __( 'Goal difference, then goals scored', 'gaffr' ) ),
			'round' => str_contains( $round, '%s' ) ? $round : $round . ' %s',
		),
		'lasts'        => max( MINUTE_IN_SECONDS, (int) $text( $rules, 'lasts', (string) ( 3 * HOUR_IN_SECONDS ) ) ),
	);
	foreach ( array(
		'win'  => '3',
		'draw' => '1',
		'loss' => '0',
	) as $result => $points ) {
		$clean[ $result ] = max( 0, min( 99, (int) $text( $rules, $result, $points ) ) );
	}
	foreach ( (array) ( $rules['options'] ?? array() ) as $slug => $label ) {
		$slug = sanitize_key( $slug );
		if ( '' !== $slug && is_string( $label ) && '' !== $label ) {
			$clean['options'][ $slug ] = $label;
		}
	}
	// These columns have numbers already, and would count twice.
	$taken = array( '', 'score', 'played', 'won', 'drawn', 'lost', 'for', 'against', 'goals', 'difference', 'points', $clean['bonus_column'] );
	foreach ( (array) ( $rules['numbers'] ?? array() ) as $slug => $number ) {
		$slug = sanitize_key( $slug );
		if ( ! in_array( $slug, $taken, true ) && '' !== $text( $number, 'label', '' ) ) {
			$clean['numbers'][ $slug ] = array(
				'label' => $text( $number, 'label', '' ),
				'kinds' => array_values( array_map( 'sanitize_key', array_filter( (array) ( $number['kinds'] ?? array() ), 'is_string' ) ) ),
			);
		}
	}
	if ( ! $clean['order'] ) {
		$clean['order'] = array( 'points', 'difference', 'for' );
	}
	return $clean;
}

/**
 * Check whether a match is being played.
 *
 * One that nobody has closed is not, once it must be over.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @param array $rules   See gaffr_get_table_rules().
 * @param int   $now     Unix timestamp.
 * @return bool
 */
function gaffr_is_match_on( $matchup, $rules, $now ) {
	return in_array( $matchup['status'], array( 'live', 'half-time' ), true ) && $now < gaffr_get_match_end( $matchup, $rules );
}

/**
 * Get when a match must be over.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @param array $rules   See gaffr_get_table_rules().
 * @return int Unix timestamp.
 */
function gaffr_get_match_end( $matchup, $rules ) {
	return max( $matchup['kickoff'], $matchup['started'] ) + $rules['lasts'];
}

/**
 * Check whether the score of a match counts in the table.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @return bool
 */
function gaffr_is_match_counted( $matchup ) {
	return in_array( $matchup['status'], array( 'live', 'half-time', 'full-time' ), true ) || ( 'abandoned' === $matchup['status'] && $matchup['counts'] );
}

/**
 * Check whether a match is added to the starting table, and not in it already.
 *
 * The date decides, and not whether the match has a score: a result that somebody types late
 * is in the table of the league all the same.
 *
 * @param array $competition See gaffr_clean_competition().
 * @param array $matchup     Match. See gaffr_prepare_match().
 * @return bool
 */
function gaffr_is_match_added( $competition, $matchup ) {
	$early = $competition['tableUntil'] - $matchup['kickoff'];
	return $early < 0 || ( $early <= GAFFR_ROUND_SPAN && $matchup['round'] === $competition['tableBefore'] );
}

/**
 * Put matches together that are played together.
 *
 * That is mostly a round. A match that was moved keeps the name of its round, and belongs to
 * the round that is on or just over when it is played, or stands alone.
 *
 * @param array[] $matches Matches. See gaffr_prepare_match().
 * @return array[] {
 *     In the order of play.
 *
 *     @type int     $round   Number of the round that gives the name.
 *     @type int     $start   First kickoff.
 *     @type int     $end     Last kickoff.
 *     @type array[] $matches Matches, by kickoff.
 *     @type bool    $alone   Whether it has only matches that were moved.
 * }
 */
function gaffr_group_matches( $matches ) {
	usort( $matches, static fn( $a, $b ) => array( $a['kickoff'], $a['id'] ) <=> array( $b['kickoff'], $b['id'] ) );
	$rounds = array();
	foreach ( $matches as $matchup ) {
		$rounds[ $matchup['round'] ][] = $matchup;
	}
	ksort( $rounds );
	$groups = array();
	$moved  = array();
	$last   = 0;
	foreach ( $rounds as $round => $all ) {
		$middle = $all[ intdiv( count( $all ) - 1, 2 ) ]['kickoff'];
		if ( $middle < $last ) {
			// Of two halves far apart, the one before an earlier round was played early.
			$middle = $all[ intdiv( count( $all ), 2 ) ]['kickoff'];
		}
		$last = $middle;
		$near = array();
		foreach ( $all as $matchup ) {
			if ( abs( $matchup['kickoff'] - $middle ) <= GAFFR_ROUND_SPAN ) {
				$near[] = $matchup;
			} else {
				$moved[] = $matchup;
			}
		}
		$groups[] = array(
			'round'   => $round,
			'start'   => $near[0]['kickoff'],
			'end'     => end( $near )['kickoff'],
			'matches' => $near,
			'alone'   => false,
		);
	}
	// What is left of an earlier round, played after a later one has begun, was moved too. A
	// competition that starts in mid-season has no other matches of that round. More than half
	// as many matches as the later round are a round that was moved as a whole.
	foreach ( $groups as $index => $group ) {
		foreach ( $groups as $other ) {
			$size = count( $group['matches'] );
			if ( $other['round'] > $group['round'] && $other['start'] < $group['start'] && count( $other['matches'] ) > ( 1 === $size ? 1 : 2 * $size ) ) {
				$moved = array_merge( $moved, $group['matches'] );
				unset( $groups[ $index ] );
				break;
			}
		}
	}
	$groups = array_values( $groups );
	// Not the ends as they grow, or one moved match could draw the next one in.
	$ends = array_column( $groups, 'end' );
	foreach ( $moved as $matchup ) {
		$found = null;
		foreach ( $groups as $index => $group ) {
			if ( $matchup['kickoff'] >= $group['start'] - DAY_IN_SECONDS && $matchup['kickoff'] <= $ends[ $index ] + GAFFR_ROUND_STAYS ) {
				// A later round goes first: the day before it is closer than two days after.
				$found = null === $found || $group['start'] > $groups[ $found ]['start'] ? $index : $found;
			}
		}
		if ( null === $found ) {
			$ends[]   = $matchup['kickoff'];
			$groups[] = array(
				'round'   => $matchup['round'],
				'start'   => $matchup['kickoff'],
				'end'     => $matchup['kickoff'],
				'matches' => array( $matchup ),
				'alone'   => true,
			);
			continue;
		}
		$groups[ $found ]['matches'][] = $matchup;
		$groups[ $found ]['start']     = min( $groups[ $found ]['start'], $matchup['kickoff'] );
		$groups[ $found ]['end']       = max( $groups[ $found ]['end'], $matchup['kickoff'] );
	}
	foreach ( $groups as $index => $group ) {
		usort( $groups[ $index ]['matches'], static fn( $a, $b ) => array( $a['kickoff'], $a['id'] ) <=> array( $b['kickoff'], $b['id'] ) );
	}
	usort( $groups, static fn( $a, $b ) => array( $a['start'], $a['round'] ) <=> array( $b['start'], $b['round'] ) );
	return $groups;
}

/**
 * Get the round that is on, the one that is just over, or else the next one.
 *
 * @param array[] $groups See gaffr_group_matches().
 * @param array   $rules  See gaffr_get_table_rules().
 * @param int     $now    Unix timestamp.
 * @return int|null Index of the group, or null without any.
 */
function gaffr_get_current_group( $groups, $rules, $now ) {
	$last = null;
	$next = null;
	$on   = null;
	foreach ( $groups as $index => $group ) {
		foreach ( $group['matches'] as $matchup ) {
			if ( gaffr_is_match_on( $matchup, $rules, $now ) ) {
				$on = $index;
			}
		}
		if ( $group['start'] <= $now ) {
			$last = $index;
		} elseif ( null === $next ) {
			$next = $index;
		}
	}
	if ( null !== $on ) {
		return $on;
	}
	if ( null === $last || null === $next ) {
		return $last ?? $next;
	}
	return $now < $groups[ $last ]['end'] + $rules['lasts'] + GAFFR_ROUND_STAYS ? $last : $next;
}

/**
 * Get when open pages have to ask for scores.
 *
 * From ten minutes before a kickoff until every match that began in the meantime is over. And
 * for a quarter of an hour after a match was called off, because that can be a slip.
 *
 * @param array[] $matches Matches. See gaffr_prepare_match().
 * @param array   $rules   See gaffr_get_table_rules().
 * @param int     $now     Unix timestamp.
 * @return int[] Start and end of the time that it is now in, or else of the next one. Zeros
 *               when there is none.
 */
function gaffr_get_asking_time( $matches, $rules, $now ) {
	$spans = array();
	foreach ( $matches as $matchup ) {
		$is_open = in_array( $matchup['status'], array( 'scheduled', 'live', 'half-time' ), true );
		$end     = gaffr_get_match_end( $matchup, $rules );
		if ( $is_open && $end > $now ) {
			$start   = 'scheduled' === $matchup['status'] ? $matchup['kickoff'] - 10 * MINUTE_IN_SECONDS : 0;
			$spans[] = array( $start, $end );
		} elseif ( in_array( $matchup['status'], array( 'postponed', 'abandoned' ), true ) && ! empty( $matchup['called'] ) && $matchup['called'] + 15 * MINUTE_IN_SECONDS > $now ) {
			$spans[] = array( $matchup['called'], $matchup['called'] + 15 * MINUTE_IN_SECONDS );
		}
	}
	sort( $spans );
	$first = array_shift( $spans );
	if ( ! $first ) {
		return array( 0, 0 );
	}
	foreach ( $spans as $span ) {
		if ( $span[0] <= $first[1] ) {
			$first[1] = max( $first[1], $span[1] );
		}
	}
	return $first;
}

/**
 * Get the numbers of a team before any match is added.
 *
 * What is left empty follows from the rest.
 *
 * @param array $team  Team. See gaffr_clean_competition().
 * @param array $rules See gaffr_get_table_rules().
 * @param array $given Points for a win, a draw and a loss.
 * @return int[] Numbers, keyed by column.
 */
function gaffr_get_starting_row( $team, $rules, $given ) {
	$start = $team['start'];
	$row   = array_map( 'intval', $start ) + array_fill_keys( array( 'won', 'drawn', 'lost', 'for', 'against' ), 0 );
	if ( '' !== $rules['bonus_column'] ) {
		$row += array( $rules['bonus_column'] => 0 );
	}
	$row += array_fill_keys( array_keys( $rules['numbers'] ), 0 );
	$row += array(
		'played'     => $row['won'] + $row['drawn'] + $row['lost'],
		'difference' => $row['for'] - $row['against'],
		'points'     => $row['won'] * $given['win'] + $row['drawn'] * $given['draw'] + $row['lost'] * $given['loss'] + ( $row[ $rules['bonus_column'] ] ?? 0 ),
	);

	$row['points'] -= $team['deducted'];
	return $row;
}

/**
 * Work out the bonus points of a team in a match.
 *
 * @param array  $rules       See gaffr_get_table_rules().
 * @param array  $competition See gaffr_clean_competition().
 * @param array  $matchup     Match. See gaffr_prepare_match().
 * @param string $side        "home" or "away".
 * @return int
 */
function gaffr_get_bonus_points( $rules, $competition, $matchup, $side ) {
	if ( ! $rules['bonus'] ) {
		return 0;
	}
	// A match has a number only once somebody has typed it, or its live blog has begun.
	$none = array_fill_keys( array( 'score', ...array_keys( $rules['numbers'] ) ), 0 );
	try {
		$points = call_user_func(
			$rules['bonus'],
			$matchup['numbers'][ $side ] + $none,
			$matchup['numbers'][ 'home' === $side ? 'away' : 'home' ] + $none,
			array(
				'side'    => $side,
				'status'  => $matchup['status'],
				'options' => $competition['options'],
			)
		);
	} catch ( Throwable $error ) {
		wp_trigger_error( 'gaffr_sports', esc_html( 'bonus: ' . $error->getMessage() . ' in ' . $error->getFile() . ' on line ' . $error->getLine() ) );
		return 0;
	}
	return is_numeric( $points ) ? max( -99, min( 99, (int) $points ) ) : 0;
}

/**
 * Work out a table.
 *
 * @param array    $competition See gaffr_clean_competition().
 * @param array[]  $matches     Matches. See gaffr_prepare_match().
 * @param array    $rules       See gaffr_get_table_rules().
 * @param int|null $before      Only matches with an earlier kickoff. Null for all.
 * @return array[] Numbers of the teams, keyed by team ID, the first team first.
 */
function gaffr_count_table( $competition, $matches, $rules, $before = null ) {
	$rows = array();
	foreach ( $competition['teams'] as $team ) {
		$rows[ $team['id'] ] = gaffr_get_starting_row( $team, $rules, $competition['rules'] );
	}
	foreach ( $matches as $matchup ) {
		$is_later = null !== $before && $matchup['kickoff'] >= $before;
		if ( $is_later || ! gaffr_is_match_added( $competition, $matchup ) || ! gaffr_is_match_counted( $matchup ) || ! isset( $rows[ $matchup['home'] ], $rows[ $matchup['away'] ] ) || $matchup['home'] === $matchup['away'] ) {
			continue;
		}
		foreach ( array( 'home', 'away' ) as $side ) {
			$row    = &$rows[ $matchup[ $side ] ];
			$own    = $matchup['numbers'][ $side ];
			$other  = $matchup['numbers'][ 'home' === $side ? 'away' : 'home' ];
			$result = $own['score'] <=> $other['score'];
			$bonus  = gaffr_get_bonus_points( $rules, $competition, $matchup, $side );

			++$row['played'];
			++$row[ array( 'lost', 'drawn', 'won' )[ $result + 1 ] ];
			$row['for']        += $own['score'];
			$row['against']    += $other['score'];
			$row['difference'] += $own['score'] - $other['score'];
			$row['points']     += $competition['rules'][ array( 'loss', 'draw', 'win' )[ $result + 1 ] ] + $bonus;
			if ( '' !== $rules['bonus_column'] ) {
				$row[ $rules['bonus_column'] ] += $bonus;
			}
			foreach ( array_keys( $rules['numbers'] ) as $number ) {
				$row[ $number ] += $own[ $number ] ?? 0;
			}
			unset( $row );
		}
	}
	return gaffr_order_table( $rows, gaffr_get_table_order( $competition, $rules ) );
}

/**
 * Get the columns that decide the order of a table.
 *
 * @param array $competition See gaffr_clean_competition().
 * @param array $rules       See gaffr_get_table_rules().
 * @return string[]
 */
function gaffr_get_table_order( $competition, $rules ) {
	return 'hand' === $competition['ties'] ? array_slice( $rules['order'], 0, 1 ) : $rules['order'];
}

/**
 * Put a table in order. Teams that are level on everything keep the order they have.
 *
 * @param array[]  $rows  Numbers of the teams.
 * @param string[] $order Columns that decide.
 * @return array[]
 */
function gaffr_order_table( $rows, $order ) {
	$get = static fn( $row ) => array_map( static fn( $key ) => $row[ $key ] ?? 0, $order );
	uasort( $rows, static fn( $a, $b ) => $get( $b ) <=> $get( $a ) );
	return $rows;
}

/**
 * Work out all that a table shows now.
 *
 * @param array   $competition See gaffr_clean_competition().
 * @param array[] $matches     Matches. See gaffr_prepare_match().
 * @param array   $rules       See gaffr_get_table_rules().
 * @param int     $now         Unix timestamp.
 * @return array {
 *     @type array[]  $rows  Keyed by team ID, in order: "numbers", "moved" by how many places,
 *                           up when more than 0, "playing" and "level", with the one before.
 *     @type string   $state "before", "live", "after" or an empty string without matches.
 *     @type int|null $round Number of the round that this is about.
 *     @type int      $open  Matches of it that are still to play.
 * }
 */
function gaffr_get_live_table( $competition, $matches, $rules, $now ) {
	$groups  = gaffr_group_matches( $matches );
	$current = gaffr_get_current_group( $groups, $rules, $now );
	$group   = null;
	foreach ( $groups as $index => $candidate ) {
		// A moved match that is played alone falls in the last round, and its arrows go on.
		if ( $index <= $current && ( ! $group || ! $candidate['alone'] ) && array_filter( $candidate['matches'], 'gaffr_is_match_counted' ) ) {
			$group = $candidate;
		}
	}
	$playing = array();
	foreach ( $matches as $matchup ) {
		if ( gaffr_is_match_on( $matchup, $rules, $now ) ) {
			$playing[ $matchup['home'] ] = true;
			$playing[ $matchup['away'] ] = true;
		}
	}
	$state = '';
	if ( $group ) {
		$state = $playing ? 'live' : 'after';
	} elseif ( null !== $current ) {
		$state = 'before';
	}
	$is_to_play = static fn( $matchup ) => in_array( $matchup['status'], array( 'scheduled', 'postponed' ), true );

	$order  = gaffr_get_table_order( $competition, $rules );
	$table  = gaffr_count_table( $competition, $matches, $rules );
	$places = $group ? array_flip( array_keys( gaffr_count_table( $competition, $matches, $rules, $group['start'] ) ) ) : array();
	$rows   = array();
	$last   = null;
	foreach ( $table as $id => $numbers ) {
		$place       = count( $rows );
		$deciding    = array_map( static fn( $key ) => $numbers[ $key ] ?? 0, $order );
		$rows[ $id ] = array(
			'numbers' => $numbers,
			'moved'   => isset( $places[ $id ] ) ? $places[ $id ] - $place : 0,
			'playing' => isset( $playing[ $id ] ),
			'level'   => $deciding === $last && $numbers['played'] > 0,
		);
		$last        = $deciding;
	}
	return array(
		'rows'  => $rows,
		'state' => $state,
		'round' => $group['round'] ?? ( null === $current ? null : $groups[ $current ]['round'] ),
		'open'  => $group ? count( array_filter( $group['matches'], $is_to_play ) ) : 0,
	);
}
