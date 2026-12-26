<?php
/**
 * Renders the form guide and its results.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Render the form result block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_form_result( $attributes, $content, $block ) {
	$labels  = isset( $block->context['gaffr/resultLabels'] ) ? (array) $block->context['gaffr/resultLabels'] : array();
	$results = array(
		'win'  => array( gaffr_field( $labels, 'win', _x( 'W', 'win', 'gaffr' ) ), gaffr_field( $labels, 'winName', __( 'Win', 'gaffr' ) ) ),
		'draw' => array( gaffr_field( $labels, 'draw', _x( 'D', 'draw', 'gaffr' ) ), gaffr_field( $labels, 'drawName', __( 'Draw', 'gaffr' ) ) ),
		'loss' => array( gaffr_field( $labels, 'loss', _x( 'L', 'loss', 'gaffr' ) ), gaffr_field( $labels, 'lossName', __( 'Loss', 'gaffr' ) ) ),
	);
	$result  = $attributes['result'];
	if ( ! isset( $results[ $result ] ) ) {
		return '';
	}

	list( $letter, $name ) = $results[ $result ];

	$detail  = trim( gaffr_field( $attributes, 'opponent' ) . ' ' . gaffr_field( $attributes, 'score' ) );
	$class   = 'gaffr-form-guide__chip gaffr-form-guide__chip--' . $result;
	$wrapper = get_block_wrapper_attributes( array( 'class' => 'gaffr-form-guide__result' ) );

	if ( '' === $detail ) {
		return sprintf(
			'<li %1$s><span class="%2$s"><span aria-hidden="true">%3$s</span><span class="gaffr-visually-hidden">%4$s</span></span></li>',
			$wrapper,
			esc_attr( $class ),
			esc_html( $letter ),
			esc_html( $name )
		);
	}

	return sprintf(
		'<li %1$s><button type="button" class="%2$s" popovertarget="%3$s"><span aria-hidden="true">%4$s</span><span class="gaffr-visually-hidden">%5$s</span></button><span class="gaffr-form-guide__detail" id="%3$s" popover>%6$s</span></li>',
		$wrapper,
		esc_attr( $class ),
		esc_attr( wp_unique_id( 'gaffr-result-' ) ),
		esc_html( $letter ),
		/* translators: 1: result, such as "Win", 2: opponent and score. */
		esc_html( sprintf( __( '%1$s, %2$s', 'gaffr' ), $name, $detail ) ),
		esc_html( $detail )
	);
}

/**
 * Render the form guide block.
 *
 * @param array  $attributes Block attributes.
 * @param string $content    Rendered results.
 * @return string
 */
function gaffr_render_form_guide( $attributes, $content ) {
	$items = gaffr_join_items( $content, 'li' );
	if ( '' === $items ) {
		return '';
	}

	$team = gaffr_field( $attributes, 'teamName' );
	return sprintf(
		'<div %1$s>%2$s<ol class="gaffr-form-guide__results" role="list" aria-label="%3$s">%4$s</ol></div>',
		get_block_wrapper_attributes( gaffr_gap_style( $attributes ) ),
		gaffr_element( 'span', 'gaffr-form-guide__team', $team ),
		/* translators: %s: team name. */
		esc_attr( '' === $team ? __( 'Recent results, oldest first', 'gaffr' ) : sprintf( __( 'Recent results for %s, oldest first', 'gaffr' ), $team ) ),
		$items
	);
}
