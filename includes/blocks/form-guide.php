<?php
/**
 * Renders the form guide.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Render the form guide block.
 *
 * @param array $attributes Block attributes.
 * @return string
 */
function gaffr_render_form_guide( $attributes ) {
	$labels = (array) $attributes['labels'];
	$letter = array(
		'win'  => gaffr_field( $labels, 'win', _x( 'W', 'win', 'gaffr' ) ),
		'draw' => gaffr_field( $labels, 'draw', _x( 'D', 'draw', 'gaffr' ) ),
		'loss' => gaffr_field( $labels, 'loss', _x( 'L', 'loss', 'gaffr' ) ),
	);
	$name   = array(
		'win'  => gaffr_field( $labels, 'winName', __( 'Win', 'gaffr' ) ),
		'draw' => gaffr_field( $labels, 'drawName', __( 'Draw', 'gaffr' ) ),
		'loss' => gaffr_field( $labels, 'lossName', __( 'Loss', 'gaffr' ) ),
	);

	$items = '';
	foreach ( gaffr_rows( $attributes, 'results' ) as $row ) {
		$result = isset( $row['result'] ) && is_string( $row['result'] ) && isset( $letter[ $row['result'] ] ) ? $row['result'] : 'win';
		$detail = trim( gaffr_field( $row, 'opponent' ) . ' ' . gaffr_field( $row, 'score' ) );
		$class  = 'gaffr-form-guide__chip gaffr-form-guide__chip--' . $result;

		if ( '' === $detail ) {
			$items .= sprintf(
				'<li class="gaffr-form-guide__result"><span class="%1$s"><span aria-hidden="true">%2$s</span><span class="gaffr-visually-hidden">%3$s</span></span></li>',
				esc_attr( $class ),
				esc_html( $letter[ $result ] ),
				esc_html( $name[ $result ] )
			);
			continue;
		}

		$id     = wp_unique_id( 'gaffr-result-' );
		$items .= sprintf(
			'<li class="gaffr-form-guide__result"><button type="button" class="%1$s" popovertarget="%2$s"><span aria-hidden="true">%3$s</span><span class="gaffr-visually-hidden">%4$s</span></button><span class="gaffr-form-guide__detail" id="%2$s" popover>%5$s</span></li>',
			esc_attr( $class ),
			esc_attr( $id ),
			esc_html( $letter[ $result ] ),
			/* translators: 1: result, such as "Win", 2: opponent and score. */
			esc_html( sprintf( __( '%1$s, %2$s', 'gaffr' ), $name[ $result ], $detail ) ),
			esc_html( $detail )
		);
	}
	if ( '' === $items ) {
		return '';
	}

	$team = gaffr_field( $attributes, 'teamName' );
	return sprintf(
		'<div %1$s>%2$s<ol class="gaffr-form-guide__results" role="list" aria-label="%3$s">%4$s</ol></div>',
		get_block_wrapper_attributes(),
		gaffr_element( 'span', 'gaffr-form-guide__team', $team ),
		/* translators: %s: team name. */
		esc_attr( '' === $team ? __( 'Recent results, oldest first', 'gaffr' ) : sprintf( __( 'Recent results for %s, oldest first', 'gaffr' ), $team ) ),
		$items
	);
}
