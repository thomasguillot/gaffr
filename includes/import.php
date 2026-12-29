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
 * Check whether posts are being imported. Matches wait until everything is there.
 *
 * @return bool
 */
function gaffr_is_importing() {
	return defined( 'WP_IMPORTING' ) && WP_IMPORTING;
}

/**
 * Remember which ID a post had on the site that it comes from.
 *
 * The importer has the same list, but WP-CLI has an importer of its own, and nobody else can
 * reach that one.
 *
 * @param int $new_id ID of the post.
 * @param int $old_id ID that it had.
 * @return int[] New post IDs, keyed by the old ones.
 */
function gaffr_remember_import( $new_id = 0, $old_id = 0 ) {
	static $ids = array();
	if ( $new_id && $old_id && ! is_wp_error( $new_id ) ) {
		$ids[ (int) $old_id ] = (int) $new_id;
	}
	return $ids;
}
add_action( 'wp_import_insert_post', 'gaffr_remember_import', 10, 2 );

/**
 * Correct what was just imported.
 */
function gaffr_finish_import() {
	$ids = gaffr_remember_import();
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
			$correct = static fn( $liveblog ) => preg_replace_callback( '~^\d+(?=/)~', static fn( $old ) => $ids[ (int) $old[0] ] ?? $old[0], $liveblog );
			$matchup = gaffr_prepare_match( $post );
			gaffr_write_match(
				$new_id,
				array(
					'liveblog' => $correct( $matchup['liveblog'] ),
					'former'   => array_combine( array_map( $correct, array_keys( $matchup['former'] ) ), $matchup['former'] ),
				)
			);
		}
	}
	foreach ( $ids as $new_id ) {
		$post = get_post( $new_id );
		if ( ! $post || 'revision' === $post->post_type || ! str_contains( $post->post_content, '"competition":' ) ) {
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
		) ?? $post->post_content; // Null when PHP gives up on a very long post.
		if ( $content !== $post->post_content ) {
			wp_update_post(
				wp_slash(
					array(
						'ID'           => $new_id,
						'post_content' => $content,
					)
				)
			);
		}
		foreach ( str_contains( $content, '"homeTeam"' ) ? gaffr_get_liveblog_ids( $content ) : array() as $liveblog_id ) {
			gaffr_sync_match( $new_id, $liveblog_id );
		}
	}
}
