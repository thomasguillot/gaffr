<?php
/**
 * Renders the player card.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Render the player card block.
 *
 * @param array $attributes Block attributes.
 * @return string
 */
function gaffr_render_player_card( $attributes ) {
	$name = gaffr_field( $attributes, 'name' );
	if ( '' === $name ) {
		return '';
	}

	$stats = '';
	foreach ( gaffr_rows( $attributes, 'stats' ) as $row ) {
		$label = gaffr_field( $row, 'label' );
		if ( '' !== $label ) {
			$stats .= sprintf(
				'<div class="gaffr-player-card__stat"><dt>%1$s</dt><dd>%2$s</dd></div>',
				esc_html( $label ),
				esc_html( gaffr_field( $row, 'value', '–' ) )
			);
		}
	}
	$number = gaffr_field( $attributes, 'number' );

	return sprintf(
		'<div %1$s>%2$s<div class="gaffr-player-card__body"><p class="gaffr-player-card__heading">%3$s%4$s</p>%5$s%6$s</div></div>',
		get_block_wrapper_attributes(),
		gaffr_image( $attributes['photo'], 'gaffr-player-card__photo', 'medium_large' ),
		/* translators: read before a player's shirt number. */
		'' === $number ? '' : sprintf( '<span class="gaffr-player-card__number"><span class="gaffr-visually-hidden">%s </span>', esc_html__( 'Number', 'gaffr' ) ) . esc_html( $number ) . '</span> ',
		gaffr_element( 'span', 'gaffr-player-card__name', $name ),
		gaffr_element( 'p', 'gaffr-player-card__position', implode( ' · ', array_filter( array( gaffr_field( $attributes, 'position' ), gaffr_field( $attributes, 'team' ) ) ) ) ),
		'' === $stats ? '' : '<dl class="gaffr-player-card__stats">' . $stats . '</dl>'
	);
}
