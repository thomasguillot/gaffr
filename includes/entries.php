<?php
/**
 * Live blog storage: one post per entry, and a status per live blog.
 *
 * An entry is a "gaffr_entry" post. Its parent is the post that contains the
 * block, and its _gaffr_liveblog meta holds the block's ID, so a live blog is
 * identified by both. The status is kept in the parent's post meta.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Seconds a cursor reaches back. Entries are saved with one-second precision
 * and may be written a moment after their timestamp, so a poll repeats the last
 * few seconds and the reader's page skips versions it already has.
 */
define( 'GAFFR_CURSOR_OVERLAP', 10 );

/**
 * How many changes the answer that all readers share holds.
 */
define( 'GAFFR_LATEST_CHANGES', 10 );

/**
 * Register the entry post type. It has no screens, URLs or REST routes of its
 * own: entries are managed in the block and served by the gaffr/v1 routes.
 */
function gaffr_register_post_type() {
	register_post_type(
		'gaffr_entry',
		array(
			'labels'           => array(
				'name'          => __( 'Live blog entries', 'gaffr' ),
				'singular_name' => __( 'Live blog entry', 'gaffr' ),
			),
			'public'           => false,
			'show_ui'          => false,
			'show_in_rest'     => false,
			'rewrite'          => false,
			'query_var'        => false,
			'can_export'       => true,
			'delete_with_user' => false,
			// Nobody has these capabilities. With those of posts, an author could
			// move an entry of their own into someone else's live blog over XML-RPC.
			'capability_type'  => array( 'gaffr_entry', 'gaffr_entries' ),
			'supports'         => array( 'title', 'editor', 'author' ),
		)
	);
}
add_action( 'init', 'gaffr_register_post_type' );

/**
 * Check the format of a live blog ID.
 *
 * @param mixed $liveblog_id Live blog ID.
 * @return bool
 */
function gaffr_is_liveblog_id( $liveblog_id ) {
	return is_string( $liveblog_id ) && 1 === preg_match( '/^[a-z0-9-]{8,64}$/', $liveblog_id );
}

/**
 * Get the statuses a live blog can have.
 *
 * @return string[] Labels keyed by status.
 */
function gaffr_get_statuses() {
	return array(
		'not-started' => __( 'Not started', 'gaffr' ),
		'live'        => __( 'Live', 'gaffr' ),
		'paused'      => __( 'Paused', 'gaffr' ),
		'ended'       => __( 'Ended', 'gaffr' ),
	);
}

/**
 * Get a live blog's status, start and end times and kind labels.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array {
 *     @type string   $status   One of the keys of gaffr_get_statuses().
 *     @type int      $started  When it first went live, as a Unix timestamp, or 0.
 *     @type int      $ended    When it ended, or 0.
 *     @type int      $modified When the status last changed, or 0.
 *     @type string[] $labels   Replacement kind labels keyed by kind.
 * }
 */
function gaffr_get_state( $post_id, $liveblog_id ) {
	$stored = get_post_meta( $post_id, '_gaffr_liveblog_' . $liveblog_id, true );
	$state  = wp_parse_args(
		is_array( $stored ) ? $stored : array(),
		array(
			'status'   => 'not-started',
			'started'  => 0,
			'ended'    => 0,
			'modified' => 0,
		)
	);
	$labels = get_post_meta( $post_id, '_gaffr_liveblog_labels_' . $liveblog_id, true );

	$state['labels'] = is_array( $labels ) ? $labels : array();
	if ( ! isset( gaffr_get_statuses()[ $state['status'] ] ) ) {
		$state['status'] = 'not-started';
	}
	return $state;
}

/**
 * Change a live blog's status or kind labels.
 *
 * Each has its own meta key, so saving one cannot undo a change to the other
 * made at the same moment.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $changes     New values for status and labels. Both are optional. Labels
 *                            that are left out stay, and an empty one is removed.
 * @return array The new state.
 */
function gaffr_update_state( $post_id, $liveblog_id, $changes ) {
	$state    = gaffr_get_state( $post_id, $liveblog_id );
	$previous = $state['status'];

	if ( isset( $changes['labels'] ) && is_array( $changes['labels'] ) ) {
		foreach ( $changes['labels'] as $kind => $label ) {
			$kind  = sanitize_key( $kind );
			$label = is_string( $label ) ? mb_substr( sanitize_text_field( $label ), 0, 40 ) : '';
			unset( $state['labels'][ $kind ] );
			if ( '' !== $label ) {
				$state['labels'][ $kind ] = $label;
			}
		}
		update_post_meta( $post_id, '_gaffr_liveblog_labels_' . $liveblog_id, wp_slash( $state['labels'] ) );
	}

	if ( isset( $changes['status'] ) && isset( gaffr_get_statuses()[ $changes['status'] ] ) ) {
		$now             = time();
		$state['status'] = $changes['status'];
		if ( 'live' === $state['status'] && ! $state['started'] ) {
			$state['started'] = $now;
		}
		if ( 'ended' === $state['status'] ) {
			$state['ended'] = 'ended' === $previous && $state['ended'] ? $state['ended'] : $now;
		} else {
			$state['ended'] = 0;
		}
		$state['modified'] = $now;
		update_post_meta( $post_id, '_gaffr_liveblog_' . $liveblog_id, wp_slash( array_diff_key( $state, array( 'labels' => true ) ) ) );
	}

	if ( $previous !== $state['status'] || 'ended' === $state['status'] ) {
		// Page caches purge on this, so a cached copy does not keep saying "Live".
		clean_post_cache( $post_id );
	}

	if ( $previous !== $state['status'] ) {
		/**
		 * Fires after a live blog's status changes.
		 *
		 * @param int    $post_id     ID of the post that contains the block.
		 * @param string $liveblog_id Live blog ID.
		 * @param string $status      New status.
		 * @param string $previous    Previous status.
		 */
		do_action( 'gaffr_liveblog_status_changed', $post_id, $liveblog_id, $state['status'], $previous );
	}

	return $state;
}

/**
 * Clear the post's cache when something changes after the live blog ended.
 *
 * A page printed after the end makes no requests, so nothing else would bring
 * a cached copy up to date.
 *
 * @param array  $saved       The entry or score.
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 */
function gaffr_refresh_ended_page( $saved, $post_id, $liveblog_id ) {
	if ( 'ended' === gaffr_get_state( $post_id, $liveblog_id )['status'] ) {
		clean_post_cache( $post_id );
	}
}
add_action( 'gaffr_entry_saved', 'gaffr_refresh_ended_page', 10, 3 );
add_action( 'gaffr_entry_deleted', 'gaffr_refresh_ended_page', 10, 3 );
add_action( 'gaffr_score_saved', 'gaffr_refresh_ended_page', 10, 3 );

/**
 * Get the values set by hand for the scoreboards that follow a live blog.
 *
 * Everything else on them is counted from the entries. See gaffr_get_match().
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array|null Any of homeScore, awayScore and status, and homeScorers and
 *                    awayScorers as rows with a text. An empty one stands for the
 *                    counted value. Null when none was set.
 */
function gaffr_get_score( $post_id, $liveblog_id ) {
	$score = get_post_meta( $post_id, '_gaffr_liveblog_score_' . $liveblog_id, true );
	return is_array( $score ) ? $score : null;
}

/**
 * Set values by hand for the scoreboards that follow a live blog, or go back to
 * the counted ones.
 *
 * It has its own meta key, so saving it cannot undo a status change made at
 * the same moment.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $score       Values to change. See gaffr_get_score().
 * @return array All values set by hand.
 */
function gaffr_update_score( $post_id, $liveblog_id, $score ) {
	$clean = (array) gaffr_get_score( $post_id, $liveblog_id );
	foreach ( array_intersect( array( 'homeScore', 'awayScore', 'status' ), array_keys( $score ) ) as $key ) {
		$clean[ $key ] = esc_html( mb_substr( gaffr_field( $score, $key ), 0, 40 ) );
	}
	foreach ( array_intersect( array( 'homeScorers', 'awayScorers' ), array_keys( $score ) ) as $key ) {
		$clean[ $key ] = array();
		foreach ( array_slice( gaffr_rows( $score, $key ), 0, 40 ) as $row ) {
			$clean[ $key ][] = array( 'text' => esc_html( mb_substr( gaffr_field( $row, 'text' ), 0, 80 ) ) );
		}
	}
	update_post_meta( $post_id, '_gaffr_liveblog_score_' . $liveblog_id, wp_slash( $clean ) );

	/**
	 * Fires after values are set by hand for the scoreboards that follow a live
	 * blog, not when a goal changes the count.
	 *
	 * @param array  $clean       The values. See gaffr_get_score().
	 * @param int    $post_id     ID of the post that contains the block.
	 * @param string $liveblog_id Live blog ID.
	 */
	do_action( 'gaffr_score_saved', $clean, $post_id, $liveblog_id );

	return $clean;
}

/**
 * Tags allowed in an entry.
 *
 * @return array[]
 */
function gaffr_entry_kses() {
	return array(
		'a'      => array(
			'href'   => true,
			'target' => true,
			'rel'    => true,
		),
		'strong' => array(),
		'b'      => array(),
		'em'     => array(),
		'i'      => array(),
		's'      => array(),
		'code'   => array(),
		'br'     => array(),
	);
}

/**
 * Remove everything from an entry's text but the tags and links it may have.
 *
 * @param string $content Entry text.
 * @return string
 */
function gaffr_kses_entry( $content ) {
	return wp_kses( $content, gaffr_entry_kses(), array( 'http', 'https', 'mailto', 'tel' ) );
}

/**
 * Get a live blog's entries.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $args {
 *     Optional.
 *
 *     @type string $order  "desc" for newest first, "asc" for oldest first.
 *     @type int    $since  Only entries changed since this timestamp, including deleted ones.
 *     @type bool   $pinned Only pinned entries.
 *     @type int    $latest Only this many entries, those that changed last, including deleted ones.
 * }
 * @return array[] Entries. See gaffr_prepare_entry().
 */
function gaffr_get_entries( $post_id, $liveblog_id, $args = array() ) {
	if ( ! $post_id || ! gaffr_is_liveblog_id( $liveblog_id ) ) {
		return array();
	}
	if ( ! empty( $args['since'] ) || ! empty( $args['latest'] ) ) {
		$entries = gaffr_query_entries( $post_id, $liveblog_id, $args );
	} else {
		$lists = (array) wp_cache_get( $post_id, 'gaffr_entries' );
		if ( ! isset( $lists[ $liveblog_id ] ) ) {
			$lists[ $liveblog_id ] = gaffr_query_entries( $post_id, $liveblog_id );
			wp_cache_set( $post_id, $lists, 'gaffr_entries' );
		}
		$entries = $lists[ $liveblog_id ];
	}

	if ( ! empty( $args['pinned'] ) ) {
		$entries = array_values( array_filter( $entries, static fn( $entry ) => $entry['pinned'] ) );
	}
	$text = gaffr_get_number_text( $post_id, $liveblog_id );
	if ( '' !== $text ) {
		$entries = array_map( static fn( $entry ) => $entry + array( 'numberText' => $text ), $entries );
	}
	return isset( $args['order'] ) && 'asc' === $args['order'] ? $entries : array_reverse( $entries );
}

/**
 * Keep the entries of a live blog for the rest of the request only. All that follows
 * it on a page, and all parts of an answer, are made from the same list.
 */
wp_cache_add_non_persistent_groups( 'gaffr_entries' );

/**
 * Forget the entries kept for a request when one of them changes.
 *
 * @param int     $entry_id Entry ID.
 * @param WP_Post $entry    Entry post.
 */
function gaffr_forget_entries( $entry_id, $entry ) {
	if ( 'gaffr_entry' === $entry->post_type ) {
		wp_cache_delete( $entry->post_parent, 'gaffr_entries' );
	}
}
add_action( 'clean_post_cache', 'gaffr_forget_entries', 10, 2 );

/**
 * Read a live blog's entries.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $args        "since" or "latest", see gaffr_get_entries(), or "deleted"
 *                            for this many of those that were deleted last.
 * @return array[] Entries, oldest first.
 */
function gaffr_query_entries( $post_id, $liveblog_id, $args = array() ) {
	$query = array(
		'post_type'              => 'gaffr_entry',
		'post_parent'            => $post_id,
		'post_status'            => 'publish',
		'fields'                 => 'ids',
		'nopaging'               => true,
		'no_found_rows'          => true,
		'ignore_sticky_posts'    => true,
		'update_post_term_cache' => false,
		'orderby'                => 'none',
		// post_parent narrows the query to one post's entries before this runs.
		'meta_query'             => array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_query
			array(
				'key'   => '_gaffr_liveblog',
				'value' => $liveblog_id,
			),
		),
	);

	if ( ! empty( $args['since'] ) ) {
		$after                = max( 0, (int) $args['since'] - GAFFR_CURSOR_OVERLAP );
		$query['post_status'] = array( 'publish', 'trash' );
		$query['date_query']  = array(
			array(
				'column'    => 'post_modified_gmt',
				// WordPress reads a string as local time, and moves it by an hour
				// when that hour is skipped for daylight saving time.
				'after'     => array_combine(
					array( 'year', 'month', 'day', 'hour', 'minute', 'second' ),
					array_map( 'intval', explode( ' ', gmdate( 'Y n j G i s', $after ) ) )
				),
				'inclusive' => true,
			),
		);
	}

	$by_change = static function () {
		global $wpdb;
		return "{$wpdb->posts}.post_modified_gmt DESC, {$wpdb->posts}.ID DESC";
	};
	if ( ! empty( $args['latest'] ) || ! empty( $args['deleted'] ) ) {
		$query['post_status']    = empty( $args['deleted'] ) ? array( 'publish', 'trash' ) : 'trash';
		$query['posts_per_page'] = (int) ( empty( $args['deleted'] ) ? $args['latest'] : $args['deleted'] );
		unset( $query['nopaging'] );
		// WP_Query can only sort by local time. See below.
		add_filter( 'posts_orderby', $by_change );
	}
	$posts = new WP_Query( $query );
	remove_filter( 'posts_orderby', $by_change );

	// See gaffr_read_past_cache().
	if ( ! $posts->get( 'cache_results' ) ) {
		wp_cache_delete_multiple( $posts->posts, 'posts' );
		wp_cache_delete_multiple( $posts->posts, 'post_meta' );
	}
	_prime_post_caches( $posts->posts, false, true );

	$entries = array_map( 'gaffr_prepare_entry', array_filter( array_map( 'get_post', $posts->posts ) ) );
	$images  = array_filter( array_unique( array_column( $entries, 'image' ) ) );
	if ( $images ) {
		_prime_post_caches( $images, false, true );
	}

	// Not in the query, which can only sort by local time: that runs through
	// the same hour twice when daylight saving time ends.
	usort(
		$entries,
		static function ( $a, $b ) {
			return array( $a['date'], $a['id'] ) <=> array( $b['date'], $b['id'] );
		}
	);
	return $entries;
}

/**
 * Get the IDs of every published entry of a live blog.
 *
 * Changes since a cursor cannot tell a page about an entry that was deleted for
 * good, or added by an import. Pages compare their entries with this list.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return int[]
 */
function gaffr_get_entry_ids( $post_id, $liveblog_id ) {
	$lists = wp_cache_get( $post_id, 'gaffr_entries' );
	if ( isset( $lists[ $liveblog_id ] ) ) {
		$ids = array_column( $lists[ $liveblog_id ], 'id' );
		sort( $ids );
		return $ids;
	}
	return array_map(
		'intval',
		get_posts(
			array(
				'post_type'   => 'gaffr_entry',
				'post_parent' => $post_id,
				'post_status' => 'publish',
				'fields'      => 'ids',
				'numberposts' => -1,
				'orderby'     => 'ID',
				'order'       => 'ASC',
				'meta_key'    => '_gaffr_liveblog', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
				'meta_value'  => $liveblog_id, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
			)
		)
	);
}

/**
 * Get when anything in a live blog last changed: an entry added, edited or
 * deleted, or the status.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return int Unix timestamp, or 0.
 */
function gaffr_get_cursor( $post_id, $liveblog_id ) {
	$posts = get_posts(
		array(
			'post_type'              => 'gaffr_entry',
			'post_parent'            => $post_id,
			'post_status'            => array( 'publish', 'trash' ),
			'numberposts'            => 1,
			'orderby'                => 'modified',
			'update_post_term_cache' => false,
			'meta_key'               => '_gaffr_liveblog', // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key
			'meta_value'             => $liveblog_id, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_value
		)
	);
	$state = gaffr_get_state( $post_id, $liveblog_id );
	return max( (int) $state['modified'], $posts ? (int) get_post_modified_time( 'U', true, $posts[0] ) : 0 );
}

/**
 * Turn an entry post into plain data.
 *
 * @param WP_Post $post Entry post.
 * @return array
 */
function gaffr_prepare_entry( $post ) {
	$points = get_post_meta( $post->ID, '_gaffr_points', true );
	$entry  = array(
		'id'        => (int) $post->ID,
		'minute'    => (string) get_post_meta( $post->ID, '_gaffr_minute', true ),
		'kind'      => (string) get_post_meta( $post->ID, '_gaffr_kind', true ),
		'content'   => (string) $post->post_content,
		'image'     => (int) get_post_meta( $post->ID, '_gaffr_image', true ),
		'pinned'    => '1' === get_post_meta( $post->ID, '_gaffr_pinned', true ),
		'team'      => (string) get_post_meta( $post->ID, '_gaffr_team', true ),
		'player'    => (string) get_post_meta( $post->ID, '_gaffr_player', true ),
		'playerOff' => (string) get_post_meta( $post->ID, '_gaffr_player_off', true ),
		'value'     => (string) get_post_meta( $post->ID, '_gaffr_value', true ),
		'points'    => is_numeric( $points ) ? (int) $points : null,
		'date'      => (int) get_post_time( 'U', true, $post ),
		'modified'  => (int) get_post_modified_time( 'U', true, $post ),
		'deleted'   => 'trash' === $post->post_status,
	);

	$entry['version'] = substr( md5( wp_json_encode( array( $entry['minute'], $entry['kind'], $entry['content'], $entry['image'], $entry['pinned'], $entry['team'], $entry['player'], $entry['playerOff'], $entry['date'], ...array_filter( array( $entry['value'] ), 'strlen' ) ) ) ), 0, 10 );
	return $entry;
}

/**
 * Get the text of an entry: what was written, or else the players.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string HTML.
 */
function gaffr_entry_text( $entry ) {
	return '' === $entry['content'] ? esc_html( gaffr_describe_players( $entry ) ) : gaffr_kses_entry( $entry['content'] );
}

/**
 * Get one entry of a live blog.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param int    $entry_id    Entry ID.
 * @return WP_Post|null
 */
function gaffr_get_entry_post( $post_id, $liveblog_id, $entry_id ) {
	$post = get_post( $entry_id );
	if (
		! $post
		|| 'gaffr_entry' !== $post->post_type
		|| (int) $post->post_parent !== (int) $post_id
		|| get_post_meta( $post->ID, '_gaffr_liveblog', true ) !== $liveblog_id
	) {
		return null;
	}
	return $post;
}

/**
 * Clean the name of a player, or of what an entry is about.
 *
 * @param mixed $name Name.
 * @return string
 */
function gaffr_clean_name( $name ) {
	return mb_substr( sanitize_text_field( $name ), 0, 80 );
}

/**
 * Create an entry, or update one.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $data        Any of minute, kind, content, image, pinned, team
 *                            ("home" or "away"), player, playerOff, value and date (a
 *                            Unix timestamp).
 * @param int    $entry_id    Entry to update. A new one is created without it.
 * @return array|WP_Error The saved entry.
 */
function gaffr_save_entry( $post_id, $liveblog_id, $data, $entry_id = 0 ) {
	$current = array(
		'minute'    => '',
		'kind'      => '',
		'content'   => '',
		'image'     => 0,
		'pinned'    => false,
		'team'      => '',
		'player'    => '',
		'playerOff' => '',
		'value'     => '',
	);
	if ( $entry_id ) {
		$existing = gaffr_get_entry_post( $post_id, $liveblog_id, $entry_id );
		if ( ! $existing ) {
			return new WP_Error( 'gaffr_entry_not_found', __( 'This entry does not exist.', 'gaffr' ), array( 'status' => 404 ) );
		}
		$existing     = gaffr_prepare_entry( $existing );
		$current      = array_intersect_key( $existing, $current );
		$current_date = $existing['date'];
		$saved_points = $existing['points'];
	}

	$data    = wp_parse_args( $data, $current );
	$minute  = mb_substr( sanitize_text_field( $data['minute'] ), 0, 20 );
	$kinds   = gaffr_get_kinds();
	$is_same = '' !== $current['kind'] && $data['kind'] === $current['kind'];
	// The plugin that added the kind can be turned off for now. The entry keeps all it has.
	$kind    = $is_same || isset( $kinds[ $data['kind'] ] ) ? $data['kind'] : '';
	$is_side = ! empty( $kinds[ $kind ]['team'] ) || ! empty( $kinds[ $kind ]['player'] ) || ( $is_same && '' !== $current['team'] . $current['player'] . $current['playerOff'] );
	$known   = gaffr_find_kind( $kind );
	$points  = '' === $kind || $known ? (int) ( $known['points'] ?? 0 ) : '';
	$points  = $is_same && isset( $saved_points ) ? $saved_points : $points;
	$team    = $is_side && empty( $kinds[ $kind ]['player'] ) && in_array( $data['team'], array( 'home', 'away' ), true ) ? $data['team'] : '';
	$player  = $is_side ? gaffr_clean_name( $data['player'] ) : '';
	$player  = 'goal' === $kind ? gaffr_store_own_goal( $player ) : $player;
	$off     = 'substitution' === $kind ? gaffr_clean_name( $data['playerOff'] ) : '';
	$value   = ! empty( $kinds[ $kind ]['value'] ) || ( $is_same && '' !== $current['value'] ) ? gaffr_clean_name( $data['value'] ) : '';
	$image   = absint( $data['image'] );
	$content = trim( gaffr_kses_entry( $data['content'] ) );
	$text    = trim( wp_strip_all_tags( str_replace( '<br', ' <br', $content ) ) );

	if ( $image && ! wp_attachment_is_image( $image ) ) {
		$image = 0;
	}
	if ( '' === $text && ! $image && '' === $kind ) {
		return new WP_Error( 'gaffr_entry_empty', __( 'Write something, or pick a type or an image, before you publish.', 'gaffr' ), array( 'status' => 400 ) );
	}
	if ( '' === $text ) {
		$content = '';
	}

	$post = array(
		'post_type'      => 'gaffr_entry',
		'post_status'    => 'publish',
		'post_parent'    => $post_id,
		'post_title'     => wp_html_excerpt( trim( $minute . ' ' . ( '' === $text ? trim( gaffr_kind_label( $kind ) . ' ' . $player ) : $text ) ), 80 ),
		'post_content'   => $content,
		'comment_status' => 'closed',
		'ping_status'    => 'closed',
		'meta_input'     => array(
			'_gaffr_liveblog'   => $liveblog_id,
			'_gaffr_minute'     => $minute,
			'_gaffr_kind'       => $kind,
			'_gaffr_image'      => $image,
			'_gaffr_pinned'     => $data['pinned'] ? '1' : '',
			'_gaffr_team'       => $team,
			'_gaffr_player'     => $player,
			'_gaffr_player_off' => $off,
			'_gaffr_value'      => $value,
			'_gaffr_points'     => $points,
		),
	);
	if ( '' === $post['post_title'] ) {
		$post['post_title'] = __( 'Live blog entry', 'gaffr' );
	}

	if ( $entry_id ) {
		$post['ID'] = $entry_id;
		if ( ! empty( $data['date'] ) && (int) $data['date'] !== $current_date ) {
			// Not in the future, or WordPress would wait with the entry until then.
			$post['post_date_gmt'] = gmdate( 'Y-m-d H:i:s', min( time(), (int) $data['date'] ) );
			$post['post_date']     = get_date_from_gmt( $post['post_date_gmt'] );
			$post['edit_date']     = true;
		}
		$saved = wp_update_post( wp_slash( $post ), true );
	} else {
		$post['post_date_gmt'] = gmdate( 'Y-m-d H:i:s', empty( $data['date'] ) ? time() : min( time(), (int) $data['date'] ) );
		$post['post_date']     = get_date_from_gmt( $post['post_date_gmt'] );
		$saved                 = wp_insert_post( wp_slash( $post ), true );
		if ( ! empty( $data['date'] ) && ! is_wp_error( $saved ) ) {
			// A new post with a past date also gets a past modified date, and
			// open pages would never learn about it.
			$saved = wp_update_post( array( 'ID' => $saved ), true );
		}
	}
	if ( is_wp_error( $saved ) ) {
		return $saved;
	}

	$entry = gaffr_prepare_entry( get_post( $saved ) );

	/**
	 * Fires after a live blog entry is published, edited or restored.
	 *
	 * @param array  $entry       The entry. See gaffr_prepare_entry().
	 * @param int    $post_id     ID of the post that contains the block.
	 * @param string $liveblog_id Live blog ID.
	 * @param bool   $is_new      Whether the entry was just created.
	 */
	do_action( 'gaffr_entry_saved', $entry, $post_id, $liveblog_id, ! $entry_id );

	return $entry;
}

/**
 * Delete an entry, or bring a deleted one back.
 *
 * A deleted entry is kept in the trash, so that open pages learn about it and
 * the editor can undo. WordPress empties the trash after 30 days.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param int    $entry_id    Entry ID.
 * @param bool   $deleted     Whether the entry should be deleted.
 * @return array|WP_Error The entry.
 */
function gaffr_set_entry_deleted( $post_id, $liveblog_id, $entry_id, $deleted ) {
	$post = gaffr_get_entry_post( $post_id, $liveblog_id, $entry_id );
	if ( ! $post ) {
		return new WP_Error( 'gaffr_entry_not_found', __( 'This entry does not exist.', 'gaffr' ), array( 'status' => 404 ) );
	}

	if ( $deleted ) {
		update_post_meta( $entry_id, '_wp_trash_meta_status', 'publish' );
		update_post_meta( $entry_id, '_wp_trash_meta_time', time() );
	} else {
		delete_post_meta( $entry_id, '_wp_trash_meta_status' );
		delete_post_meta( $entry_id, '_wp_trash_meta_time' );
	}

	// wp_trash_post() deletes for good when EMPTY_TRASH_DAYS is 0.
	$saved = wp_update_post(
		array(
			'ID'          => $entry_id,
			'post_status' => $deleted ? 'trash' : 'publish',
		),
		true
	);
	if ( is_wp_error( $saved ) ) {
		return $saved;
	}

	$entry = gaffr_prepare_entry( get_post( $entry_id ) );
	if ( $deleted ) {
		/**
		 * Fires after a live blog entry is deleted.
		 *
		 * @param array  $entry       The entry. See gaffr_prepare_entry().
		 * @param int    $post_id     ID of the post that contains the block.
		 * @param string $liveblog_id Live blog ID.
		 */
		do_action( 'gaffr_entry_deleted', $entry, $post_id, $liveblog_id );
	} else {
		/** This action is documented in includes/entries.php */
		do_action( 'gaffr_entry_saved', $entry, $post_id, $liveblog_id, false );
	}
	return $entry;
}

/**
 * Delete a post's entries when the post is deleted for good.
 *
 * @param int     $post_id Post ID.
 * @param WP_Post $post    Post object.
 */
function gaffr_delete_entries_with_parent( $post_id, $post ) {
	if ( 'gaffr_entry' === $post->post_type || 'revision' === $post->post_type ) {
		return;
	}
	$entries = get_posts(
		array(
			'post_type'   => 'gaffr_entry',
			'post_parent' => $post_id,
			'post_status' => array( 'publish', 'trash' ),
			'fields'      => 'ids',
			'numberposts' => -1,
		)
	);

	$is_hooked = remove_action( 'deleted_post', 'gaffr_raise_revision_for_entry' );
	foreach ( $entries as $entry_id ) {
		wp_delete_post( $entry_id, true );
	}
	if ( $is_hooked ) {
		add_action( 'deleted_post', 'gaffr_raise_revision_for_entry', 10, 2 );
	}
}
add_action( 'before_delete_post', 'gaffr_delete_entries_with_parent', 10, 2 );

/**
 * Check whether anyone may read a live blog's entries: the post must be
 * published without a password, and its saved content must contain the block.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return bool
 */
function gaffr_is_liveblog_public( $post_id, $liveblog_id ) {
	$post   = get_post( $post_id );
	$public = $post
		&& gaffr_is_liveblog_id( $liveblog_id )
		&& '' === $post->post_password
		&& is_post_publicly_viewable( $post )
		&& in_array( $liveblog_id, gaffr_get_liveblog_ids( $post->post_content ), true );

	/**
	 * Filters whether anyone may read a live blog's entries.
	 *
	 * Return true only when every visitor can open the page itself.
	 *
	 * @param bool   $public      Whether the entries are public.
	 * @param int    $post_id     ID of the post that contains the block.
	 * @param string $liveblog_id Live blog ID.
	 */
	return (bool) apply_filters( 'gaffr_liveblog_is_public', (bool) $public, $post_id, $liveblog_id );
}
