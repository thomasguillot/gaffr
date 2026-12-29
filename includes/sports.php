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
 *     @type string    $label    Name of the sport.
 *     @type ?string[] $kinds    Slugs of Gaffr's kinds without a sport to offer, or
 *                               null for all.
 *     @type array[] $units      What the sport counts in place of minutes: label, text, help
 *                               and lasts, keyed by slug. Empty for minutes.
 *     @type int[]   $ends       Minutes at which periods end. Empty for those of soccer.
 *     @type array[] $columns    Heading, full name, priority or null, and true for one with
 *                               text, keyed by column.
 *     @type array[] $formations Arrays with a label and places, keyed by formation. Places
 *                               are x and y of each player, or none.
 *     @type array   $field      Array with a label and shapes.
 *     @type ?array  $table      How a competition counts, or null for a sport without them.
 *                               See gaffr_clean_table_rules().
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
	 * The slug is the plain name of the sport, such as "rugby", and not that of the
	 * plugin: it is saved in the blocks, and another plugin for the sport can take over.
	 *
	 * @param array[] $sports Arrays keyed by slug, with any of these keys. "label" is the
	 *                        name of the sport, such as "Rugby". "columns"
	 *                        are those of a table after the team, in order: arrays keyed
	 *                        by slug, with a "short" heading and a "label" for the full
	 *                        name. On a narrow screen some columns do not show. An optional
	 *                        "priority" from 1 to 99 says which: the lowest goes first,
	 *                        and those with the same one go together. One with "text"
	 *                        set to true has words, such as the team of a driver, and
	 *                        not a number. On a narrow screen the first of them goes
	 *                        under the name. "for",
	 *                        "against", "goals" for both in one
	 *                        column, "difference" and "points" have a meaning when
	 *                        a table is pasted or sorted, and "team", "crest", "zone",
	 *                        "highlight", "form", "movement", "was" and "position"
	 *                        are not free. "formations" are arrays with a "label" and
	 *                        "places", keyed by numbers with hyphens that add up to the
	 *                        players. The places are x and y of each player, in percent of
	 *                        the field from the top left. "field" has a "label" and
	 *                        "shapes": the markings in SVG, on a field of 300 by 380.
	 *                        "kinds" are the slugs of Gaffr's own kinds without a sport,
	 *                        such as "update", that its live blogs and timelines offer:
	 *                        all of them by default, and none with an empty array.
	 *                        A listed optional one needs no new name.
	 *                        Kinds of other plugins are not affected.
	 *                        "units" are for a sport that does not count in minutes: arrays
	 *                        keyed by slug, of which a live blog uses the one in its "unit"
	 *                        attribute, or else the first. Each has a "label", such as
	 *                        "Lap", and a "text" with "%s", such as "Lap %s", for a number
	 *                        that is typed alone. Optional are a "help" that says what else
	 *                        can be typed, and "lasts": the seconds that a number is true
	 *                        for. Without it, that is until there is another one.
	 *                        "ends" are the minutes at which periods end, such as 40 and 80.
	 *                        One that ends without a minute then goes after its stoppage time.
	 *                        Without them, they are those of soccer.
	 *                        "table" says how a league counts. Without it, the sport has no
	 *                        competitions. "win", "draw" and "loss" are the points, which an
	 *                        editor can change. "numbers" are what is counted besides the
	 *                        score, such as tries: arrays keyed by slug, each with a "label"
	 *                        and "kinds", the slugs of the entries that add one for their
	 *                        team. In a match without a live blog they are typed. A column
	 *                        with the same slug adds them up. The slugs of columns that
	 *                        Gaffr fills itself, such as "points", are not free. "bonus" is a function that
	 *                        returns more points for a team. It gets the numbers of the team,
	 *                        with the "score", those of the other team, and an array with
	 *                        the "side", the "status" and the "options" that are on.
	 *                        "bonus_column" is the column that adds these points up.
	 *                        "options" are rules that an editor can turn off: labels keyed
	 *                        by slug. "order" lists the columns that decide the order, the
	 *                        first one first: "points", "difference" and "for" by default.
	 *                        "words" are the "score", such as "Points", the "order" after the
	 *                        points, such as "Points difference, then points scored", and the
	 *                        "round" with "%s", such as "Round %s". "lasts" are the seconds
	 *                        after which a match that nobody has closed is taken for over.
	 *                        Without it, that is three hours.
	 *                        Other keys are ignored.
	 */
	$sports = (array) apply_filters( 'gaffr_sports', array() );

	$text  = static fn( $values, $key, $fallback = '' ) => is_array( $values ) && isset( $values[ $key ] ) && is_scalar( $values[ $key ] ) ? (string) $values[ $key ] : $fallback;
	$clean = array();
	foreach ( $sports as $slug => $sport ) {
		$slug = sanitize_key( $slug );
		if ( '' === $slug || 'soccer' === $slug || ! is_array( $sport ) ) {
			continue;
		}
		$sport         += array_fill_keys( array( 'units', 'columns', 'formations', 'field' ), array() );
		$clean[ $slug ] = array(
			'label'      => $text( $sport, 'label', $slug ),
			'units'      => array(),
			'kinds'      => isset( $sport['kinds'] ) && is_array( $sport['kinds'] ) ? array_values( array_map( 'sanitize_key', array_filter( $sport['kinds'], 'is_string' ) ) ) : null,
			'ends'       => isset( $sport['ends'] ) ? array_values( array_filter( array_map( 'intval', array_filter( (array) $sport['ends'], 'is_numeric' ) ), static fn( $end ) => $end > 0 && $end < 1000 ) ) : array(),
			'columns'    => array(),
			'formations' => array(),
			'field'      => array(
				'label'  => $text( $sport['field'], 'label' ),
				'shapes' => gaffr_clean_shapes( $text( $sport['field'], 'shapes' ) ),
			),
			'table'      => gaffr_clean_table_rules( $sport['table'] ?? null ),
		);
		foreach ( (array) $sport['units'] as $key => $unit ) {
			$key   = sanitize_key( $key );
			$label = $text( $unit, 'label' );
			if ( '' !== $key && '' !== $label && str_contains( $text( $unit, 'text' ), '%s' ) ) {
				$clean[ $slug ]['units'][ $key ] = array(
					'label' => $label,
					'text'  => $text( $unit, 'text' ),
					'help'  => $text( $unit, 'help' ),
					'lasts' => max( 0, (int) $text( $unit, 'lasts', '0' ) ),
				);
			}
		}
		foreach ( (array) $sport['columns'] as $key => $column ) {
			$key   = sanitize_key( $key );
			$label = $text( $column, 'label' );
			// Standings keeps these in a row, or has a column of its own with the name.
			if ( '' !== $label && ! in_array( $key, array( '', 'team', 'crest', 'zone', 'highlight', 'form', 'movement', 'was', 'position' ), true ) ) {
				$clean[ $slug ]['columns'][ $key ] = array(
					$text( $column, 'short', $label ),
					$label,
					isset( $column['priority'] ) && is_numeric( $column['priority'] ) ? max( 1, min( 99, (int) $column['priority'] ) ) : null,
				);
				if ( ! empty( $column['text'] ) ) {
					$clean[ $slug ]['columns'][ $key ][] = true;
				}
			}
		}
		foreach ( (array) $sport['formations'] as $key => $formation ) {
			if ( is_array( $formation ) ) {
				$clean[ $slug ]['formations'][ (string) $key ] = array(
					'label'  => $text( $formation, 'label', (string) $key ),
					'places' => gaffr_clean_places( isset( $formation['places'] ) ? $formation['places'] : array() ),
				);
			}
		}
	}
	return $clean;
}

/**
 * Check the places of a formation. With one that is wrong, the players go in rows.
 *
 * @param mixed $places Places.
 * @return array[] x and y of each player, or an empty array.
 */
function gaffr_clean_places( $places ) {
	$clean = array();
	foreach ( is_array( $places ) ? $places : array() as $place ) {
		if ( ! is_array( $place ) || ! isset( $place[0], $place[1] ) || ! is_numeric( $place[0] ) || ! is_numeric( $place[1] ) ) {
			return array();
		}
		$clean[] = array( (float) $place[0], (float) $place[1] );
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
