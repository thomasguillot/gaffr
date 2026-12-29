<?php
/**
 * Matches of a competition: one post each, typed by an editor or fed by a live blog.
 *
 * A match is a "gaffr_match" post, and its parent is the competition. One post for each, and
 * one field for each side of the score, so that two people who type at once do not overwrite
 * each other.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * How many matches a competition can have.
 */
define( 'GAFFR_MAX_MATCHES', 1000 );

/**
 * Register the post type of matches. It has no screens, URLs or REST routes of its own.
 */
function gaffr_register_matches() {
	register_post_type(
		'gaffr_match',
		array(
			'labels'           => array(
				'name'          => __( 'Matches', 'gaffr' ),
				'singular_name' => __( 'Match', 'gaffr' ),
			),
			'public'           => false,
			'show_ui'          => false,
			'show_in_rest'     => false,
			'rewrite'          => false,
			'query_var'        => false,
			'can_export'       => true,
			'delete_with_user' => false,
			// Nobody has these capabilities, as for entries.
			'capability_type'  => array( 'gaffr_match', 'gaffr_matches' ),
			'supports'         => array( 'title' ),
		)
	);
}
add_action( 'init', 'gaffr_register_matches' );

/**
 * Keep the matches of a competition for the rest of the request only.
 */
wp_cache_add_non_persistent_groups( 'gaffr_matches' );

/**
 * Turn a match post into plain data.
 *
 * @param WP_Post $post Match post.
 * @return array {
 *     @type int     $id       Post ID.
 *     @type string  $home     ID of the home team.
 *     @type string  $away     ID of the away team.
 *     @type int     $round    Number of the round.
 *     @type int     $kickoff  Unix timestamp.
 *     @type int     $asked    Kickoff that the live blog asked for last, or 0.
 *     @type string  $status   One of the keys of gaffr_get_match_statuses().
 *     @type int     $started  When it first went live, or 0.
 *     @type int     $called   When it was postponed or abandoned last, or 0.
 *     @type int     $moved    When an editor gave it a new kickoff after it was postponed, or 0.
 *                             0 again once it has begun, or another live blog has it.
 *     @type bool    $counts   Whether the score counts although the match was abandoned.
 *     @type string  $note     Note for readers.
 *     @type array[] $numbers  The "score" and what else the sport counts, keyed by side.
 *     @type array   $minute   Minute of the live blog, and until when it is true.
 *     @type string  $liveblog Post ID and live blog ID of the live blog that feeds it, or an
 *                             empty string.
 *     @type array[] $former   The live blogs that fed it before, keyed as in "liveblog", the last
 *                             one at the end: the kickoff that it "asked" for, and "off", the
 *                             status when another one took a match over that was called off.
 *     @type bool    $added    Whether only a live blog has added it.
 *     @type bool    $fed      Whether its status and score are from the live blog.
 * }
 */
function gaffr_prepare_match( $post ) {
	$get     = static fn( $key ) => get_post_meta( $post->ID, '_gaffr_match_' . $key, true );
	$former  = $get( 'former' );
	$status  = (string) $get( 'status' );
	$minute  = $get( 'minute' );
	$numbers = array(
		'home' => array( 'score' => 0 ),
		'away' => array( 'score' => 0 ),
	);
	foreach ( array_keys( (array) get_post_meta( $post->ID ) ) as $key ) {
		if ( preg_match( '/^_gaffr_match_(home|away)_([a-z0-9_-]+)$/', $key, $part ) ) {
			$numbers[ $part[1] ][ $part[2] ] = max( 0, (int) get_post_meta( $post->ID, $key, true ) );
		}
	}
	return array(
		'id'       => (int) $post->ID,
		'home'     => (string) $get( 'home' ),
		'away'     => (string) $get( 'away' ),
		'round'    => (int) $get( 'round' ),
		'kickoff'  => (int) $get( 'kickoff' ),
		'asked'    => (int) $get( 'asked' ),
		'status'   => isset( gaffr_get_match_statuses()[ $status ] ) ? $status : 'scheduled',
		'started'  => (int) $get( 'started' ),
		'called'   => (int) $get( 'called' ),
		'moved'    => (int) $get( 'moved' ),
		'counts'   => '1' === (string) $get( 'counts' ),
		'note'     => (string) $get( 'note' ),
		'numbers'  => $numbers,
		'minute'   => is_array( $minute ) ? $minute : array( '', 0 ),
		'liveblog' => (string) $get( 'liveblog' ),
		'former'   => is_array( $former ) ? $former : array(),
		'added'    => 'liveblog' === $get( 'origin' ),
		'fed'      => '1' === (string) $get( 'fed' ),
	);
}

/**
 * Get the matches of a competition.
 *
 * @param int $competition_id ID of the competition.
 * @return array[] By kickoff. See gaffr_prepare_match().
 */
function gaffr_get_matches( $competition_id ) {
	$matches = wp_cache_get( $competition_id, 'gaffr_matches' );
	if ( is_array( $matches ) ) {
		return $matches;
	}
	if ( ! $competition_id ) {
		return array();
	}
	$query = new WP_Query(
		array(
			'post_type'              => 'gaffr_match',
			'post_parent'            => $competition_id,
			'post_status'            => 'publish',
			'posts_per_page'         => GAFFR_MAX_MATCHES,
			'orderby'                => 'ID',
			'order'                  => 'ASC',
			'no_found_rows'          => true,
			'update_post_term_cache' => false,
		)
	);
	// See gaffr_read_past_cache().
	if ( ! $query->get( 'cache_results' ) ) {
		$ids = wp_list_pluck( $query->posts, 'ID' );
		wp_cache_delete_multiple( $ids, 'post_meta' );
		update_meta_cache( 'post', $ids );
	}
	$matches = array_map( 'gaffr_prepare_match', $query->posts );
	usort( $matches, static fn( $a, $b ) => array( $a['kickoff'], $a['id'] ) <=> array( $b['kickoff'], $b['id'] ) );
	wp_cache_set( $competition_id, $matches, 'gaffr_matches' );
	return $matches;
}

/**
 * Get one match of a competition.
 *
 * @param int  $competition_id ID of the competition.
 * @param int  $match_id       Match ID.
 * @param bool $is_deleted     Whether to get one from the trash.
 * @return array|null See gaffr_prepare_match().
 */
function gaffr_get_competition_match( $competition_id, $match_id, $is_deleted = false ) {
	$post = get_post( $match_id );
	if ( ! $post || 'gaffr_match' !== $post->post_type || (int) $post->post_parent !== (int) $competition_id || ( $is_deleted ? 'trash' : 'publish' ) !== $post->post_status ) {
		return null;
	}
	return gaffr_prepare_match( $post );
}

/**
 * Write fields of a match.
 *
 * @param int   $match_id Match ID.
 * @param array $fields   Values keyed by field, without the prefix of the meta key.
 */
function gaffr_write_match( $match_id, $fields ) {
	foreach ( $fields as $key => $value ) {
		update_post_meta( $match_id, '_gaffr_match_' . $key, wp_slash( $value ) );
	}
	wp_cache_delete( (int) get_post_field( 'post_parent', $match_id ), 'gaffr_matches' );
}

/**
 * Say that a match has changed.
 *
 * @param int        $competition_id ID of the competition.
 * @param int        $match_id       Match ID.
 * @param array|null $previous       The match before. Null for a new one.
 * @return array The match now.
 */
function gaffr_announce_match( $competition_id, $match_id, $previous ) {
	wp_cache_delete( $competition_id, 'gaffr_matches' );
	gaffr_raise_revision( $competition_id );
	$matchup = gaffr_prepare_match( get_post( $match_id ) );

	/**
	 * Fires after a match of a competition is added or changed, by an editor or by its
	 * live blog.
	 *
	 * @param array      $matchup        The match: its "id", the IDs of the "home" and "away"
	 *                                   teams, the "kickoff", the "status", the "numbers" of
	 *                                   both with their "score", and more.
	 * @param int        $competition_id ID of the competition.
	 * @param array|null $previous       The match before. Null for a new one.
	 */
	do_action( 'gaffr_match_saved', $matchup, $competition_id, $previous );

	return $matchup;
}

/**
 * Get the number of the round that a new match belongs to.
 *
 * That is one with matches around its date in which neither team plays, or else a new one.
 * One from before a starting table is taken for a match of the last round in that table. If
 * that is wrong, its row says that it does not change the table. The other mistake would count
 * it twice, and nobody would see it.
 *
 * @param array   $competition See gaffr_get_competition().
 * @param array[] $matches     Matches. See gaffr_prepare_match().
 * @param string  $home        ID of the home team.
 * @param string  $away        ID of the away team.
 * @param int     $kickoff     Unix timestamp.
 * @return int
 */
function gaffr_find_round( $competition, $matches, $home, $away, $kickoff ) {
	if ( ! $matches ) {
		$played = array_map( static fn( $team ) => $team['start']['played'] ?? array_sum( array_intersect_key( $team['start'], array_flip( array( 'won', 'drawn', 'lost' ) ) ) ), $competition['teams'] );
		// One from before the starting table is of the last round in it.
		return max( 1, ( $kickoff > $competition['tableUntil'] ? 1 : 0 ) + ( $played ? max( $played ) : 0 ) );
	}
	$busy = array();
	foreach ( $matches as $matchup ) {
		// The replay belongs to the round of the match that it replaces.
		$is_replaced = 'abandoned' === $matchup['status'] && ! $matchup['counts'] && $matchup['home'] === $home && $matchup['away'] === $away;
		if ( ! $is_replaced && array_intersect( array( $home, $away ), array( $matchup['home'], $matchup['away'] ) ) ) {
			$busy[ $matchup['round'] ] = true;
		}
	}
	$best    = null;
	$nearest = GAFFR_ROUND_SPAN + 1;
	foreach ( gaffr_group_matches( $matches ) as $group ) {
		$distance = max( 0, $group['start'] - $kickoff, $kickoff - $group['end'] );
		if ( ! isset( $busy[ $group['round'] ] ) && $distance < $nearest ) {
			$best    = $group['round'];
			$nearest = $distance;
		}
	}
	$before = $competition['tableBefore'];
	if ( $before > 1 && $kickoff <= $competition['tableUntil'] && in_array( $best, array( null, $before ), true ) && ! isset( $busy[ $before - 1 ] ) ) {
		return $before - 1;
	}
	return $best ?? 1 + max( array_column( $matches, 'round' ) );
}

/**
 * Get a match that leaves no room for another one: a team plays at the same time, or the
 * same two teams play on the same day.
 *
 * @param array   $competition See gaffr_get_competition().
 * @param array[] $matches     Matches. See gaffr_prepare_match().
 * @param string  $home        ID of the home team.
 * @param string  $away        ID of the away team.
 * @param int     $kickoff     Unix timestamp.
 * @return array|null
 */
function gaffr_find_busy_match( $competition, $matches, $home, $away, $kickoff ) {
	$rules = gaffr_get_table_rules( $competition['sport'] ) ?? gaffr_get_table_rules( 'soccer' );
	foreach ( $matches as $matchup ) {
		$shared = count( array_intersect( array( $home, $away ), array( $matchup['home'], $matchup['away'] ) ) );
		if ( $shared && ! in_array( $matchup['status'], array( 'postponed', 'abandoned' ), true ) && abs( $matchup['kickoff'] - $kickoff ) < ( 2 === $shared ? DAY_IN_SECONDS : $rules['lasts'] ) ) {
			return $matchup;
		}
	}
	return null;
}

/**
 * Say that there is no room for a match.
 *
 * @param array $competition See gaffr_get_competition().
 * @param array $busy        The match that is in the way.
 * @return WP_Error
 */
function gaffr_get_busy_error( $competition, $busy ) {
	return new WP_Error(
		'gaffr_team_busy',
		/* translators: %s: two teams, such as "Lakemont Athletic v Port Ellery". */
		sprintf( __( 'There is a match with one of these teams at that time: %s.', 'gaffr' ), gaffr_get_match_title( $competition, $busy ) ),
		array( 'status' => 409 )
	);
}

/**
 * Write the names of the teams of a match.
 *
 * @param array $competition See gaffr_get_competition().
 * @param array $matchup     Match, or its "home" and "away".
 * @return string Such as "Lakemont Athletic v Port Ellery".
 */
function gaffr_get_match_title( $competition, $matchup ) {
	$teams = gaffr_get_teams( $competition );
	/* translators: 1: home team, 2: away team. */
	return sprintf( __( '%1$s v %2$s', 'gaffr' ), $teams[ $matchup['home'] ]['name'] ?? '?', $teams[ $matchup['away'] ]['name'] ?? '?' );
}

/**
 * Run a function while nobody else adds a match to a competition.
 *
 * Two people who add the same match at once would both find that it is not there. The name of
 * an option is unique in the database, so only one of them can write it.
 *
 * @param int      $competition_id ID of the competition.
 * @param callable $callback       Function. Reads the matches from the database.
 * @return mixed What the function returns.
 */
function gaffr_with_matches_locked( $competition_id, $callback ) {
	global $wpdb;
	$name   = 'gaffr_adding_' . $competition_id;
	$is_own = false;
	for ( $try = 0; $try < 60; $try++ ) {
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$is_own = (bool) $wpdb->query( $wpdb->prepare( "INSERT IGNORE INTO {$wpdb->options} ( option_name, option_value, autoload ) VALUES ( %s, %d, 'off' )", $name, time() ) );
		if ( $is_own ) {
			break;
		}
		// One that failed in between must not keep everybody out.
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name = %s AND option_value < %d", $name, time() - 10 ) );
		usleep( 100000 );
	}
	try {
		gaffr_read_past_cache( $competition_id, 'gaffr_get_matches', array( $competition_id ) );
		return $callback();
	} finally {
		if ( $is_own ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->delete( $wpdb->options, array( 'option_name' => $name ) );
		}
	}
}

/**
 * Add a match to a competition.
 *
 * @param int    $competition_id ID of the competition.
 * @param array  $data           "home", "away", "kickoff", and an optional "round".
 * @param string $origin         "liveblog" for one that nobody has added by hand.
 * @return array|WP_Error The match.
 */
function gaffr_create_match( $competition_id, $data, $origin = '' ) {
	return gaffr_with_matches_locked( $competition_id, static fn() => gaffr_insert_match( $competition_id, $data, $origin ) );
}

/**
 * Add a match, when there is room for it.
 *
 * @param int    $competition_id ID of the competition.
 * @param array  $data           See gaffr_create_match().
 * @param string $origin         See gaffr_create_match().
 * @return array|WP_Error The match.
 */
function gaffr_insert_match( $competition_id, $data, $origin ) {
	$competition = gaffr_get_competition( $competition_id );
	$teams       = $competition ? gaffr_get_teams( $competition ) : array();
	$matches     = gaffr_get_matches( $competition_id );
	if ( ! isset( $teams[ $data['home'] ], $teams[ $data['away'] ] ) || $data['home'] === $data['away'] ) {
		return new WP_Error( 'gaffr_unknown_team', __( 'Choose two teams of the competition. Save it first if a team is new.', 'gaffr' ), array( 'status' => 400 ) );
	}
	if ( count( $matches ) >= GAFFR_MAX_MATCHES ) {
		return new WP_Error( 'gaffr_too_many_matches', __( 'This competition has no room for more matches. Start a new one for the next season.', 'gaffr' ), array( 'status' => 400 ) );
	}
	$busy = gaffr_find_busy_match( $competition, $matches, $data['home'], $data['away'], $data['kickoff'] );
	if ( $busy ) {
		return gaffr_get_busy_error( $competition, $busy );
	}
	$round = ! empty( $data['round'] ) ? max( 1, min( 9999, (int) $data['round'] ) ) : gaffr_find_round( $competition, $matches, $data['home'], $data['away'], $data['kickoff'] );
	$saved = wp_insert_post(
		wp_slash(
			array(
				'post_type'   => 'gaffr_match',
				'post_status' => 'publish',
				'post_parent' => $competition_id,
				'post_title'  => gaffr_get_match_title( $competition, $data ),
				'meta_input'  => array(
					'_gaffr_match_home'       => $data['home'],
					'_gaffr_match_away'       => $data['away'],
					'_gaffr_match_round'      => $round,
					'_gaffr_match_kickoff'    => (int) $data['kickoff'],
					'_gaffr_match_status'     => 'scheduled',
					'_gaffr_match_home_score' => 0,
					'_gaffr_match_away_score' => 0,
					'_gaffr_match_origin'     => $origin,
				),
			)
		),
		true
	);
	return is_wp_error( $saved ) ? $saved : gaffr_announce_match( $competition_id, $saved, null );
}

/**
 * Change one number of a match in one statement, so that nothing that somebody else has
 * published at the same moment is lost.
 *
 * @param int      $match_id Match ID.
 * @param string   $side     "home" or "away".
 * @param string   $number   "score", or another number of the sport.
 * @param int      $value    New value, or how many to add.
 * @param int|null $seen     Value that was seen. Null to add.
 * @return bool Whether it was written. Not when somebody else has changed it since.
 */
function gaffr_change_match_number( $match_id, $side, $number, $value, $seen = null ) {
	global $wpdb;
	$key = '_gaffr_match_' . $side . '_' . $number;
	add_post_meta( $match_id, $key, 0, true );
	if ( null === $seen ) {
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$written = false !== $wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->postmeta} SET meta_value = CASE WHEN meta_value + %d < 0 THEN 0 WHEN meta_value + %d > 999 THEN 999 ELSE meta_value + %d END WHERE post_id = %d AND meta_key = %s", $value, $value, $value, $match_id, $key ) );
	} elseif ( $value === $seen ) {
		return true;
	} else {
		// phpcs:ignore WordPress.DB.DirectDatabaseQuery
		$written = 0 < $wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->postmeta} SET meta_value = %d WHERE post_id = %d AND meta_key = %s AND meta_value = %d", max( 0, min( 999, $value ) ), $match_id, $key, $seen ) );
	}
	wp_cache_delete( $match_id, 'post_meta' );
	return $written;
}

/**
 * Change a match by hand.
 *
 * @param int   $competition_id ID of the competition.
 * @param int   $match_id       Match ID.
 * @param array $changes {
 *     All are optional.
 *
 *     @type string $status  New status. An empty one follows the live blog again.
 *     @type int    $kickoff Unix timestamp.
 *     @type int    $round   Number of the round.
 *     @type bool   $counts  Whether the score of an abandoned match counts.
 *     @type string $note    Note for readers.
 *     @type int[]  $home    New numbers, such as the "score".
 *     @type int[]  $away    The same for the other team.
 *     @type array  $add     How many to add to the numbers, keyed by side.
 *     @type array  $seen    "status", "home" and "away" as they were seen.
 * }
 * @return array|WP_Error The match.
 */
function gaffr_update_match( $competition_id, $match_id, $changes ) {
	$before = gaffr_get_competition_match( $competition_id, $match_id );
	if ( ! $before ) {
		return new WP_Error( 'gaffr_match_not_found', __( 'This match does not exist.', 'gaffr' ), array( 'status' => 404 ) );
	}
	$conflict = static fn() => new WP_Error( 'gaffr_match_changed', __( 'Someone else has changed this match. Look at it, and change it again if you have to.', 'gaffr' ), array( 'status' => 409 ) );
	$rules    = gaffr_get_table_rules( gaffr_get_competition( $competition_id )['sport'] ) ?? gaffr_get_table_rules( 'soccer' );
	$is_fed   = null !== gaffr_get_feeding_liveblog( $before );
	$numbers  = array_merge( array( 'score' ), array_keys( $rules['numbers'] ) );
	$seen     = (array) ( $changes['seen'] ?? array() );
	$typed    = array();
	foreach ( array( 'home', 'away' ) as $side ) {
		foreach ( $numbers as $number ) {
			if ( isset( $changes[ $side ][ $number ] ) ) {
				$typed[] = array( $side, $number, (int) $changes[ $side ][ $number ], (int) ( $seen[ $side ][ $number ] ?? $before['numbers'][ $side ][ $number ] ?? 0 ) );
			} elseif ( isset( $changes['add'][ $side ][ $number ] ) ) {
				$typed[] = array( $side, $number, (int) $changes['add'][ $side ][ $number ], null );
			}
		}
	}
	if ( $is_fed && ( $typed || ! in_array( $changes['status'] ?? '', array( '', 'postponed', 'abandoned' ), true ) ) ) {
		return new WP_Error( 'gaffr_match_has_liveblog', __( 'This match follows a live blog. Change it there.', 'gaffr' ), array( 'status' => 409 ) );
	}
	if ( $typed && 'postponed' === $before['status'] && ! in_array( $changes['status'] ?? '', array( 'live', 'half-time', 'full-time' ), true ) ) {
		return new WP_Error( 'gaffr_match_postponed', __( 'This match is postponed. Give it a new kickoff first.', 'gaffr' ), array( 'status' => 400 ) );
	}
	if ( isset( $changes['kickoff'] ) && 'abandoned' === $before['status'] && 'abandoned' === ( $changes['status'] ?? 'abandoned' ) ) {
		return new WP_Error( 'gaffr_match_abandoned', __( 'This match was abandoned, and keeps its kickoff. Add a new match for the replay.', 'gaffr' ), array( 'status' => 400 ) );
	}
	if ( isset( $seen['status'] ) && $seen['status'] !== $before['status'] && ( isset( $changes['status'] ) || $typed ) ) {
		return $conflict();
	}

	foreach ( $typed as $index => list( $side, $number, $value, $was ) ) {
		if ( ! gaffr_change_match_number( $match_id, $side, $number, $value, $was ) ) {
			if ( $index ) {
				gaffr_announce_match( $competition_id, $match_id, $before );
			}
			return $conflict();
		}
	}

	$fields = array();
	if ( isset( $changes['kickoff'] ) ) {
		$fields['kickoff'] = max( 0, (int) $changes['kickoff'] );
		if ( 'postponed' === $before['status'] ) {
			$fields['status'] = 'scheduled';
			$fields['moved']  = time();
		}
	}
	if ( isset( $changes['round'] ) ) {
		$fields['round'] = max( 1, min( 9999, (int) $changes['round'] ) );
	}
	if ( isset( $changes['counts'] ) ) {
		$fields['counts'] = $changes['counts'] ? '1' : '';
	}
	if ( isset( $changes['note'] ) ) {
		$fields['note'] = mb_substr( sanitize_text_field( $changes['note'] ), 0, 200 );
	}
	if ( isset( $changes['status'] ) ) {
		$fields['status'] = isset( gaffr_get_match_statuses()[ $changes['status'] ] ) ? $changes['status'] : 'scheduled';
	} elseif ( $typed && in_array( $before['status'], array( 'scheduled', 'half-time' ), true ) ) {
		// A result from another day is not live.
		$fields['status'] = 'scheduled' === $before['status'] && time() >= $before['kickoff'] + $rules['lasts'] ? 'full-time' : 'live';
	}
	if ( $typed && time() < $before['kickoff'] - 10 * MINUTE_IN_SECONDS && 'live' === ( $fields['status'] ?? $before['status'] ) ) {
		$now = gaffr_prepare_match( get_post( $match_id ) )['numbers'];
		if ( 0 === array_sum( $now['home'] ) + array_sum( $now['away'] ) ) {
			// Plus, and then minus: a slip, and not a draw.
			$fields['status'] = 'scheduled';
		}
	}
	if ( isset( $fields['status'] ) ) {
		if ( $fields['status'] !== $before['status'] && in_array( $fields['status'], array( 'postponed', 'abandoned' ), true ) ) {
			$fields['called'] = time();
		} elseif ( 'scheduled' === $fields['status'] ) {
			$fields['started'] = 0;
		} elseif ( 'live' === $fields['status'] && ! gaffr_is_match_on( $before, $rules, time() ) ) {
			$fields['started'] = time();
		}
	}
	if ( isset( $fields['status'] ) && 'scheduled' !== $fields['status'] ) {
		$fields['moved'] = 0;
	}
	if ( $before['added'] ) {
		$fields['origin'] = '';
	}
	gaffr_write_match( $match_id, $fields );
	if ( $is_fed && ( '' === ( $changes['status'] ?? null ) || isset( $changes['kickoff'] ) ) ) {
		list( $post_id, $liveblog_id ) = gaffr_get_feeding_liveblog( $before );
		gaffr_sync_match( $post_id, $liveblog_id );
	}
	return gaffr_announce_match( $competition_id, $match_id, $before );
}

/**
 * Delete a match, or bring a deleted one back.
 *
 * @param int  $competition_id ID of the competition.
 * @param int  $match_id       Match ID.
 * @param bool $deleted        Whether it should be deleted.
 * @return array|WP_Error The match.
 */
function gaffr_set_match_deleted( $competition_id, $match_id, $deleted ) {
	$matchup = gaffr_get_competition_match( $competition_id, $match_id, ! $deleted );
	if ( ! $matchup ) {
		return new WP_Error( 'gaffr_match_not_found', __( 'This match does not exist.', 'gaffr' ), array( 'status' => 404 ) );
	}
	if ( $deleted && gaffr_get_feeding_liveblog( $matchup ) ) {
		return new WP_Error( 'gaffr_match_has_liveblog', __( 'This match follows a live blog. Change it there.', 'gaffr' ), array( 'status' => 409 ) );
	}
	if ( ! $deleted ) {
		$competition = gaffr_get_competition( $competition_id );
		$busy        = gaffr_find_busy_match( $competition, gaffr_get_matches( $competition_id ), $matchup['home'], $matchup['away'], $matchup['kickoff'] );
		if ( $busy ) {
			return gaffr_get_busy_error( $competition, $busy );
		}
	}
	if ( $deleted ) {
		update_post_meta( $match_id, '_wp_trash_meta_status', 'publish' );
		update_post_meta( $match_id, '_wp_trash_meta_time', time() );
	} else {
		delete_post_meta( $match_id, '_wp_trash_meta_status' );
		delete_post_meta( $match_id, '_wp_trash_meta_time' );
	}
	// wp_trash_post() deletes for good when EMPTY_TRASH_DAYS is 0.
	$saved = wp_update_post(
		array(
			'ID'          => $match_id,
			'post_status' => $deleted ? 'trash' : 'publish',
		),
		true
	);
	return is_wp_error( $saved ) ? $saved : gaffr_announce_match( $competition_id, $match_id, $matchup );
}

/**
 * Get the live blog that feeds a match, when everyone can read it.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @return array|null Post ID and live blog ID.
 */
function gaffr_get_feeding_liveblog( $matchup ) {
	if ( '' === $matchup['liveblog'] ) {
		return null;
	}
	list( $post_id, $liveblog_id ) = explode( '/', $matchup['liveblog'] . '/' );
	return gaffr_is_liveblog_public( (int) $post_id, $liveblog_id ) ? array( (int) $post_id, $liveblog_id ) : null;
}

/**
 * Get the match that a live blog is about, as its block says.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @return array|null "competition", "home", "away" and "kickoff". Null when one is missing.
 */
function gaffr_get_liveblog_link( $content, $liveblog_id ) {
	foreach ( gaffr_find_match_blocks( $content ) as list( $name, $attributes ) ) {
		if ( 'liveblog' === $name && gaffr_field( $attributes, 'liveblogId' ) === $liveblog_id ) {
			$link = array(
				'competition' => (int) ( $attributes['competition'] ?? 0 ),
				'home'        => $attributes['homeTeam'] ?? '',
				'away'        => $attributes['awayTeam'] ?? '',
				'kickoff'     => max( 0, (int) ( $attributes['kickoff'] ?? 0 ) ),
			);
			return $link['competition'] && gaffr_is_team_id( $link['home'] ) && gaffr_is_team_id( $link['away'] ) && $link['home'] !== $link['away'] ? $link : null;
		}
	}
	return null;
}

/**
 * Check whether a live blog is still about a match, although it does not feed it.
 *
 * Its post can be a draft for a while, or have a password. In the trash, it is gone.
 *
 * @param string $liveblog       Post ID and live blog ID.
 * @param int    $competition_id ID of the competition.
 * @param array  $matchup        Match. See gaffr_prepare_match().
 * @return bool
 */
function gaffr_is_liveblog_waiting( $liveblog, $competition_id, $matchup ) {
	list( $post_id, $liveblog_id ) = explode( '/', $liveblog . '/' );

	$post = get_post( (int) $post_id );
	$link = $post && 'trash' !== $post->post_status ? gaffr_get_liveblog_link( $post->post_content, $liveblog_id ) : null;
	return $link && $link['competition'] === (int) $competition_id && $link['home'] === $matchup['home'] && $link['away'] === $matchup['away'];
}

/**
 * Check whether a match was postponed and has a new kickoff, and its live blog is still about
 * the old one.
 *
 * It is about the new one when it was published after the match was postponed, or when it has
 * that kickoff. And when it went live, or has an entry of the match, since an editor typed the
 * new kickoff. Or when it has an entry of the match from the new kickoff or later: then it was
 * played before anybody typed that. A plain note is not enough: it can say that the match was
 * moved.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @return bool
 */
function gaffr_is_liveblog_left_behind( $matchup ) {
	if ( 'scheduled' !== $matchup['status'] || ! $matchup['moved'] || '' === $matchup['liveblog'] || $matchup['asked'] === $matchup['kickoff'] ) {
		return false;
	}
	list( $post_id, $liveblog_id ) = explode( '/', $matchup['liveblog'] );

	$state = gaffr_get_state( (int) $post_id, $liveblog_id );
	if ( (int) get_post_time( 'U', true, (int) $post_id ) >= $matchup['called'] || ( 'live' === $state['status'] && $state['modified'] > $matchup['moved'] ) ) {
		return false;
	}
	foreach ( gaffr_get_entries( (int) $post_id, $liveblog_id ) as $entry ) {
		$kind   = gaffr_find_kind( $entry['kind'] );
		$is_new = $entry['date'] > $matchup['moved'] || $entry['date'] >= $matchup['kickoff'];
		if ( $is_new && ( gaffr_parse_minute( $entry['minute'] ) || gaffr_get_entry_points( $entry ) || ( $kind && ( $kind['team'] || '' !== $kind['period'] ) ) ) ) {
			return false;
		}
	}
	return true;
}

/**
 * Decide what a match is to a live blog with the same teams.
 *
 * The rules are in a table in docs/develop/data.md. tests/php/match-owner-test.php goes through
 * all of them, so change the three together.
 *
 * @param array  $matchup        Match. See gaffr_prepare_match().
 * @param string $liveblog       Post ID and live blog ID.
 * @param int    $competition_id ID of the competition.
 * @param int    $time           Kickoff of the live blog, or when it was published.
 * @param array  $rules          See gaffr_get_table_rules().
 * @return string "found" for its own, "taken" by another live blog, or an empty string for
 *                another match.
 */
function gaffr_judge_match( $matchup, $liveblog, $competition_id, $time, $rules ) {
	$is_fed = null !== gaffr_get_feeding_liveblog( $matchup );
	$former = array_keys( $matchup['former'] );
	if ( $matchup['liveblog'] === $liveblog ) {
		return 'found';
	}
	$index = array_search( $liveblog, $former, true );
	if ( false !== $index ) {
		// It never gets a second match. The last one comes back when it can. An earlier one does
		// only when the later ones are gone, and have not played the match.
		$later   = array_slice( $former, $index + 1 );
		$is_open = in_array( $matchup['status'], array( 'scheduled', 'postponed' ), true );
		$is_kept = array_filter( $later, static fn( $other ) => gaffr_is_liveblog_waiting( $other, $competition_id, $matchup ) );
		return $is_fed || ( $later && ( ! $is_open || $is_kept ) ) ? 'taken' : 'found';
	}
	$distance = abs( $matchup['kickoff'] - $time );
	$is_same  = $distance < $rules['lasts'];
	$is_near  = $distance <= 2 * DAY_IN_SECONDS || gaffr_is_match_on( $matchup, $rules, time() );
	$answer   = $is_fed ? 'taken' : 'found';
	switch ( $matchup['status'] ) {
		case 'scheduled':
			if ( gaffr_is_liveblog_left_behind( $matchup ) ) {
				return 'found';
			}
			return $is_near || ! $is_fed ? $answer : '';
		case 'postponed':
			// Another time is the new date.
			return $is_same ? $answer : 'found';
		case 'abandoned':
			// Another time is the replay, and so is a live blog for a match that never had one.
			if ( ! $is_same || ( '' === $matchup['liveblog'] && ! $former ) ) {
				return '';
			}
			return $former && gaffr_is_liveblog_waiting( end( $former ), $competition_id, $matchup ) ? 'taken' : $answer;
	}
	return $is_near ? $answer : '';
}

/**
 * Look for the match that a live blog is about.
 *
 * @param array  $link     See gaffr_get_liveblog_link().
 * @param string $liveblog Post ID and live blog ID.
 * @return array {
 *     @type string     $state "found", "add" when there is none yet, "taken" by another live
 *                             blog, "busy" when a team plays another match then, or "unknown"
 *                             without the competition or a team.
 *     @type array|null $match The match that is found, or in the way.
 *     @type int        $kickoff Kickoff of a new one, or 0 while nobody knows it.
 * }
 */
function gaffr_look_up_match( $link, $liveblog ) {
	list( $post_id, $liveblog_id ) = explode( '/', $liveblog );

	$competition = gaffr_get_competition( $link['competition'] );
	$state       = gaffr_get_state( (int) $post_id, $liveblog_id );
	$post        = get_post( (int) $post_id );
	$published   = $post && 'publish' === $post->post_status ? (int) get_post_time( 'U', true, $post ) : time();
	$kickoff     = $link['kickoff'] ? $link['kickoff'] : gaffr_get_match_start( (int) $post_id, $liveblog_id );
	$time        = $kickoff ? $kickoff : ( $state['started'] ? $state['started'] : $published );
	$answer      = static fn( $state, $matchup = null ) => array(
		'state'   => $state,
		'match'   => $matchup,
		'kickoff' => $kickoff,
	);
	$teams       = $competition ? gaffr_get_teams( $competition ) : array();
	if ( ! isset( $teams[ $link['home'] ], $teams[ $link['away'] ] ) ) {
		return $answer( 'unknown' );
	}
	$matches = gaffr_get_matches( $competition['id'] );
	$rules   = gaffr_get_table_rules( $competition['sport'] ) ?? gaffr_get_table_rules( 'soccer' );
	$same    = array_filter( $matches, static fn( $matchup ) => $matchup['home'] === $link['home'] && $matchup['away'] === $link['away'] );
	// Its own match first, then one that it had, then the others by the distance of their kickoff.
	$get_rank = static fn( $matchup ) => array( $matchup['liveblog'] === $liveblog ? 0 : 1, isset( $matchup['former'][ $liveblog ] ) ? 0 : 1, abs( $matchup['kickoff'] - $time ) );
	usort( $same, static fn( $a, $b ) => $get_rank( $a ) <=> $get_rank( $b ) );
	$taken    = null;
	foreach ( $same as $matchup ) {
		$found  = gaffr_judge_match( $matchup, $liveblog, $competition['id'], $time, $rules );
		$is_off = in_array( $matchup['status'], array( 'postponed', 'abandoned' ), true );
		if ( 'found' === $found || ( 'taken' === $found && ( ! $is_off || isset( $matchup['former'][ $liveblog ] ) ) ) ) {
			return $answer( $found, $matchup );
		}
		if ( 'taken' === $found ) {
			// Its next date, or the replay, can be there already.
			$taken = $taken ?? $matchup;
		}
	}
	if ( $taken ) {
		return $answer( 'taken', $taken );
	}
	$busy = gaffr_find_busy_match( $competition, $matches, $link['home'], $link['away'], $time );
	if ( $busy && ! $kickoff && array_diff( array( $busy['home'], $busy['away'] ), array( $link['home'], $link['away'] ) ) ) {
		// Another opponent is only in the way at a time that somebody has typed.
		$busy = null;
	}
	return $busy ? $answer( 'busy', $busy ) : $answer( 'add' );
}

/**
 * Get when the match in a live blog began.
 *
 * A live blog is often on long before the kickoff, and one of a match that is called off can
 * end without one.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return int When the first entry with a minute, a period or points was published, or 0.
 */
function gaffr_get_match_start( $post_id, $liveblog_id ) {
	foreach ( gaffr_get_entries( $post_id, $liveblog_id, array( 'order' => 'asc' ) ) as $entry ) {
		$kind = gaffr_find_kind( $entry['kind'] );
		if ( gaffr_parse_minute( $entry['minute'] ) || gaffr_get_entry_points( $entry ) || ( $kind && '' !== $kind['period'] ) ) {
			return $entry['date'];
		}
	}
	return 0;
}

/**
 * Get what a live blog says about its match.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $rules       See gaffr_get_table_rules().
 * @param int    $kickoff     Kickoff of the match.
 * @return array "status", "started", "minute", and "numbers" or null before there are any. And
 *               "began": when the first entry of the match was published, or else when the live
 *               blog was set to Live, or 0.
 */
function gaffr_read_liveblog_match( $post_id, $liveblog_id, $rules, $kickoff ) {
	$start   = gaffr_get_match_start( $post_id, $liveblog_id );
	$state   = gaffr_get_state( $post_id, $liveblog_id );
	$began   = ! $start && 'live' === $state['status'] ? $state['modified'] : $start;
	$board   = gaffr_find_follower( (string) get_post_field( 'post_content', $post_id ), $liveblog_id, 'scoreboard' );
	$counted = gaffr_get_counted_match( $post_id, $liveblog_id );
	$shown   = gaffr_get_match( $post_id, $liveblog_id, (array) $board );
	$status  = 'scheduled';
	$typed   = array_filter( array_intersect( array( 'homeScore', 'awayScore' ), array_merge( $shown['edited'], $shown['typed'] ) ), static fn( $side ) => '' !== gaffr_field( $shown['score'], $side ) );
	if ( ! $start && 'scheduled' !== $counted['state'] && ( $typed || ( 'live' === $counted['state'] && time() >= $kickoff ) ) ) {
		$start = max( 1, min( time(), $kickoff ) );
	}
	if ( $start && 'ended' === $counted['state'] ) {
		$status = 'full-time';
	} elseif ( $start ) {
		$status = 'end' === $counted['period'] ? 'half-time' : 'live';
	}
	$numbers = null;
	if ( $start ) {
		$numbers = array();
		$entries = $rules['numbers'] ? gaffr_get_entries( $post_id, $liveblog_id ) : array();
		foreach ( array( 'home', 'away' ) as $side ) {
			$text = gaffr_ascii_digits( gaffr_field( $shown['score'], $side . 'Score' ) );
			// Such as "2 (4)", after penalties.
			$numbers[ $side ]['score'] = preg_match( '/^\d{1,3}(?!\d)/', $text, $digits ) ? (int) $digits[0] : (int) $counted[ $side . 'Score' ];
			foreach ( $rules['numbers'] as $number => $what ) {
				$numbers[ $side ][ $number ] = count( array_filter( $entries, static fn( $entry ) => $entry['team'] === $side && in_array( $entry['kind'], $what['kinds'], true ) ) );
			}
		}
	}
	$minute = $counted['until'] && gaffr_parse_minute( gaffr_text( $counted['status'] ) ) ? array( gaffr_text( $counted['status'] ), $counted['until'] ) : array( '', 0 );
	return array(
		'status'  => $status,
		'started' => $start,
		'began'   => $began,
		'minute'  => $minute,
		'numbers' => $numbers,
	);
}

/**
 * Get the matches that a live blog feeds, whatever its block says now.
 *
 * @param string $liveblog Post ID and live blog ID, or a post ID and a slash for all in it.
 * @return WP_Post[]
 */
function gaffr_get_fed_matches( $liveblog ) {
	$posts = get_posts(
		array(
			'post_type'   => 'gaffr_match',
			'post_status' => 'publish',
			'numberposts' => -1,
			'meta_query'  => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
				array(
					'key'     => '_gaffr_match_liveblog',
					'value'   => $liveblog,
					'compare' => str_ends_with( $liveblog, '/' ) ? 'LIKE' : '=',
				),
			),
		)
	);
	return array_filter( $posts, static fn( $post ) => str_starts_with( (string) get_post_meta( $post->ID, '_gaffr_match_liveblog', true ), $liveblog ) );
}

/**
 * Get the live blogs that had a match, with the one that lets go of it now.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @return array[] See "former" in gaffr_prepare_match().
 */
function gaffr_get_former_liveblogs( $matchup ) {
	$former = $matchup['former'];
	if ( '' !== $matchup['liveblog'] ) {
		unset( $former[ $matchup['liveblog'] ] );
		$former[ $matchup['liveblog'] ] = array(
			'asked' => $matchup['asked'],
			// What its scoreboard says when another one goes on with the match.
			'off'   => 'postponed' === $matchup['status'] || $matchup['moved'] ? 'postponed' : '',
		);
	}
	return $former;
}

/**
 * Give a match to a live blog, and remember the one that had it.
 *
 * @param int    $competition_id ID of the competition.
 * @param array  $matchup        Match. See gaffr_prepare_match().
 * @param string $liveblog       Post ID and live blog ID.
 * @return array The match.
 */
function gaffr_hand_match_over( $competition_id, $matchup, $liveblog ) {
	$former = gaffr_get_former_liveblogs( $matchup );
	$asked  = $former[ $liveblog ]['asked'] ?? 0;
	$moved  = isset( $former[ $liveblog ] ) ? $matchup['moved'] : 0;
	if ( ! $moved && 'scheduled' === $matchup['status'] && 'postponed' === ( $former[ $liveblog ]['off'] ?? '' ) ) {
		// It comes back to a match that another one has moved since.
		$moved = time();
	}
	unset( $former[ $liveblog ] );
	gaffr_write_match(
		$matchup['id'],
		array(
			'liveblog' => $liveblog,
			'former'   => $former,
			'moved'    => $moved,
			// One that comes back does not move the match, unless somebody has typed another kickoff.
			'asked'    => $asked,
		)
	);
	return gaffr_announce_match( $competition_id, $matchup['id'], $matchup );
}

/**
 * Check whether a match has a live blog, as the database says now.
 *
 * @param int    $match_id Match ID.
 * @param string $liveblog Post ID and live blog ID.
 * @return bool
 */
function gaffr_has_match_liveblog( $match_id, $liveblog ) {
	wp_cache_delete( $match_id, 'post_meta' );
	return get_post_meta( $match_id, '_gaffr_match_liveblog', true ) === $liveblog;
}

/**
 * Let go of the matches of a live blog that it is no longer about.
 *
 * The score stays, and an editor can type it from now on. A match that only the live blog has
 * added goes when another one takes its place: it was a mistake.
 *
 * @param string     $liveblog Post ID and live blog ID.
 * @param array|null $link     See gaffr_get_liveblog_link(). Null for all.
 */
function gaffr_release_matches( $liveblog, $link = null ) {
	foreach ( gaffr_get_fed_matches( $liveblog ) as $post ) {
		$matchup = gaffr_prepare_match( $post );
		if ( $link && (int) $post->post_parent === $link['competition'] && $matchup['home'] === $link['home'] && $matchup['away'] === $link['away'] ) {
			continue;
		}
		gaffr_write_match(
			$post->ID,
			array(
				'liveblog' => '',
				'former'   => gaffr_get_former_liveblogs( $matchup ),
				'fed'      => '',
				'minute'   => array( '', 0 ),
			)
		);
		if ( $link && $matchup['added'] ) {
			gaffr_set_match_deleted( (int) $post->post_parent, $post->ID, true );
		} else {
			gaffr_announce_match( (int) $post->post_parent, $post->ID, $matchup );
		}
	}
}

/**
 * Bring the match of a live blog up to date with its entries.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 */
function gaffr_sync_match( $post_id, $liveblog_id ) {
	$liveblog = $post_id . '/' . $liveblog_id;
	$link     = gaffr_is_liveblog_public( $post_id, $liveblog_id ) ? gaffr_get_liveblog_link( (string) get_post_field( 'post_content', $post_id ), $liveblog_id ) : null;
	gaffr_release_matches( $liveblog, $link );
	if ( ! $link ) {
		return;
	}
	$found  = gaffr_look_up_match( $link, $liveblog );
	$is_own = 'found' === $found['state'] && $found['match']['liveblog'] === $liveblog;
	$is_new = false;
	if ( ! $is_own && ( 'found' === $found['state'] || ( 'add' === $found['state'] && $found['kickoff'] ) ) ) {
		// Another live blog can have added or taken it since. This one is then too late.
		$found = gaffr_with_matches_locked(
			$link['competition'],
			static function () use ( $link, $liveblog, &$is_new ) {
				$found = gaffr_look_up_match( $link, $liveblog );
				if ( 'found' === $found['state'] && $found['match']['liveblog'] !== $liveblog ) {
					$is_new         = ! isset( $found['match']['former'][ $liveblog ] );
					$found['match'] = gaffr_hand_match_over( $link['competition'], $found['match'], $liveblog );
				}
				if ( 'add' !== $found['state'] || ! $found['kickoff'] ) {
					return $found;
				}
				$added = gaffr_insert_match( $link['competition'], array_intersect_key( $link, array_flip( array( 'home', 'away' ) ) ) + array( 'kickoff' => $found['kickoff'] ), 'liveblog' );
				if ( is_wp_error( $added ) ) {
					return array( 'state' => '' );
				}
				gaffr_write_match( $added['id'], array( 'liveblog' => $liveblog, 'asked' => $link['kickoff'] ) ); // phpcs:ignore WordPress.Arrays.ArrayDeclarationSpacing.AssociativeArrayFound
				return array(
					'state' => 'found',
					'match' => gaffr_prepare_match( get_post( $added['id'] ) ),
				);
			}
		);
	}
	if ( 'found' !== $found['state'] || ! gaffr_has_match_liveblog( $found['match']['id'], $liveblog ) ) {
		return;
	}

	$match_id = $found['match']['id'];
	$kickoff  = gaffr_apply_kickoff( $link['competition'], $found['match'], $link['kickoff'] );
	if ( gaffr_is_liveblog_left_behind( gaffr_prepare_match( get_post( $match_id ) ) ) ) {
		// What it has is from the old date.
		return;
	}
	$rules = gaffr_get_table_rules( gaffr_get_competition( $link['competition'] )['sport'] );
	for ( $try = 0; $rules && $try < 3; $try++ ) {
		$revision = gaffr_read_revision( $post_id );
		$news     = $try
			? gaffr_read_past_cache( $post_id, 'gaffr_read_liveblog_match', array( $post_id, $liveblog_id, $rules, $kickoff ) )
			: gaffr_read_liveblog_match( $post_id, $liveblog_id, $rules, $kickoff );
		gaffr_feed_match( $link['competition'], $match_id, $liveblog, $news, $is_new );
		// Somebody else can have published an entry since it was counted.
		if ( gaffr_read_revision( $post_id ) === $revision ) {
			break;
		}
	}
}

/**
 * Move a match when its live blog has another kickoff than the one it had last.
 *
 * So the last change counts, whether it was made in the live blog or in the competition.
 *
 * @param int   $competition_id ID of the competition.
 * @param array $matchup        Match. See gaffr_prepare_match().
 * @param int   $asked          Kickoff in the block of the live blog, or 0.
 * @return int Kickoff of the match.
 */
function gaffr_apply_kickoff( $competition_id, $matchup, $asked ) {
	// An abandoned match keeps its date. Another kickoff is that of the replay.
	if ( ! $asked || $asked === $matchup['asked'] || 'abandoned' === $matchup['status'] ) {
		return $matchup['kickoff'];
	}
	$fields = array(
		'asked' => $asked,
		'moved' => 0,
	);
	if ( $asked !== $matchup['kickoff'] ) {
		$fields['kickoff'] = $asked;
		if ( 'postponed' === $matchup['status'] ) {
			$fields['status'] = 'scheduled';
		}
	}
	gaffr_write_match( $matchup['id'], $fields );
	if ( isset( $fields['kickoff'] ) ) {
		gaffr_announce_match( $competition_id, $matchup['id'], $matchup );
	}
	return $asked;
}

/**
 * Get the kickoff of a postponed match that begins on another day, when nobody has typed one.
 *
 * The kickoff of a match that was not called off always stays: a live blog can be filled in
 * days later.
 *
 * @param int $kickoff Kickoff that it had.
 * @param int $began   When its live blog began.
 * @return int[] The "kickoff", or nothing on the same day.
 */
function gaffr_get_new_date( $kickoff, $began ) {
	return $began && abs( $began - $kickoff ) > DAY_IN_SECONDS ? array( 'kickoff' => $began ) : array();
}

/**
 * Write what a live blog says into its match.
 *
 * @param int    $competition_id ID of the competition.
 * @param int    $match_id       Match ID.
 * @param string $liveblog       Post ID and live blog ID.
 * @param array  $news           See gaffr_read_liveblog_match().
 * @param bool   $is_new         Whether the live blog has just got the match for the first time.
 */
function gaffr_feed_match( $competition_id, $match_id, $liveblog, $news, $is_new ) {
	if ( ! gaffr_has_match_liveblog( $match_id, $liveblog ) ) {
		// Another one has taken it in the meantime.
		return;
	}
	$before = gaffr_prepare_match( get_post( $match_id ) );
	$fields = array();
	$is_off = in_array( $before['status'], array( 'postponed', 'abandoned' ), true );
	if ( ! $is_off || ( 'postponed' === $before['status'] && $is_new && 'scheduled' !== $news['status'] ) ) {
		// What was typed stays until the live blog has something.
		$fields['status'] = $news['started'] || $before['fed'] ? $news['status'] : $before['status'];
	}
	$fields['fed'] = $news['started'] ? '1' : '';
	if ( $before['fed'] && ! $news['started'] ) {
		// All of it was a mistake, and has been deleted.
		$news['numbers']   = array_map( static fn( $numbers ) => array_fill_keys( array_keys( $numbers ), 0 ), $before['numbers'] );
		$fields['started'] = 0;
	}
	if ( $news['numbers'] ) {
		foreach ( $news['numbers'] as $side => $numbers ) {
			foreach ( $numbers as $number => $value ) {
				$fields[ $side . '_' . $number ] = min( 999, $value );
			}
		}
	}
	if ( $news['started'] ) {
		$fields['started'] = $news['started'];
		$fields['moved']   = 0;
		if ( 'postponed' === $before['status'] && 'live' === ( $fields['status'] ?? '' ) ) {
			$fields += gaffr_get_new_date( $before['kickoff'], $news['began'] );
		}
	}
	gaffr_write_match( $match_id, $fields + array( 'minute' => $news['minute'] ) );
	$after = gaffr_prepare_match( get_post( $match_id ) );
	// A minute alone is not worth a new answer for every page. It comes with the next one.
	if ( array_diff_key( $after, array( 'minute' => true ) ) !== array_diff_key( $before, array( 'minute' => true ) ) ) {
		gaffr_announce_match( $competition_id, $match_id, $before );
	}
}

/**
 * Tell the pages of a live blog when its match is called off, or is on after all.
 *
 * @param array      $matchup        The match.
 * @param int        $competition_id ID of the competition.
 * @param array|null $previous       The match before. Null for a new one.
 */
function gaffr_refresh_called_off_match( $matchup, $competition_id, $previous ) {
	$feed     = $previous ? gaffr_get_feeding_liveblog( $matchup ) : null;
	$statuses = array( $matchup['status'], $previous['status'] ?? '' );
	if ( $feed && $statuses[0] !== $statuses[1] && array_intersect( array( 'postponed', 'abandoned' ), $statuses ) ) {
		gaffr_raise_revision( $feed[0] );
		gaffr_refresh_ended_page( array(), $feed[0], $feed[1] );
	}
}
add_action( 'gaffr_match_saved', 'gaffr_refresh_called_off_match', 10, 3 );

/**
 * Bring a match up to date when an entry or the score of its live blog changes.
 *
 * @param array  $saved       The entry or score.
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 */
function gaffr_sync_match_of_entry( $saved, $post_id, $liveblog_id ) {
	if ( ! gaffr_is_importing() && str_contains( (string) get_post_field( 'post_content', $post_id ), '"homeTeam"' ) ) {
		gaffr_sync_match( (int) $post_id, $liveblog_id );
	}
}
add_action( 'gaffr_entry_saved', 'gaffr_sync_match_of_entry', 20, 3 );
add_action( 'gaffr_entry_deleted', 'gaffr_sync_match_of_entry', 20, 3 );
add_action( 'gaffr_score_saved', 'gaffr_sync_match_of_entry', 20, 3 );

/**
 * Bring a match up to date when the status of its live blog changes.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $status      New status.
 */
function gaffr_sync_match_of_status( $post_id, $liveblog_id, $status ) {
	if ( gaffr_is_importing() || ! str_contains( (string) get_post_field( 'post_content', $post_id ), '"homeTeam"' ) ) {
		return;
	}
	if ( 'live' === $status ) {
		// It is played after all.
		foreach ( gaffr_get_fed_matches( $post_id . '/' . $liveblog_id ) as $post ) {
			$matchup = gaffr_prepare_match( $post );
			if ( 'postponed' === $matchup['status'] ) {
				gaffr_write_match(
					$post->ID,
					array(
						'status' => 'scheduled',
						'moved'  => 0,
					) + gaffr_get_new_date( $matchup['kickoff'], time() )
				);
				gaffr_announce_match( (int) $post->post_parent, $post->ID, $matchup );
			}
		}
	}
	gaffr_sync_match( (int) $post_id, $liveblog_id );
}
add_action( 'gaffr_liveblog_status_changed', 'gaffr_sync_match_of_status', 20, 3 );

/**
 * Bring the matches of a post up to date when it is saved, published, unpublished or put in
 * the trash.
 *
 * @param int          $post_id Post ID.
 * @param WP_Post      $post    Post after the change.
 * @param bool         $update  Whether it was there before.
 * @param WP_Post|null $before  Post before the change.
 */
function gaffr_sync_matches_of_post( $post_id, $post, $update = true, $before = null ) {
	if ( gaffr_is_importing() || in_array( $post->post_type, array( 'revision', 'gaffr_entry', 'gaffr_match', 'gaffr_competition' ), true ) ) {
		return;
	}
	$content = $post->post_content . ( $before ? $before->post_content : '' );
	if ( ! str_contains( $content, '"homeTeam"' ) ) {
		return;
	}
	foreach ( gaffr_get_liveblog_ids( $content ) as $liveblog_id ) {
		gaffr_sync_match( $post_id, $liveblog_id );
	}
}
add_action( 'wp_after_insert_post', 'gaffr_sync_matches_of_post', 10, 4 );

/**
 * Let go of the matches of a post that is deleted for good.
 *
 * @param int     $post_id Post ID.
 * @param WP_Post $post    Post object.
 */
function gaffr_release_matches_of_post( $post_id, $post ) {
	if ( str_contains( $post->post_content, '"homeTeam"' ) ) {
		gaffr_release_matches( $post_id . '/' );
	}
}
add_action( 'before_delete_post', 'gaffr_release_matches_of_post', 5, 2 );
