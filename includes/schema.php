<?php
/**
 * LiveBlogPosting structured data.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Collect the structured data of a live blog, to print in the footer.
 *
 * Only the page's own post counts, not posts listed in a query loop.
 *
 * @param int     $post_id     ID of the post that contains the block.
 * @param string  $liveblog_id Live blog ID.
 * @param array   $state       See gaffr_get_state().
 * @param array[] $entries     Entries. See gaffr_prepare_entry().
 * @param array   $options     See gaffr_render_entry().
 */
function gaffr_collect_schema( $post_id, $liveblog_id, $state, $entries, $options ) {
	if ( ! is_singular() || get_queried_object_id() !== $post_id || ! $entries || is_preview() ) {
		return;
	}
	$schema = gaffr_get_schema( $post_id, $liveblog_id, $state, $entries, $options );
	if ( $schema ) {
		$GLOBALS['gaffr_schema'][ $liveblog_id ] = $schema;
	}
}

/**
 * Build the LiveBlogPosting for a live blog.
 *
 * @param int     $post_id     ID of the post that contains the block.
 * @param string  $liveblog_id Live blog ID.
 * @param array   $state       See gaffr_get_state().
 * @param array[] $entries     Entries. See gaffr_prepare_entry().
 * @param array   $options     See gaffr_render_entry().
 * @return array
 */
function gaffr_get_schema( $post_id, $liveblog_id, $state, $entries, $options ) {
	$url     = get_permalink( $post_id );
	$updates = array();

	usort(
		$entries,
		static function ( $a, $b ) {
			return array( $b['date'], $b['id'] ) <=> array( $a['date'], $a['id'] );
		}
	);

	foreach ( $entries as $entry ) {
		$text = trim( html_entity_decode( wp_strip_all_tags( str_replace( '<br', ' <br', gaffr_entry_text( $entry ) ) ), ENT_QUOTES, 'UTF-8' ) );
		// Names alone do not say what happened.
		if ( '' === $entry['content'] && '' !== $entry['player'] ) {
			$text = gaffr_get_entry_line( $entry, $options['labels'] );
		}
		$kind     = gaffr_kind_label( $entry['kind'], $options['labels'] );
		$headline = trim( ( '' === $entry['minute'] ? '' : gaffr_get_time_label( $entry ) ) . ' ' . ( '' === $text ? $kind : wp_trim_words( $text, 12, '…' ) ) );
		$update   = array(
			'@type'         => 'BlogPosting',
			'headline'      => '' === $headline ? get_the_title( $post_id ) : $headline,
			'url'           => $url . '#gaffr-entry-' . $entry['id'],
			'datePublished' => gmdate( 'c', $entry['date'] ),
			'dateModified'  => gmdate( 'c', $entry['modified'] ),
		);
		$body     = '' === $text ? $kind : $text;
		if ( '' === $body && $entry['image'] ) {
			$body = trim( (string) get_post_meta( $entry['image'], '_wp_attachment_image_alt', true ) );
		}
		if ( '' !== $body ) {
			$update['articleBody'] = $body;
		}
		$image = $entry['image'] ? wp_get_attachment_image_url( $entry['image'], 'full' ) : '';
		if ( $image ) {
			$update['image'] = $image;
		}
		$updates[] = $update;
	}

	$modified = max( array_column( $entries, 'modified' ) );
	$first    = min( array_column( $entries, 'date' ) );
	$post     = get_post( $post_id );
	$schema   = array(
		'@context'          => 'https://schema.org',
		'@type'             => 'LiveBlogPosting',
		'@id'               => $url . '#liveblog-' . $liveblog_id,
		'url'               => $url,
		'mainEntityOfPage'  => $url,
		'headline'          => html_entity_decode( wp_strip_all_tags( get_the_title( $post_id ) ), ENT_QUOTES, 'UTF-8' ),
		'datePublished'     => get_post_time( 'c', true, $post ),
		'dateModified'      => gmdate( 'c', max( $modified, (int) get_post_modified_time( 'U', true, $post ) ) ),
		'coverageStartTime' => gmdate( 'c', $state['started'] ? min( $state['started'], $first ) : $first ),
		'author'            => array(
			'@type' => 'Person',
			'name'  => html_entity_decode( get_the_author_meta( 'display_name', (int) $post->post_author ), ENT_QUOTES, 'UTF-8' ),
		),
		'publisher'         => array(
			'@type' => 'Organization',
			'name'  => html_entity_decode( get_bloginfo( 'name', 'raw' ), ENT_QUOTES, 'UTF-8' ),
			'url'   => home_url( '/' ),
		),
		'liveBlogUpdate'    => $updates,
	);

	if ( 'ended' === $state['status'] && $state['ended'] ) {
		$schema['coverageEndTime'] = gmdate( 'c', $state['ended'] );
	}
	$thumbnail = get_the_post_thumbnail_url( $post_id, 'full' );
	if ( $thumbnail ) {
		$schema['image'] = $thumbnail;
	}

	if ( '' === $schema['author']['name'] ) {
		$schema['author'] = $schema['publisher'];
	}

	/**
	 * Filters a live blog's structured data. Return an empty array to print none.
	 *
	 * @param array  $schema      LiveBlogPosting data.
	 * @param int    $post_id     ID of the post that contains the block.
	 * @param string $liveblog_id Live blog ID.
	 */
	return (array) apply_filters( 'gaffr_liveblog_schema', $schema, $post_id, $liveblog_id );
}

/**
 * Print the collected structured data.
 */
function gaffr_print_schema() {
	if ( empty( $GLOBALS['gaffr_schema'] ) ) {
		return;
	}
	foreach ( $GLOBALS['gaffr_schema'] as $schema ) {
		wp_print_inline_script_tag( wp_json_encode( $schema, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE ), array( 'type' => 'application/ld+json' ) );
	}
}
add_action( 'wp_footer', 'gaffr_print_schema' );
