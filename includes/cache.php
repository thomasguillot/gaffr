<?php
/**
 * Keeps the answers to readers' polls, so that asking again costs next to nothing.
 *
 * Every change to a live blog raises a revision that is kept with its post. An
 * answer is stored with the revision it was made from, and is made again once
 * the two differ. Two live blogs in a post share a revision.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Post meta key of the revision. Two underscores, because what follows the
 * first can be a live blog ID, which has none.
 */
define( 'GAFFR_REVISION_KEY', '_gaffr_liveblog__revision' );

/**
 * Seconds until a stored revision is read from the database again. Limits how
 * long two changes in the same instant can leave the older one stored.
 */
define( 'GAFFR_REVISION_LIFETIME', 10 );

/**
 * Seconds until a stored answer is made again without a change. Covers what
 * raises no revision, such as an image's alt text, and a database replica that
 * was behind when the answer was made.
 */
define( 'GAFFR_UPDATES_LIFETIME', MINUTE_IN_SECONDS );

/**
 * Seconds that a stored answer is kept. Longer than it counts as up to date, so
 * that there is one to give out while a single request makes the next.
 */
define( 'GAFFR_UPDATES_EXPIRY', 5 * MINUTE_IN_SECONDS );

/**
 * Get the revision of a post's live blogs.
 *
 * @param int $post_id ID of the post that contains the block.
 * @return int Grows with every change. 0 before the first one.
 */
function gaffr_get_revision( $post_id ) {
	$revision = wp_cache_get( $post_id, 'gaffr_revisions' );
	if ( false === $revision ) {
		$revision = gaffr_read_revision( $post_id );
		// Not wp_cache_set(): a change made since the read has stored a newer one.
		wp_cache_add( $post_id, $revision, 'gaffr_revisions', GAFFR_REVISION_LIFETIME );
	}
	return (int) $revision;
}

/**
 * Read a revision from the database, past the post meta cache.
 *
 * @param int $post_id Post ID.
 * @return int
 */
function gaffr_read_revision( $post_id ) {
	global $wpdb;
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery
	return (int) $wpdb->get_var( $wpdb->prepare( "SELECT meta_value FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key = %s ORDER BY meta_id LIMIT 1", $post_id, GAFFR_REVISION_KEY ) );
}

/**
 * Raise the revision of a post's live blogs, after a change was saved.
 *
 * @param int $post_id ID of the post that contains the block.
 */
function gaffr_raise_revision( $post_id ) {
	global $wpdb;

	// In one statement, or two editors who publish at once could both arrive at
	// the same revision, and the second entry would stay hidden behind it.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$raised = $wpdb->query( $wpdb->prepare( "UPDATE {$wpdb->postmeta} SET meta_value = meta_value + 1 WHERE post_id = %d AND meta_key = %s", $post_id, GAFFR_REVISION_KEY ) );
	if ( $raised ) {
		wp_cache_delete( $post_id, 'post_meta' );
	} else {
		// The time, so that a revision that was lost does not start over below
		// the one that open pages have.
		add_post_meta( $post_id, GAFFR_REVISION_KEY, time(), true );
	}
	wp_cache_set( $post_id, gaffr_read_revision( $post_id ), 'gaffr_revisions', GAFFR_REVISION_LIFETIME );
	gaffr_announce_updates( $post_id );
}

/**
 * Tell hosts that what a cache has for a post's live blogs, or for a competition, is out of
 * date.
 *
 * @param int         $post_id   ID of the post that contains the block, or of the competition.
 * @param string|null $post_type Its type, for one that is deleted already.
 */
function gaffr_announce_updates( $post_id, $post_type = null ) {
	if ( 'gaffr_competition' === ( $post_type ?? get_post_type( $post_id ) ) ) {
		/**
		 * Fires when the scores or the table of a competition have changed. For hosts that
		 * purge a CDN, or the pages that show them.
		 *
		 * @param int    $competition_id ID of the competition.
		 * @param string $url            Address that the updates URL of it starts with.
		 */
		do_action( 'gaffr_competition_changed', $post_id, rest_url( 'gaffr/v1/competitions/' . $post_id . '/' ) );
		return;
	}
	/**
	 * Fires when the answers of the updates route have changed, and when a post
	 * with a live blog was unpublished, given a password, edited or deleted. For
	 * hosts that purge a CDN.
	 *
	 * @param int    $post_id ID of the post that contains the block.
	 * @param string $url     Address that the updates URLs of the post start with.
	 */
	do_action( 'gaffr_updates_changed', $post_id, rest_url( 'gaffr/v1/liveblogs/' . $post_id . '/' ) );
}

/**
 * Raise the revision when an entry is saved or deleted.
 *
 * @param int     $entry_id Entry ID.
 * @param WP_Post $entry    Entry post.
 */
function gaffr_raise_revision_for_entry( $entry_id, $entry ) {
	if ( 'gaffr_entry' === $entry->post_type && $entry->post_parent ) {
		gaffr_raise_revision( (int) $entry->post_parent );
	}
}
add_action( 'save_post_gaffr_entry', 'gaffr_raise_revision_for_entry', 10, 2 );
add_action( 'deleted_post', 'gaffr_raise_revision_for_entry', 10, 2 );

/**
 * Raise the revision when the status, the score or the kind labels are saved.
 *
 * @param int    $meta_id  Meta ID.
 * @param int    $post_id  Post ID.
 * @param string $meta_key Meta key.
 */
function gaffr_raise_revision_for_meta( $meta_id, $post_id, $meta_key ) {
	if ( 0 === strpos( $meta_key, '_gaffr_liveblog_' ) && GAFFR_REVISION_KEY !== $meta_key ) {
		gaffr_raise_revision( (int) $post_id );
	}
}
add_action( 'added_post_meta', 'gaffr_raise_revision_for_meta', 10, 3 );
add_action( 'updated_post_meta', 'gaffr_raise_revision_for_meta', 10, 3 );

/**
 * Raise the revision when the post opens or closes to the public, or when its
 * content changes, because the block may be gone.
 *
 * The updates route checks both itself on every request. This is for caches in
 * front of the site.
 *
 * @param int     $post_id Post ID.
 * @param WP_Post $after   Post after the change.
 * @param WP_Post $before  Post before the change.
 */
function gaffr_raise_revision_for_visibility( $post_id, $after, $before ) {
	if ( 'gaffr_competition' === $after->post_type ) {
		// See gaffr_refresh_competition().
		return;
	}
	$fields = array( 'post_status', 'post_password', 'post_content' );
	foreach ( $fields as $field ) {
		if ( $after->$field !== $before->$field && metadata_exists( 'post', $post_id, GAFFR_REVISION_KEY ) ) {
			gaffr_raise_revision( $post_id );
			return;
		}
	}
}
add_action( 'post_updated', 'gaffr_raise_revision_for_visibility', 10, 3 );

/**
 * Tell hosts once when a post with a live blog has been deleted for good.
 *
 * Not before it is gone, or a cache could fetch the answer again in between.
 *
 * @param int $post_id Post ID.
 */
function gaffr_announce_deletion( $post_id ) {
	if ( ! metadata_exists( 'post', $post_id, GAFFR_REVISION_KEY ) ) {
		return;
	}
	$post_type = (string) get_post_type( $post_id );
	$announce  = static function ( $deleted_id ) use ( &$announce, $post_id, $post_type ) {
		if ( (int) $deleted_id === (int) $post_id ) {
			remove_action( 'after_delete_post', $announce );
			gaffr_announce_updates( (int) $post_id, $post_type );
		}
	};
	add_action( 'after_delete_post', $announce );
}
add_action( 'before_delete_post', 'gaffr_announce_deletion' );

/**
 * Run a function that reads live blogs from the database, not from the caches.
 *
 * WordPress keeps the result of a query until some post changes. One that came
 * from a database replica that was behind would be read again every time.
 *
 * @param int      $post_id  ID of the post that contains the block.
 * @param callable $callback Function.
 * @param array    $args     Its arguments.
 * @return mixed What the function returns.
 */
function gaffr_read_past_cache( $post_id, $callback, $args ) {
	$skip_cache = static function ( $query ) {
		if ( in_array( $query->get( 'post_type' ), array( 'gaffr_entry', 'gaffr_match' ), true ) ) {
			$query->set( 'cache_results', false );
		}
	};
	wp_cache_delete( $post_id, 'post_meta' );
	wp_cache_delete( $post_id, 'gaffr_entries' );
	wp_cache_delete( $post_id, 'gaffr_matches' );
	add_action( 'pre_get_posts', $skip_cache );
	$result = call_user_func_array( $callback, $args );
	remove_action( 'pre_get_posts', $skip_cache );
	return $result;
}

/**
 * Get an answer for readers' pages, stored or new.
 *
 * Check that the live blog is public first.
 *
 * @param int      $post_id     ID of the post that contains the block.
 * @param string   $liveblog_id Live blog ID.
 * @param array    $options     See gaffr_build_updates().
 * @param int|null $since       See gaffr_build_updates().
 * @return array {
 *     @type int    $revision Revision it was made from.
 *     @type int    $due      When it has to be made again, as a Unix timestamp. 0 when it was not stored.
 *     @type string $etag     Changes with the data.
 *     @type array  $data     See gaffr_build_updates().
 *     @type bool   $is_stale Whether another request is making a newer one.
 * }
 */
function gaffr_get_updates( $post_id, $liveblog_id, $options, $since = null ) {
	// Anyone can make up cursors, and each answer can hold the whole live blog.
	if ( $since ) {
		$data = gaffr_build_updates( $post_id, $liveblog_id, gaffr_get_revision( $post_id ), $options, $since );
		return array(
			'revision' => $data['revision'],
			'due'      => 0,
			'etag'     => md5( wp_json_encode( $data ) ),
			'data'     => $data,
			'is_stale' => false,
		);
	}

	// Before the entries are read. The other way around, a change in between
	// would be missing from an answer that is stored as up to date.
	$revision = gaffr_get_revision( $post_id );
	return gaffr_get_answer(
		$revision,
		// The text of entries goes through filters that can look at who is signed in.
		array( $post_id, $liveblog_id, $options, $since, gaffr_get_kinds(), array_keys( gaffr_get_followers() ), get_current_user_id() ),
		static fn() => gaffr_read_past_cache( $post_id, 'gaffr_build_updates', array( $post_id, $liveblog_id, $revision, $options, $since ) ),
		null === $since
	);
}

/**
 * Get a stored answer, or make a new one.
 *
 * @param int      $revision Revision that it has to be made from.
 * @param array    $context  What it depends on, besides the settings of the site.
 * @param callable $make     Makes the data.
 * @param bool     $is_main  Whether everyone asks for this one.
 * @return array See gaffr_get_updates().
 */
function gaffr_get_answer( $revision, $context, $make, $is_main = true ) {
	$context = array_merge( $context, array( get_locale(), determine_locale(), get_stylesheet(), home_url(), get_option( 'time_format' ), wp_timezone_string() ) );
	$key     = 'gaffr_updates_' . md5( wp_json_encode( $context ) );

	// Only the answer that everyone asks for is worth a place in the database
	// when there is no object cache.
	$stored = $is_main ? get_transient( $key ) : wp_cache_get( $key, 'gaffr_updates' );
	if ( is_array( $stored ) && $stored['revision'] === $revision && $stored['due'] > time() ) {
		return $stored + array( 'is_stale' => false );
	}

	$has_lock = wp_cache_add( $key, 1, 'gaffr_locks', 10 );
	if ( ! $has_lock && is_array( $stored ) ) {
		return $stored + array( 'is_stale' => true );
	}

	$data   = $make();
	$answer = array(
		'revision' => $revision,
		'due'      => time() + GAFFR_UPDATES_LIFETIME,
		'etag'     => md5( wp_json_encode( $data ) ),
		'data'     => $data,
	);
	if ( $is_main ) {
		set_transient( $key, $answer, GAFFR_UPDATES_EXPIRY );
	} else {
		wp_cache_set( $key, $answer, 'gaffr_updates', GAFFR_UPDATES_EXPIRY );
	}
	if ( $has_lock ) {
		wp_cache_delete( $key, 'gaffr_locks' );
	}
	return $answer + array( 'is_stale' => false );
}
