<?php
/**
 * Corrects links to competitions and live blogs after an import.
 *
 * Posts can get other IDs on a site that already has content. The WordPress importer moves the
 * parents of posts along, and knows nothing about IDs in blocks.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Correct what was just imported.
 */
function gaffr_finish_import() {
	$ids = isset( $GLOBALS['wp_import']->processed_posts ) ? array_map( 'intval', (array) $GLOBALS['wp_import']->processed_posts ) : array();
	if ( $ids ) {
		gaffr_correct_links( $ids );
	}
}
add_action( 'import_end', 'gaffr_finish_import' );

/**
 * Correct the IDs in the blocks of posts, and which live blog feeds a match.
 *
 * @param int[] $ids New post IDs, keyed by the old ones.
 */
function gaffr_correct_links( $ids ) {
	foreach ( $ids as $new_id ) {
		$post = get_post( $new_id );
		if ( $post && 'gaffr_match' === $post->post_type ) {
			foreach ( array( 'liveblog', 'former' ) as $field ) {
				$parts = explode( '/', (string) get_post_meta( $new_id, '_gaffr_match_' . $field, true ) );
				if ( isset( $parts[1], $ids[ (int) $parts[0] ] ) ) {
					gaffr_write_match( $new_id, array( $field => $ids[ (int) $parts[0] ] . '/' . $parts[1] ) );
				}
			}
		}
	}
	foreach ( $ids as $new_id ) {
		$post = get_post( $new_id );
		if ( ! $post || ! str_contains( $post->post_content, '"competition":' ) ) {
			continue;
		}
		$content = preg_replace_callback(
			'~(<!--\s+wp:gaffr/(?:liveblog|standings|live-scores)\s+)(\{.*?\})(\s+/?-->)~s',
			static function ( $block ) use ( $ids ) {
				$attributes = json_decode( $block[2], true );
				$old_id     = is_array( $attributes ) ? (int) ( $attributes['competition'] ?? 0 ) : 0;
				if ( ! isset( $ids[ $old_id ] ) ) {
					return $block[0];
				}
				$attributes['competition'] = $ids[ $old_id ];
				return $block[1] . serialize_block_attributes( $attributes ) . $block[3];
			},
			$post->post_content
		);
		if ( $content !== $post->post_content ) {
			wp_update_post(
				wp_slash(
					array(
						'ID'           => $new_id,
						'post_content' => $content,
					)
				)
			);
		} elseif ( str_contains( $content, '"homeTeam"' ) ) {
			gaffr_sync_matches_of_post( $new_id, $post );
		}
	}
}
