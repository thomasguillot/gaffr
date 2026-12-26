<?php
/**
 * Renders the standings.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get the columns of a league table.
 *
 * Mirrored in src/standings/columns.js.
 *
 * @param array|null $sport Sport of the table. See gaffr_get_block_sport().
 * @return array[] Short label and full name keyed by column.
 */
function gaffr_get_standings_columns( $sport ) {
	return $sport && $sport['columns'] ? $sport['columns'] : array(
		'played'     => array( _x( 'P', 'played', 'gaffr' ), __( 'Played', 'gaffr' ) ),
		'won'        => array( _x( 'W', 'won', 'gaffr' ), __( 'Won', 'gaffr' ) ),
		'drawn'      => array( _x( 'D', 'drawn', 'gaffr' ), __( 'Drawn', 'gaffr' ) ),
		'lost'       => array( _x( 'L', 'lost', 'gaffr' ), __( 'Lost', 'gaffr' ) ),
		'for'        => array( _x( 'F', 'goals for', 'gaffr' ), __( 'Goals for', 'gaffr' ) ),
		'against'    => array( _x( 'A', 'goals against', 'gaffr' ), __( 'Goals against', 'gaffr' ) ),
		'difference' => array( _x( 'GD', 'goal difference', 'gaffr' ), __( 'Goal difference', 'gaffr' ) ),
		'points'     => array( _x( 'Pts', 'points', 'gaffr' ), __( 'Points', 'gaffr' ) ),
	);
}

/**
 * Work out the goal difference of a team from its goals for and against.
 *
 * Mirrored in src/standings/difference.js.
 *
 * @param array $row Row of the table.
 * @return string Such as "+17", or an empty string without both numbers.
 */
function gaffr_get_goal_difference( $row ) {
	$goals = array();
	foreach ( array( 'for', 'against' ) as $key ) {
		$number = gaffr_ascii_digits( gaffr_field( $row, $key ) );
		if ( ! preg_match( '/^\d+$/', $number ) ) {
			return '';
		}
		$goals[] = (int) $number;
	}
	$difference = $goals[0] - $goals[1];
	return $difference < 0 ? '−' . -$difference : ( $difference ? '+' : '' ) . $difference;
}

/**
 * Render the standings block.
 *
 * @param array $attributes Block attributes.
 * @return string
 */
function gaffr_render_standings( $attributes ) {
	$rows = array_filter(
		gaffr_rows( $attributes, 'rows' ),
		static function ( $row ) {
			return '' !== gaffr_field( $row, 'team' );
		}
	);
	if ( ! $rows ) {
		return '';
	}

	$labels  = (array) $attributes['labels'];
	$columns = array_diff_key( gaffr_get_standings_columns( gaffr_get_block_sport( $attributes ) ), array_flip( array_filter( (array) $attributes['hiddenColumns'], 'is_string' ) ) );
	$caption = gaffr_field( $attributes, 'caption', __( 'Standings', 'gaffr' ) );
	$zones   = array();
	foreach ( gaffr_rows( $attributes, 'zones' ) as $index => $zone ) {
		if ( '' !== gaffr_field( $zone, 'label' ) && ! empty( $zone['slug'] ) && is_string( $zone['slug'] ) ) {
			$zones[ $zone['slug'] ] = array( min( 4, $index + 1 ), gaffr_field( $zone, 'label' ) );
		}
	}

	$head = sprintf(
		'<th scope="col" class="gaffr-standings__position"><span class="gaffr-visually-hidden">%1$s</span></th><th scope="col" class="gaffr-standings__team">%2$s</th>',
		esc_html__( 'Position', 'gaffr' ),
		esc_html( gaffr_field( $labels, 'team', __( 'Team', 'gaffr' ) ) )
	);
	foreach ( $columns as $key => list( $short, $full ) ) {
		$head .= sprintf(
			'<th scope="col" class="gaffr-standings__%1$s"><span aria-hidden="true">%2$s</span><span class="gaffr-visually-hidden">%3$s</span></th>',
			esc_attr( $key ),
			esc_html( gaffr_field( $labels, $key, $short ) ),
			esc_html( gaffr_field( $labels, $key . 'Name', $full ) )
		);
	}

	$body = '';
	$used = array();
	foreach ( array_values( $rows ) as $index => $row ) {
		$zone = isset( $row['zone'] ) && is_string( $row['zone'] ) && isset( $zones[ $row['zone'] ] ) ? $zones[ $row['zone'] ] : null;
		if ( $zone ) {
			$used[ $row['zone'] ] = $zone;
		}
		$row  += array( 'difference' => '' );
		$cells = '';
		if ( '' === gaffr_field( $row, 'difference' ) ) {
			$row['difference'] = gaffr_get_goal_difference( $row );
		}
		foreach ( array_keys( $columns ) as $key ) {
			$cells .= sprintf( '<td class="gaffr-standings__%1$s">%2$s</td>', esc_attr( $key ), esc_html( gaffr_field( $row, $key, '–' ) ) );
		}
		$classes = array( 'gaffr-standings__row' );
		if ( $zone ) {
			$classes[] = 'gaffr-standings__row--zone-' . $zone[0];
		}
		if ( ! empty( $row['highlight'] ) ) {
			$classes[] = 'is-highlighted';
		}
		$body .= sprintf(
			'<tr class="%1$s"><td class="gaffr-standings__position">%2$s</td><th scope="row" class="gaffr-standings__team"><span class="gaffr-standings__team-inner">%3$s<span>%4$s</span></span>%5$s</th>%6$s</tr>',
			esc_attr( implode( ' ', $classes ) ),
			esc_html( number_format_i18n( $index + 1 ) ),
			gaffr_image( isset( $row['crest'] ) ? $row['crest'] : null, 'gaffr-standings__crest', 'thumbnail', true ),
			esc_html( gaffr_field( $row, 'team' ) ),
			$zone ? '<span class="gaffr-visually-hidden">, ' . esc_html( $zone[1] ) . '</span>' : '',
			$cells
		);
	}

	$legend = '';
	foreach ( array_intersect_key( $zones, $used ) as $zone ) {
		$legend .= sprintf( '<li class="gaffr-standings__zone gaffr-standings__zone--%1$d">%2$s</li>', $zone[0], esc_html( $zone[1] ) );
	}

	$caption_id = wp_unique_id( 'gaffr-standings-' );
	return sprintf(
		'<div %1$s><div class="gaffr-standings__scroll" role="region" aria-labelledby="%2$s" tabindex="0"><table class="gaffr-standings__table"><caption id="%2$s" class="gaffr-standings__caption"><span class="gaffr-standings__caption-text">%3$s</span></caption><thead><tr>%4$s</tr></thead><tbody>%5$s</tbody></table></div>%6$s</div>',
		get_block_wrapper_attributes(),
		esc_attr( $caption_id ),
		esc_html( $caption ),
		$head,
		$body,
		'' === $legend ? '' : '<ul class="gaffr-standings__legend" role="list" aria-hidden="true">' . $legend . '</ul>'
	);
}
