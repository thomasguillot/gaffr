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
 *     @type callable|null $subjects Lists what an entry can be about.
 * }
 */
function gaffr_get_followers() {
	/**
	 * Filters the blocks of other plugins that follow a live blog.
	 *
	 * Such a block has the attributes "source", which is empty, "manual" or "liveblog",
	 * "liveblogId", both strings and empty by default, and "followsSince", a number that is
	 * 0 by default: entries until that time do not count. In a post with a live blog, the
	 * first block that has "liveblog" follows it, or else the first with an empty source.
	 * Its render callback gets the attributes as the entries have changed them, also for
	 * pages that are open. There an element with "data-gaffr-key", such as a row of a
	 * table, is moved when its place changes, and IDs stay as they were.
	 *
	 * @param array[] $followers Arrays keyed by block name, with these keys. "follow" is a
	 *                           function that gets the attributes and the entries since they
	 *                           were last updated, oldest first. It returns an array with the
	 *                           new "attributes", and "problems": messages for the editor,
	 *                           keyed by the ID of an entry that could change nothing. An
	 *                           entry has its subject in "player" and its value in "value".
	 *                           "fields" are the names of the attributes that an editor can
	 *                           update without saving the post. "subjects" is optional: a
	 *                           function that gets the attributes and returns whom or what an
	 *                           entry can be about, as arrays with a "value" and an optional
	 *                           "label" that says more.
	 */
	$followers = (array) apply_filters( 'gaffr_followers', array() );

	$clean = array();
	foreach ( $followers as $name => $follower ) {
		if ( is_array( $follower ) && isset( $follower['follow'] ) && is_callable( $follower['follow'] ) && preg_match( '#^(?!gaffr/)[a-z][a-z0-9-]*/[a-z][a-z0-9-]*$#', (string) $name ) ) {
			$clean[ $name ] = array(
				'follow'   => $follower['follow'],
				'fields'   => isset( $follower['fields'] ) ? array_values( array_filter( (array) $follower['fields'], 'is_string' ) ) : array(),
				'subjects' => isset( $follower['subjects'] ) && is_callable( $follower['subjects'] ) ? $follower['subjects'] : null,
			);
		}
	}
	return $clean;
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
 *     @type int   $entry      Highest ID of an entry at that moment.
 * }
 */
function gaffr_get_follower_update( $post_id, $liveblog_id, $name ) {
	$update = get_post_meta( $post_id, '_gaffr_liveblog_follower_' . $liveblog_id . '_' . $name, true );
	return is_array( $update ) && isset( $update['attributes'], $update['time'], $update['entry'] ) && is_array( $update['attributes'] ) ? $update : null;
}

/**
 * Work out what a block shows now.
 *
 * An update is the state at its moment. Only entries that are later change it.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $name        Block name.
 * @param array  $attributes  Attributes that the block has in the post.
 * @return array {
 *     @type array    $attributes Attributes as they are now.
 *     @type array    $before     Attributes before any entry.
 *     @type string[] $problems   Messages keyed by entry ID.
 *     @type bool     $is_updated Whether there was an update without saving the post.
 * }
 */
function gaffr_follow( $post_id, $liveblog_id, $name, $attributes ) {
	$type       = WP_Block_Type_Registry::get_instance()->get_registered( $name );
	$attributes = $type ? $type->prepare_attributes_for_render( $attributes ) : $attributes;
	$update     = gaffr_get_follower_update( $post_id, $liveblog_id, $name );
	$entries    = gaffr_get_entries( $post_id, $liveblog_id, array( 'order' => 'asc' ) );
	if ( $update ) {
		$attributes = array_merge( $attributes, $update['attributes'] );
	}
	// A block that was typed for a while has in it what happened until then.
	$since   = max( $update ? array( $update['time'], $update['entry'] ) : array( 0, 0 ), array( (int) ( $attributes['followsSince'] ?? 0 ), PHP_INT_MAX ) );
	$entries = array_values( array_filter( $entries, static fn( $entry ) => array( $entry['date'], $entry['id'] ) > $since ) );
	$result  = call_user_func( gaffr_get_followers()[ $name ]['follow'], $attributes, $entries );
	return array(
		'attributes' => isset( $result['attributes'] ) && is_array( $result['attributes'] ) ? $result['attributes'] : $attributes,
		'before'     => $attributes,
		'problems'   => isset( $result['problems'] ) && is_array( $result['problems'] ) ? array_filter( $result['problems'], 'is_string' ) : array(),
		'is_updated' => null !== $update,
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
 *     @type string   $version    Changes with the fields.
 *     @type bool     $isUpdated  Whether there was an update without saving the post.
 *     @type array[]  $subjects   What an entry can be about.
 *     @type object   $problems   Messages keyed by entry ID.
 * }
 */
function gaffr_get_follower_states( $post_id, $liveblog_id ) {
	$content = (string) get_post_field( 'post_content', $post_id );
	$states  = array();
	foreach ( gaffr_get_followers() as $name => $follower ) {
		$attributes = gaffr_find_block_follower( $content, $liveblog_id, $name );
		if ( null === $attributes ) {
			continue;
		}
		$state    = gaffr_follow( $post_id, $liveblog_id, $name, $attributes );
		$fields   = array_flip( $follower['fields'] );
		$now      = array_intersect_key( $state['attributes'], $fields );
		$subjects = $follower['subjects'] ? (array) call_user_func( $follower['subjects'], $state['attributes'] ) : array();

		$states[ $name ] = array(
			'attributes' => (object) $now,
			'before'     => (object) array_intersect_key( $state['before'], $fields ),
			'version'    => md5( wp_json_encode( $now ) ),
			'isUpdated'  => $state['is_updated'],
			'subjects'   => array_values( array_filter( $subjects, static fn( $subject ) => is_array( $subject ) && isset( $subject['value'] ) ) ),
			'problems'   => (object) $state['problems'],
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
 * @return true|WP_Error
 */
function gaffr_update_follower( $post_id, $liveblog_id, $name, $attributes, $version = null ) {
	$followers = gaffr_get_followers();
	$type      = WP_Block_Type_Registry::get_instance()->get_registered( $name );
	$current   = isset( $followers[ $name ] ) && $type ? gaffr_get_follower_states( $post_id, $liveblog_id )[ $name ] ?? null : null;
	if ( ! $current ) {
		return new WP_Error( 'gaffr_no_follower', __( 'No block in the saved post follows this live blog. Save the post first.', 'gaffr' ), array( 'status' => 400 ) );
	}
	if ( null !== $version && $version !== $current['version'] ) {
		return new WP_Error( 'gaffr_follower_changed', __( 'This has changed since you started.', 'gaffr' ), array( 'status' => 409 ) );
	}

	$fields = (array) $current['attributes'];
	foreach ( array_intersect_key( $attributes, array_flip( $followers[ $name ]['fields'] ) ) as $field => $value ) {
		$schema = array_intersect_key( $type->attributes[ $field ] ?? array(), array_flip( array( 'type', 'enum', 'items', 'properties' ) ) );
		// REST takes text with commas for a list.
		$is_list = in_array( $schema['type'] ?? '', array( 'array', 'object' ), true );
		$valid   = $schema && ( ! $is_list || is_array( $value ) ) ? rest_validate_value_from_schema( $value, $schema, $field ) : false;
		if ( true !== $valid ) {
			return is_wp_error( $valid ) ? $valid : new WP_Error( 'rest_invalid_param', __( 'This is not what the block expects.', 'gaffr' ), array( 'status' => 400 ) );
		}
		// As WordPress does with the attributes of blocks in a post.
		$fields[ $field ] = current_user_can( 'unfiltered_html' ) ? $value : map_deep( $value, static fn( $text ) => is_string( $text ) ? wp_kses_post( $text ) : $text );
	}

	$ids    = gaffr_get_entry_ids( $post_id, $liveblog_id );
	$update = array(
		'attributes' => $fields,
		'time'       => time(),
		'entry'      => $ids ? max( $ids ) : 0,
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
 * Give a block that follows a live blog its attributes of now, before it is rendered.
 *
 * @param array $block Parsed block.
 * @return array
 */
function gaffr_follow_when_rendered( $block ) {
	$name = isset( $block['blockName'] ) ? $block['blockName'] : null;
	if ( null === $name || ! isset( gaffr_get_followers()[ $name ] ) ) {
		return $block;
	}
	$post_id = (int) get_the_ID();
	if ( ! $post_id || post_password_required( $post_id ) ) {
		return $block;
	}
	$content     = gaffr_get_rendered_content( $post_id );
	$liveblog_id = gaffr_get_followed_id( $block['attrs'], gaffr_get_liveblog_ids( $content ) );
	// With several in a post, only one follows.
	if ( '' === $liveblog_id || gaffr_find_block_follower( $content, $liveblog_id, $name ) !== $block['attrs'] ) {
		return $block;
	}
	$block['attrs']        = gaffr_follow( $post_id, $liveblog_id, $name, $block['attrs'] )['attributes'];
	$block['gaffrFollows'] = $post_id . '/' . $liveblog_id;
	return $block;
}
add_filter( 'render_block_data', 'gaffr_follow_when_rendered' );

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

		$html[ $name ] = render_block(
			array(
				'blockName'    => $name,
				'attrs'        => $attributes,
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			)
		);
	}
	$GLOBALS['post'] = $before; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- what it was.
	return $html;
}
