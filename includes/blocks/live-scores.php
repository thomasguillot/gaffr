<?php
/**
 * Renders the live scores.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Render the live scores block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_live_scores( $attributes, $content, $block ) {
	$post_id        = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
	$competition_id = gaffr_get_block_competition( $attributes, gaffr_get_rendered_content( $post_id ) );
	if ( ! gaffr_is_competition_public( $competition_id ) ) {
		return '';
	}
	$data   = gaffr_get_competition_updates( $competition_id )['data'];
	$here   = array_column( gaffr_get_matches_here( $competition_id, $post_id ), 'id' );
	$scores = $data['scores'];
	foreach ( $here as $match_id ) {
		$scores = preg_replace( '/<li class="([^"]*)" data-gaffr-key="' . $match_id . '"/', '<li class="$1 is-here" data-gaffr-key="' . $match_id . '"', $scores );
	}
	$classes = array_filter(
		array(
			$attributes['showPostponed'] ? '' : 'has-no-postponed',
			$attributes['showLinks'] ? '' : 'has-no-links',
		)
	);
	$id      = wp_unique_id( 'gaffr-live-scores-' );
	return sprintf(
		'<div %1$s><p class="gaffr-live-scores__caption" id="%2$s"><span class="gaffr-live-scores__title">%3$s</span><span class="gaffr-live-scores__round">%4$s</span></p><ul class="gaffr-live-scores__games" role="list" aria-labelledby="%2$s">%5$s</ul><p class="gaffr-live-scores__empty">%6$s</p></div>',
		get_block_wrapper_attributes( array( 'class' => implode( ' ', $classes ) ) + gaffr_follow_competition( $competition_id, $data, $here ) ),
		esc_attr( $id ),
		esc_html( $data['title'] ),
		esc_html( $data['round'] ),
		$scores,
		esc_html__( 'No matches yet.', 'gaffr' )
	);
}
