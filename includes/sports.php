<?php
/**
 * Sports that other plugins add.
 *
 * Soccer is built into the blocks and never comes through here.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get the sports that other plugins add.
 *
 * @return array[] {
 *     Keyed by slug.
 *
 *     @type array[] $columns    Heading and full name, keyed by column.
 *     @type array[] $formations Arrays with a label and places, keyed by formation.
 *     @type array   $field      Array with a label and shapes.
 * }
 */
function gaffr_get_sports() {
	/**
	 * Filters the sports, besides soccer, that blocks can be for.
	 *
	 * A block uses one only when its "sport" attribute has the slug, which a block
	 * variation or a pattern sets. Without the plugin that adds the sport, a block
	 * keeps its content and has no markings, and a table has the columns of soccer.
	 *
	 * @param array[] $sports Arrays keyed by slug, with any of these keys. "columns"
	 *                        are those of a table after the team, in order: arrays of a
	 *                        heading and a full name, keyed by slug. "goals",
	 *                        "difference" and "points" have a meaning when a table is
	 *                        pasted or sorted. "formations" are arrays with a "label" and
	 *                        "places", keyed by numbers with hyphens that add up to the
	 *                        players. The places are x and y of each player, in percent of
	 *                        the field from the top left. "field" has a "label" and
	 *                        "shapes": the markings in SVG, on a field of 300 by 380.
	 */
	$sports = (array) apply_filters( 'gaffr_sports', array() );

	$clean = array();
	foreach ( $sports as $slug => $sport ) {
		$slug = sanitize_key( $slug );
		if ( '' === $slug || 'soccer' === $slug || ! is_array( $sport ) ) {
			continue;
		}
		$clean[ $slug ] = array(
			'columns'    => array(),
			'formations' => array(),
			'field'      => array(
				'label'  => isset( $sport['field']['label'] ) ? (string) $sport['field']['label'] : '',
				'shapes' => isset( $sport['field']['shapes'] ) ? gaffr_clean_shapes( (string) $sport['field']['shapes'] ) : '',
			),
		);
		foreach ( isset( $sport['columns'] ) ? (array) $sport['columns'] : array() as $key => $column ) {
			if ( is_array( $column ) && 2 === count( $column ) ) {
				$clean[ $slug ]['columns'][ sanitize_key( $key ) ] = array_map( 'strval', array_values( $column ) );
			}
		}
		foreach ( isset( $sport['formations'] ) ? (array) $sport['formations'] : array() as $key => $formation ) {
			if ( is_array( $formation ) ) {
				$clean[ $slug ]['formations'][ (string) $key ] = array(
					'label'  => isset( $formation['label'] ) ? (string) $formation['label'] : (string) $key,
					'places' => isset( $formation['places'] ) ? array_values( (array) $formation['places'] ) : array(),
				);
			}
		}
	}
	return $clean;
}

/**
 * Leave only shapes in the markings of a field.
 *
 * Inside an SVG, because kses reads the tags as HTML without one, and would leave
 * them open.
 *
 * @param string $shapes SVG shapes.
 * @return string
 */
function gaffr_clean_shapes( $shapes ) {
	return preg_replace( '#^<svg>|</svg>$#', '', wp_kses( '<svg>' . $shapes . '</svg>', gaffr_svg_kses() ) );
}

/**
 * Get the sport of a block.
 *
 * @param array $attributes Block attributes.
 * @return array|null See gaffr_get_sports(). Null for soccer, and for a sport whose
 *                    plugin is turned off.
 */
function gaffr_get_block_sport( $attributes ) {
	if ( 'soccer' === $attributes['sport'] ) {
		return null;
	}
	$sports = gaffr_get_sports();
	return isset( $sports[ $attributes['sport'] ] ) ? $sports[ $attributes['sport'] ] : null;
}
