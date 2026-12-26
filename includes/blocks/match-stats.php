<?php
/**
 * Renders the match stats.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Read the number in a stat such as "58%" or "1,204".
 *
 * @param string $value Stat as typed.
 * @return float
 */
function gaffr_stat_number( $value ) {
	$value = preg_replace( '/,(?=\d{3}(\D|$))/', '', $value );
	$value = str_replace( ',', '.', $value );
	return preg_match( '/\d+(\.\d+)?/', $value, $match ) ? (float) $match[0] : 0.0;
}

/**
 * Render the match stats block.
 *
 * @param array $attributes Block attributes.
 * @return string
 */
function gaffr_render_match_stats( $attributes ) {
	$home  = gaffr_field( $attributes, 'homeName', __( 'Home', 'gaffr' ) );
	$away  = gaffr_field( $attributes, 'awayName', __( 'Away', 'gaffr' ) );
	$items = '';

	foreach ( gaffr_rows( $attributes, 'rows' ) as $row ) {
		$label      = gaffr_field( $row, 'label' );
		$home_value = gaffr_field( $row, 'home', '0' );
		$away_value = gaffr_field( $row, 'away', '0' );
		if ( '' === $label ) {
			continue;
		}
		$home_number = gaffr_stat_number( $home_value );
		$total       = $home_number + gaffr_stat_number( $away_value );
		$share       = $total > 0 ? round( 100 * $home_number / $total, 2 ) : 50;

		$items .= sprintf(
			'<li class="gaffr-match-stats__row"><span class="gaffr-visually-hidden">%1$s</span><div class="gaffr-match-stats__values" aria-hidden="true"><span class="gaffr-match-stats__value">%2$s</span><span class="gaffr-match-stats__label">%3$s</span><span class="gaffr-match-stats__value">%4$s</span></div><div class="gaffr-match-stats__bar" aria-hidden="true" style="--gaffr-share:%5$s%%"></div></li>',
			/* translators: 1: stat name, 2: home team, 3: home value, 4: away team, 5: away value. */
			esc_html( sprintf( __( '%1$s: %2$s %3$s, %4$s %5$s', 'gaffr' ), $label, $home, $home_value, $away, $away_value ) ),
			esc_html( $home_value ),
			esc_html( $label ),
			esc_html( $away_value ),
			esc_attr( number_format( $share, 2, '.', '' ) )
		);
	}
	if ( '' === $items ) {
		return '';
	}

	return sprintf(
		'<div %1$s><div class="gaffr-match-stats__sides" aria-hidden="true"><span class="gaffr-match-stats__side gaffr-match-stats__side--home">%2$s</span><span class="gaffr-match-stats__side gaffr-match-stats__side--away">%3$s</span></div><ul class="gaffr-match-stats__rows" role="list">%4$s</ul></div>',
		get_block_wrapper_attributes(),
		esc_html( $home ),
		esc_html( $away ),
		$items
	);
}
