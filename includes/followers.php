<?php
/**
 * Blocks of other plugins that follow a live blog, such as the results of a race.
 *
 * Gaffr finds the block in the post, and the plugin says what the entries change in it.
 * The state is worked out each time and never stored, so that a correction or a deletion
 * needs nothing more.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get the blocks of other plugins that can follow a live blog.
 *
 * @return array[] {
 *     Keyed by block name.
 *
 *     @type callable      $follow   Applies entries to the attributes.
 *     @type string[]      $fields   Attributes that can be updated without saving the post.
 *     @type callable|null $players  Lists whom or what an entry can be about.
 * }
 */
function gaffr_get_followers() {
	if ( ! has_filter( 'gaffr_followers' ) ) {
		return array();
	}

	/**
	 * Filters the blocks of other plugins that follow a live blog.
	 *
	 * Such a block is dynamic, has no inner blocks, and has the attributes "source", which is
	 * empty, "manual" or "liveblog", "liveblogId", both strings and empty by default, and
	 * "followsSince", a number that is 0 by default: entries until that time do not count. In
	 * a post with a live blog, the first block that has "liveblog" follows it, or else the
	 * first with an empty source. Its render callback gets the attributes as the entries have
	 * changed them, also for pages that are open. There an element with "data-gaffr-key", such
	 * as a row of a table, is moved when its place changes, and IDs stay as they were. Each
	 * key is there once in a block.
	 *
	 * When a function fails or returns something else than an array, the block shows what was
	 * last published for it, or what the post has.
	 *
	 * @param array[] $followers Arrays keyed by block name, with these keys. "follow" is a
	 *                           function that gets the attributes and the entries since they
	 *                           were last updated, oldest first. It returns an array with the
	 *                           new "attributes", and "problems": messages for the editor,
	 *                           keyed by the ID of an entry that could change nothing.
	 *                           "fields" are the names of the attributes that an editor can
	 *                           update without saving the post. "players" is optional: a
	 *                           function that gets the attributes and returns whom or what an
	 *                           entry can be about, as arrays with a "value" and an optional
	 *                           "label" that says more. An entry has the value in "player",
	 *                           as plain text of 80 characters at most.
	 */
	$followers = (array) apply_filters( 'gaffr_followers', array() );

	$clean = array();
	foreach ( $followers as $name => $follower ) {
		if ( is_array( $follower ) && isset( $follower['follow'] ) && is_callable( $follower['follow'] ) && preg_match( '#^(?!gaffr/)[a-z][a-z0-9-]*/[a-z][a-z0-9-]*$#', (string) $name ) && gaffr_is_dynamic( $name ) ) {
			$clean[ $name ] = array(
				'follow'  => $follower['follow'],
				'fields'  => isset( $follower['fields'] ) ? array_values( array_filter( (array) $follower['fields'], 'is_string' ) ) : array(),
				'players' => isset( $follower['players'] ) && is_callable( $follower['players'] ) ? $follower['players'] : null,
			);
		}
	}
	return $clean;
}

/**
 * Check whether a block is registered and rendered by the server.
 *
 * @param string $name Block name.
 * @return bool
 */
function gaffr_is_dynamic( $name ) {
	$type = WP_Block_Type_Registry::get_instance()->get_registered( $name );
	return $type && $type->is_dynamic();
}

/**
 * Call a function of another plugin. An error in it is not one of the page.
 *
 * @param string   $name     Block name.
 * @param callable $callback Function.
 * @param mixed    ...$args  What it gets.
 * @return array|null What it returns, or null when that is not an array.
 */
function gaffr_call_follower( $name, $callback, ...$args ) {
	try {
		$result  = call_user_func( $callback, ...$args );
		$message = is_array( $result ) ? '' : 'It has to return an array.';
	} catch ( Throwable $error ) {
		$message = $error->getMessage() . ' in ' . $error->getFile() . ' on line ' . $error->getLine();
	}
	if ( '' === $message ) {
		return $result;
	}
	wp_trigger_error( 'gaffr_followers', esc_html( $name . ': ' . $message ) );
	return null;
}

/**
 * Get the block of one name that follows a live blog.
 *
 * Mirrored by findBlockFollower() in src/shared/follow.js.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @return array|null Its attributes, or null without one.
 */
function gaffr_find_block_follower( $content, $liveblog_id, $name ) {
	$ids   = gaffr_get_liveblog_ids( $content );
	$first = null;
	if ( ! in_array( $liveblog_id, $ids, true ) ) {
		return null;
	}
	foreach ( gaffr_find_match_blocks( $content ) as list( $found, $attributes ) ) {
		if ( $found !== $name || gaffr_get_followed_id( $attributes, $ids ) !== $liveblog_id ) {
			continue;
		}
		if ( 'liveblog' === gaffr_field( $attributes, 'source' ) ) {
			return $attributes;
		}
		$first = $first ?? $attributes;
	}
	return $first;
}

/**
 * Get what was last published for a block without saving the post.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @return array|null {
 *     @type array $attributes Attributes.
 *     @type int   $time       When, as a Unix timestamp.
 *     @type int[] $since      Time and highest ID of an entry that the attributes are from.
 * }
 */
function gaffr_get_follower_update( $post_id, $liveblog_id, $name ) {
	$update = get_post_meta( $post_id, '_gaffr_liveblog_follower_' . $liveblog_id . '_' . $name, true );
	return is_array( $update ) && isset( $update['attributes'], $update['time'], $update['since'] ) && is_array( $update['attributes'] ) ? $update : null;
}

/**
 * Work out what a block shows now.
 *
 * An update is the state at its moment. Only entries that are later change it. One from
 * before the block in the post was written is old.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @param array  $attributes  Attributes that the block has in the post.
 * @return array {
 *     @type array      $attributes Attributes as they are now.
 *     @type array      $before     Attributes before any entry.
 *     @type string[]   $problems   Messages keyed by entry ID.
 *     @type array|null $update     Update without saving the post, if it counts.
 *     @type int        $since      Entries until this time do not count.
 *     @type bool       $has_failed Whether the function of the plugin failed.
 * }
 */
function gaffr_follow( $post_id, $liveblog_id, $name, $attributes ) {
	$type       = WP_Block_Type_Registry::get_instance()->get_registered( $name );
	$attributes = $type->prepare_attributes_for_render( $attributes );
	$written    = (int) ( $attributes['followsSince'] ?? 0 );
	$update     = gaffr_get_follower_update( $post_id, $liveblog_id, $name );
	$update     = $update && $update['time'] > $written ? $update : null;
	$since      = $update ? $update['since'] : array( $written, PHP_INT_MAX );
	if ( $update ) {
		$attributes = array_merge( $attributes, $update['attributes'] );
	}

	$entries  = array();
	$problems = array();
	foreach ( gaffr_get_entries( $post_id, $liveblog_id, array( 'order' => 'asc' ) ) as $entry ) {
		if ( array( $entry['date'], $entry['id'] ) > $since ) {
			$entries[] = $entry;
		} elseif ( $entry['modified'] > $since[0] && '' !== $entry['player'] && ! empty( gaffr_find_kind( $entry['kind'] )['player'] ) ) {
			/* translators: %s: title of a block, such as Race Results. */
			$problems[ $entry['id'] ] = sprintf( __( 'Not counted: %s has been updated since then. Change it there.', 'gaffr' ), $type->title );
		}
	}
	$result = gaffr_call_follower( $name, gaffr_get_followers()[ $name ]['follow'], $attributes, $entries );
	return array(
		'attributes' => isset( $result['attributes'] ) && is_array( $result['attributes'] ) ? $result['attributes'] : $attributes,
		'before'     => $attributes,
		'problems'   => $problems + ( isset( $result['problems'] ) && is_array( $result['problems'] ) ? array_filter( $result['problems'], 'is_string' ) : array() ),
		'update'     => $update,
		'since'      => $since[0],
		'has_failed' => null === $result,
	);
}

/**
 * Get the blocks that follow a live blog, for the editor.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array[] {
 *     Keyed by block name.
 *
 *     @type array    $attributes The fields as they are now.
 *     @type array    $before     The fields before any entry.
 *     @type string   $version    Of the fields before any entry. Changes when they do.
 *     @type int[]    $asOf       Time and highest ID of an entry that this is from.
 *     @type int      $since      Entries until this time do not count.
 *     @type bool     $isUpdated  Whether there was an update without saving the post.
 *     @type bool     $isSaved    Whether the block in the post has the fields as they are now.
 *     @type array[]  $players    Whom or what an entry can be about.
 *     @type object   $problems   Messages keyed by entry ID.
 *     @type string   $error      Message when the function of the plugin failed.
 * }
 */
function gaffr_get_follower_states( $post_id, $liveblog_id ) {
	$content = (string) get_post_field( 'post_content', $post_id );
	$states  = array();
	$time    = time();
	$ids     = gaffr_get_entry_ids( $post_id, $liveblog_id );
	foreach ( gaffr_get_followers() as $name => $follower ) {
		$attributes = gaffr_find_block_follower( $content, $liveblog_id, $name );
		if ( null === $attributes ) {
			continue;
		}
		$state   = gaffr_follow( $post_id, $liveblog_id, $name, $attributes );
		$fields  = array_flip( $follower['fields'] );
		$now     = array_intersect_key( $state['attributes'], $fields );
		$before  = array_intersect_key( $state['before'], $fields );
		$players = $follower['players'] ? gaffr_call_follower( $name, $follower['players'], $state['attributes'] ) : array();
		$title   = WP_Block_Type_Registry::get_instance()->get_registered( $name )->title;

		$states[ $name ] = array(
			'attributes' => (object) $now,
			'before'     => (object) $before,
			'version'    => md5( wp_json_encode( array( $before, $state['update']['time'] ?? 0 ) ) ),
			'asOf'       => array( $time, $ids ? max( $ids ) : 0 ),
			'since'      => $state['since'],
			'isUpdated'  => null !== $state['update'],
			'isSaved'    => null === $state['update'] && $now === $before,
			// One that an entry cannot keep as it is would never be found.
			'players'    => array_values( array_filter( (array) $players, static fn( $player ) => is_array( $player ) && isset( $player['value'] ) && is_string( $player['value'] ) && gaffr_clean_name( $player['value'] ) === $player['value'] ) ),
			'problems'   => (object) $state['problems'],
			/* translators: %s: title of a block, such as Race Results. */
			'error'      => $state['has_failed'] || null === $players ? sprintf( __( '%s does not follow this live blog now, because of an error in its plugin. It shows what was last published.', 'gaffr' ), $title ) : '',
		);
	}
	return $states;
}

/**
 * Publish attributes of a block without saving the post.
 *
 * @param int         $post_id     ID of the post that contains the block.
 * @param string      $liveblog_id Live blog ID.
 * @param string      $name        Block name.
 * @param array       $attributes  New values. Only the fields of the follower are used.
 * @param string|null $version     Version that they were based on. Null to replace any.
 * @param int[]|null  $as_of       "asOf" of the state that they were based on: later entries
 *                                 change them. Null for now.
 * @return true|WP_Error
 */
function gaffr_update_follower( $post_id, $liveblog_id, $name, $attributes, $version = null, $as_of = null ) {
	$followers = gaffr_get_followers();
	$type      = WP_Block_Type_Registry::get_instance()->get_registered( $name );
	$current   = isset( $followers[ $name ] ) ? gaffr_get_follower_states( $post_id, $liveblog_id )[ $name ] ?? null : null;
	if ( ! $current ) {
		return new WP_Error( 'gaffr_no_follower', __( 'No block in the saved post follows this live blog. Save the post first.', 'gaffr' ), array( 'status' => 400 ) );
	}
	if ( null !== $version && $version !== $current['version'] ) {
		return new WP_Error( 'gaffr_follower_changed', __( 'This has changed since you started.', 'gaffr' ), array( 'status' => 409 ) );
	}

	$fields = (array) $current['attributes'];
	foreach ( array_intersect_key( $attributes, array_flip( $followers[ $name ]['fields'] ) ) as $field => $value ) {
		$schema = array_intersect_key( $type->attributes[ $field ] ?? array(), array_flip( array( 'type', 'enum', 'items', 'properties' ) ) );
		if ( 'rich-text' === ( $schema['type'] ?? '' ) ) {
			$schema['type'] = 'string';
		}
		// REST takes text with commas for a list.
		$is_list = in_array( $schema['type'] ?? '', array( 'array', 'object' ), true );
		$valid   = $schema && ( ! $is_list || is_array( $value ) ) ? rest_validate_value_from_schema( $value, $schema, $field ) : false;
		if ( true !== $valid ) {
			return is_wp_error( $valid ) ? $valid : new WP_Error( 'rest_invalid_param', __( 'This is not what the block expects.', 'gaffr' ), array( 'status' => 400 ) );
		}
		$value = rest_sanitize_value_from_schema( $value, $schema, $field );
		// As WordPress does with the attributes of blocks in a post.
		$fields[ $field ] = current_user_can( 'unfiltered_html' ) ? $value : map_deep( $value, static fn( $text ) => is_string( $text ) ? wp_kses_post( $text ) : $text );
	}

	$latest = (array) $current['asOf'];
	$update = array(
		'attributes' => $fields,
		'time'       => time(),
		'since'      => $as_of && $as_of < $latest ? array_map( 'intval', $as_of ) : $latest,
	);
	update_post_meta( $post_id, wp_slash( '_gaffr_liveblog_follower_' . $liveblog_id . '_' . $name ), wp_slash( $update ) );

	/**
	 * Fires after attributes of a block that follows a live blog are published without
	 * saving the post, not when an entry changes what it shows.
	 *
	 * @param array  $fields      Attributes.
	 * @param int    $post_id     ID of the post that contains the block.
	 * @param string $liveblog_id Live blog ID.
	 * @param string $name        Block name.
	 */
	do_action( 'gaffr_follower_saved', $fields, $post_id, $liveblog_id, $name );
	return true;
}
add_action( 'gaffr_follower_saved', 'gaffr_refresh_ended_page', 10, 3 );

/**
 * Get the block that follows a live blog as it is now, with a note of what it follows.
 *
 * @param array  $block       Parsed block.
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array
 */
function gaffr_apply_entries( $block, $post_id, $liveblog_id ) {
	$block['attrs']        = gaffr_follow( $post_id, $liveblog_id, $block['blockName'], $block['attrs'] )['attributes'];
	$block['gaffrFollows'] = $post_id . '/' . $liveblog_id;
	return $block;
}

/**
 * Check whether it is the turn of a block that has a copy in the post: only the first of
 * them follows.
 *
 * @param string|null $key Post ID, live blog ID and block name. Null before the content of a
 *                         post is rendered, maybe again.
 * @return bool
 */
function gaffr_is_first_copy( $key ) {
	static $seen = array();
	if ( null === $key ) {
		unset( $seen[ get_the_ID() ] );
		return false;
	}
	$is_first = ! isset( $seen[ get_the_ID() ][ $key ] );

	$seen[ get_the_ID() ][ $key ] = true;
	return $is_first;
}
add_filter(
	'the_content',
	static function ( $content ) {
		gaffr_is_first_copy( null );
		return $content;
	},
	1
);

/**
 * Give a block that follows a live blog its attributes of now, before it is rendered.
 *
 * @param array $block Parsed block.
 * @return array
 */
function gaffr_follow_when_rendered( $block ) {
	$name     = isset( $block['blockName'] ) ? $block['blockName'] : null;
	$follower = null === $name || isset( $block['gaffrFollows'] ) ? null : gaffr_get_followers()[ $name ] ?? null;
	if ( ! $follower || ! empty( $block['innerBlocks'] ) ) {
		return $block;
	}
	$post_id = (int) get_the_ID();
	if ( ! $post_id || post_password_required( $post_id ) ) {
		return $block;
	}
	$content     = gaffr_get_rendered_content( $post_id );
	$liveblog_id = gaffr_get_followed_id( $block['attrs'], gaffr_get_liveblog_ids( $content ) );
	$found       = '' === $liveblog_id ? null : gaffr_find_block_follower( $content, $liveblog_id, $name );
	if ( null === $found ) {
		return $block;
	}
	// Other plugins can have changed the rest of the attributes on the way here.
	$own     = array_flip( array_merge( array( 'source', 'liveblogId', 'followsSince' ), $follower['fields'] ) );
	$is_same = static fn( $attributes ) => array_intersect_key( $attributes, $own ) === array_intersect_key( $found, $own );
	$copies  = count( array_filter( gaffr_find_match_blocks( $content ), static fn( $other ) => $other[0] === $name && $is_same( $other[1] ) ) );
	// With several in a post, only one follows.
	if ( ! $is_same( $block['attrs'] ) || ( $copies > 1 && ! gaffr_is_first_copy( $liveblog_id . $name ) ) ) {
		return $block;
	}
	return gaffr_apply_entries( $block, $post_id, $liveblog_id );
}
// Before WordPress adds the class of a block style.
add_filter( 'render_block_data', 'gaffr_follow_when_rendered', 5 );

/**
 * Mark a block that follows a live blog, so that open pages find it.
 *
 * One that has nothing to show yet leaves an empty element for what comes.
 *
 * @param string $html  Block markup.
 * @param array  $block Parsed block.
 * @return string
 */
function gaffr_mark_follower( $html, $block ) {
	if ( ! isset( $block['gaffrFollows'] ) || is_feed() ) {
		return $html;
	}
	$tags = new WP_HTML_Tag_Processor( '' === trim( $html ) ? '<div hidden></div>' : $html );
	if ( $tags->next_tag() ) {
		$tags->set_attribute( 'data-gaffr-follows', $block['gaffrFollows'] );
		$tags->set_attribute( 'data-gaffr-block', $block['blockName'] );
	}
	return $tags->get_updated_html();
}
add_filter( 'render_block', 'gaffr_mark_follower', 10, 2 );

/**
 * Keep the styles of a block that follows a live blog and is still empty.
 *
 * @param bool   $is_needed Whether the files are needed.
 * @param string $name      Block name.
 * @return bool
 */
function gaffr_keep_follower_styles( $is_needed, $name ) {
	return $is_needed || isset( gaffr_get_followers()[ $name ] );
}
add_filter( 'enqueue_empty_block_content_assets', 'gaffr_keep_follower_styles', 10, 2 );

/**
 * Render the blocks that follow a live blog, for open pages.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $content     Content of the post.
 * @return string[] HTML keyed by block name.
 */
function gaffr_render_followers( $post_id, $liveblog_id, $content ) {
	$html   = array();
	$before = $GLOBALS['post'] ?? null;
	foreach ( array_keys( gaffr_get_followers() ) as $name ) {
		$attributes = gaffr_find_block_follower( $content, $liveblog_id, $name );
		if ( null === $attributes ) {
			continue;
		}
		// Blocks ask for the post that they are in.
		$GLOBALS['post'] = get_post( $post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- put back below.

		$block = array(
			'blockName'    => $name,
			'attrs'        => $attributes,
			'innerBlocks'  => array(),
			'innerHTML'    => '',
			'innerContent' => array(),
		);
		$parts = gaffr_call_follower( $name, static fn() => array( render_block( gaffr_apply_entries( $block, $post_id, $liveblog_id ) ) ) );
		if ( $parts ) {
			$html[ $name ] = $parts[0];
		}
	}
	$GLOBALS['post'] = $before; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- what it was.
	return $html;
}
