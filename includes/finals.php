<?php
/**
 * What a block that follows a live blog had when it was put into the post after the end.
 *
 * After the end, entries from before that no longer change it by themselves. When one of them
 * is corrected, the block is worked out again from where it started, and the editor is asked.
 * When the live blog goes on again, all of them count again.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get the meta key of what is remembered for a block.
 *
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @return string
 */
function gaffr_get_finals_key( $liveblog_id, $name ) {
	return '_gaffr_liveblog_finals_' . $liveblog_id . '_' . $name;
}

/**
 * Get what is remembered for the block as it is in the post.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @param array  $attributes  Attributes that the block has in the post.
 * @return array|null {
 *     @type array  $attributes Attributes before any entry.
 *     @type int[]  $since      Time and highest ID of an entry that they are from.
 *     @type int    $time       When the block was put into the post.
 *     @type int    $until      Until when the entries were last compared.
 *     @type string $result     What they made of the attributes then.
 *     @type string $final      What was put into the post.
 *     @type bool   $is_edited  Whether that had changes by hand.
 *     @type bool   $is_chosen  Whether an editor has kept it over a correction.
 *     @type bool   $is_resumed Whether the live blog has gone on since, without either.
 * }
 */
function gaffr_get_final( $post_id, $liveblog_id, $name, $attributes ) {
	$finals = get_post_meta( $post_id, gaffr_get_finals_key( $liveblog_id, $name ), true );
	return is_array( $finals ) ? $finals[ (int) ( $attributes['followsSince'] ?? 0 ) ] ?? null : null;
}

/**
 * Get attributes in a form that can be compared, whoever saved them.
 *
 * @param array  $attributes Attributes.
 * @param string $name       Block name.
 * @return string
 */
function gaffr_hash_fields( $attributes, $name ) {
	$sort = static function ( $value ) use ( &$sort ) {
		if ( is_array( $value ) && ! array_is_list( $value ) ) {
			ksort( $value );
		}
		return is_array( $value ) ? array_map( $sort, $value ) : $value;
	};
	return md5( html_entity_decode( (string) wp_json_encode( $sort( array_intersect_key( $attributes, array_flip( gaffr_get_followers()[ $name ]['fields'] ) ) ) ), ENT_QUOTES ) );
}

/**
 * Apply the entries of a span of time to attributes.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @param array  $attributes  Attributes.
 * @param int[]  $from        Time and highest ID of an entry that they are from.
 * @param int[]  $until       Time and ID of the last entry that counts.
 * @return array|null Attributes, or null when the function of the plugin failed.
 */
function gaffr_follow_until( $post_id, $liveblog_id, $name, $attributes, $from, $until = array( PHP_INT_MAX, 0 ) ) {
	$entries = array_filter(
		gaffr_get_entries( $post_id, $liveblog_id, array( 'order' => 'asc' ) ),
		static fn( $entry ) => array( $entry['date'], $entry['id'] ) > $from && array( $entry['date'], $entry['id'] ) <= $until
	);
	return gaffr_apply( $name, $attributes, array_values( $entries ), gaffr_get_live_state( $post_id, $liveblog_id ) )['attributes'] ?? null;
}

/**
 * Get what corrected entries would make of a block that is in the post.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @param array  $attributes  Attributes that the block has in the post.
 * @param array  $state       See gaffr_follow().
 * @return array|null "attributes", and whether they would replace changes by hand, as
 *                    "isEdited". Null when nothing would change.
 */
function gaffr_get_correction( $post_id, $liveblog_id, $name, $attributes, $state ) {
	$final = gaffr_get_final( $post_id, $liveblog_id, $name, $attributes );
	if ( ! $final ) {
		return null;
	}
	$then = gaffr_follow_until( $post_id, $liveblog_id, $name, $final['attributes'], $final['since'], array( $final['until'], PHP_INT_MAX ) );
	if ( ! $then || gaffr_hash_fields( $then, $name ) === $final['result'] ) {
		return null;
	}
	$now = gaffr_follow_until( $post_id, $liveblog_id, $name, $final['attributes'], $final['since'] );
	if ( ! $now || gaffr_hash_fields( $now, $name ) === gaffr_hash_fields( $state['attributes'], $name ) ) {
		return null;
	}
	return array(
		'attributes' => (object) array_intersect_key( $now, array_flip( gaffr_get_followers()[ $name ]['fields'] ) ),
		'isEdited'   => $final['is_edited'] || gaffr_hash_fields( $state['before'], $name ) !== $final['final'],
	);
}

/**
 * Remember what a block starts from, when it is put into the post after the end or when
 * the editor has answered the question about a correction.
 *
 * Nothing changes for readers.
 *
 * @param int      $post_id     ID of the post that contains the block.
 * @param string   $liveblog_id Live blog ID.
 * @param string   $name        Block name.
 * @param string   $answer      "update" or "keep" a correction, or empty for neither.
 * @param int|null $time        Until when entries are in the attributes. The last second by
 *                              default: the one that it is now can still have more.
 * @return array|WP_Error "attributes" and "followsSince" for the block in the post.
 */
function gaffr_remember_final( $post_id, $liveblog_id, $name, $answer = '', $time = null ) {
	$followers  = gaffr_get_followers();
	$attributes = isset( $followers[ $name ] ) ? gaffr_find_block_follower( (string) get_post_field( 'post_content', $post_id ), $liveblog_id, $name ) : null;
	if ( null === $attributes ) {
		return new WP_Error( 'gaffr_no_follower', __( 'No block in the saved post follows this live blog. Save the post first.', 'gaffr' ), array( 'status' => 400 ) );
	}
	$failure = new WP_Error( 'gaffr_follower_failed', __( 'This did not work, because of an error in the plugin of the block.', 'gaffr' ), array( 'status' => 500 ) );
	if ( null === $time ) {
		$entries = gaffr_get_entries( $post_id, $liveblog_id );
		$update  = gaffr_get_follower_update( $post_id, $liveblog_id, $name );
		if ( max( $entries ? $entries[0]['date'] : 0, $update ? $update['time'] : 0 ) >= time() ) {
			// What came in this second belongs to it, and the second has to be over.
			sleep( 1 );
		}
		$time = time() - 1;
	}
	$state   = gaffr_follow( $post_id, $liveblog_id, $name, $attributes );
	$before  = gaffr_get_final( $post_id, $liveblog_id, $name, $attributes );
	$final   = $before ?? array(
		'attributes' => $state['base'],
		'since'      => $state['from'],
		'is_edited'  => false,
		'is_chosen'  => false,
	);
	$is_open = $before && '' === $answer && gaffr_get_correction( $post_id, $liveblog_id, $name, $attributes, $state );
	if ( 'keep' === $answer && $before ) {
		$time = $before['time'];
	}

	if ( ! $is_open ) {
		$result = gaffr_follow_until( $post_id, $liveblog_id, $name, $final['attributes'], $final['since'], array( $time, PHP_INT_MAX ) );
		if ( null === $result ) {
			return $failure;
		}
		$final['until']  = $time;
		$final['result'] = gaffr_hash_fields( $result, $name );
	}
	if ( 'keep' === $answer ) {
		$kept               = $state['before'];
		$final['is_chosen'] = true;
	} else {
		$is_updated = 'update' === $answer;
		$kept       = $is_updated ? $result : gaffr_follow_until( $post_id, $liveblog_id, $name, $state['base'], $state['from'], array( $time, PHP_INT_MAX ) );
		if ( null === $kept ) {
			return $failure;
		}
		$final['is_chosen'] = ! $is_updated && $final['is_chosen'];
		$final['is_edited'] = ! $is_updated && $before && ( $before['is_edited'] || gaffr_hash_fields( $state['before'], $name ) !== $before['final'] );
		$final['final']     = gaffr_hash_fields( $kept, $name );
	}
	$final['time']       = $time;
	$final['is_resumed'] = 'keep' !== $answer && 'ended' !== gaffr_get_state( $post_id, $liveblog_id )['status'];

	// The post has an earlier one until it is saved, and somebody else can save another.
	$key             = gaffr_get_finals_key( $liveblog_id, $name );
	$finals          = array_filter( (array) get_post_meta( $post_id, $key, true ), 'is_array' );
	$finals[ $time ] = $final;
	ksort( $finals );
	$written = (int) ( $attributes['followsSince'] ?? 0 );
	update_post_meta( $post_id, wp_slash( $key ), wp_slash( array_slice( $finals, -5, null, true ) + array_intersect_key( $finals, array( $written => true ) ) ) );
	return array(
		'attributes'   => (object) array_intersect_key( $kept, array_flip( $followers[ $name ]['fields'] ) ),
		'followsSince' => $time,
	);
}

/**
 * Let all entries count again when a live blog that had ended goes on.
 *
 * It stays so after the next end, until the block is put into the post again.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $status      New status.
 * @param string $previous    Previous status.
 */
function gaffr_resume_finals( $post_id, $liveblog_id, $status, $previous ) {
	if ( 'ended' !== $previous ) {
		return;
	}
	foreach ( array_keys( gaffr_get_followers() ) as $name ) {
		$key    = gaffr_get_finals_key( $liveblog_id, $name );
		$finals = array_filter( (array) get_post_meta( $post_id, $key, true ), 'is_array' );
		foreach ( $finals as $time => $final ) {
			$finals[ $time ]['is_resumed'] = ! $final['is_edited'] && ! $final['is_chosen'];
		}
		if ( $finals ) {
			update_post_meta( $post_id, wp_slash( $key ), wp_slash( $finals ) );
		}
	}
}
add_action( 'gaffr_liveblog_status_changed', 'gaffr_resume_finals', 10, 4 );
