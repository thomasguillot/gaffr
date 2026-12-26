<?php
/**
 * Renders the match stats and each stat.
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
	$value = strtr(
		gaffr_ascii_digits( $value ),
		array(
			'٫' => '.',
			'٬' => ',',
			'．' => '.',
			'，' => ',',
		)
	);
	$value = preg_replace( '/,(?=\d{3}(\D|$))/', '', $value );
	$value = str_replace( ',', '.', $value );
	return preg_match( '/\d+(\.\d+)?/', $value, $match ) ? (float) $match[0] : 0.0;
}

/**
 * Render the match stat block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_match_stat( $attributes, $content, $block ) {
	$label = gaffr_field( $attributes, 'label' );
	$home  = gaffr_field( $attributes, 'home' );
	$away  = gaffr_field( $attributes, 'away' );
	if ( '' === $label || '' === $home . $away ) {
		return '';
	}
	$teams = gaffr_fill_team_names( gaffr_field( $block->context, 'gaffr/homeName' ), gaffr_field( $block->context, 'gaffr/awayName' ), $block );
	$home  = '' === $home ? '0' : $home;
	$away  = '' === $away ? '0' : $away;
	$share = gaffr_stat_number( $home );
	$total = $share + gaffr_stat_number( $away );
	$share = $total > 0 ? round( 100 * $share / $total, 2 ) : 50;

	return sprintf(
		'<li %1$s><span class="gaffr-visually-hidden">%2$s</span><div class="gaffr-match-stats__values" aria-hidden="true"><span class="gaffr-match-stats__value">%3$s</span><span class="gaffr-match-stats__label">%4$s</span><span class="gaffr-match-stats__value">%5$s</span></div><div class="gaffr-match-stats__bar" aria-hidden="true" style="--gaffr-share:%6$s%%"></div></li>',
		get_block_wrapper_attributes( array( 'class' => 'gaffr-match-stats__row' ) ),
		esc_html(
			sprintf(
				/* translators: 1: stat name, 2: home team, 3: home value, 4: away team, 5: away value. */
				__( '%1$s: %2$s %3$s, %4$s %5$s', 'gaffr' ),
				$label,
				$teams[0],
				$home,
				$teams[1],
				$away
			)
		),
		esc_html( $home ),
		esc_html( $label ),
		esc_html( $away ),
		esc_attr( number_format( $share, 2, '.', '' ) )
	);
}

/**
 * Render the match stats block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Rendered stats.
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_match_stats( $attributes, $content, $block ) {
	$items = gaffr_join_items( $content, 'li' );
	if ( '' === $items ) {
		return '';
	}
	list( $home, $away ) = gaffr_fill_team_names( gaffr_field( $attributes, 'homeName' ), gaffr_field( $attributes, 'awayName' ), $block );

	return sprintf(
		'<div %1$s><div class="gaffr-match-stats__sides" aria-hidden="true"><span class="gaffr-match-stats__side gaffr-match-stats__side--home">%2$s</span><span class="gaffr-match-stats__side gaffr-match-stats__side--away">%3$s</span></div><ul class="gaffr-match-stats__rows" role="list">%4$s</ul></div>',
		get_block_wrapper_attributes( gaffr_gap_style( $attributes ) ),
		esc_html( $home ),
		esc_html( $away ),
		$items
	);
}
