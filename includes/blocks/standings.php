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
 * @return array[] Short label and full name keyed by column, and for another sport its
 *                 priority or null.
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
 * Get the class of a column. One that a sport adds has a prefix, so that no name of it
 * can be the class of a part of the table.
 *
 * Mirrored in src/standings/columns.js.
 *
 * @param string $key Column key.
 * @return string
 */
function gaffr_get_column_class( $key ) {
	$is_own = 'form' === $key || 'goals' === $key || array_key_exists( $key, gaffr_get_standings_columns( null ) );
	return ( $is_own ? 'gaffr-standings__' : 'gaffr-standings__column--' ) . $key;
}

/**
 * Count for how many columns a table needs room before each of its columns shows.
 *
 * The points always show. The others come back as the table gets wider, those with the
 * highest priority first, and those with the same one together.
 *
 * Mirrored in src/standings/room.js.
 *
 * @param array[] $columns Columns that are on. See gaffr_get_standings_columns().
 * @param int[]   $sizes   For how many columns one with text takes room, keyed by column.
 * @return int[] Number of columns, keyed by column.
 */
function gaffr_get_standings_room( $columns, $sizes = array() ) {
	$own        = array(
		'difference' => 90,
		'played'     => 80,
		'won'        => 70,
		'drawn'      => 70,
		'lost'       => 70,
		'for'        => 40,
		'against'    => 40,
		'goals'      => 40,
	);
	$priorities = array();
	foreach ( array_keys( $columns ) as $index => $key ) {
		// One that says nothing comes back by itself, between the wins and the goals.
		$priorities[ $key ] = 'points' === $key ? 100 : ( $columns[ $key ][2] ?? $own[ $key ] ?? 60 - $index / 100 );
	}
	$room = array();
	foreach ( $priorities as $key => $priority ) {
		$room[ $key ] = 0;
		foreach ( $priorities as $other => $others ) {
			if ( $others >= $priority ) {
				$room[ $key ] += $sizes[ $other ] ?? ( 'goals' === $other ? 2 : 1 );
			}
		}
	}
	return $room;
}

/**
 * Count for how many columns with a number each one with text takes room, from its longest
 * text.
 *
 * Mirrored in src/standings/room.js.
 *
 * @param array[] $columns Columns that are on. See gaffr_get_standings_columns().
 * @param array[] $rows    Rows of the table.
 * @param array   $labels  Headings that were renamed.
 * @return int[] Keyed by column.
 */
function gaffr_get_text_sizes( $columns, $rows, $labels ) {
	$sizes = array();
	foreach ( $columns as $key => $column ) {
		if ( empty( $column[3] ) ) {
			continue;
		}
		$texts   = array_map( static fn( $row ) => gaffr_field( $row, $key ), array_values( $rows ) );
		$texts[] = gaffr_field( $labels, $key, $column[0] );

		$sizes[ $key ] = max( 1, (int) ceil( 0.24 * max( array_map( 'mb_strlen', $texts ) ) ) );
	}
	return $sizes;
}

/**
 * Get the narrowest block, in em, in which a number of columns fits next to the teams.
 *
 * A word of up to 13 letters in a name stays in one piece. The stylesheet has a container
 * query for each width that this can return, and the size of the text.
 *
 * Mirrored in src/standings/room.js.
 *
 * @param int   $count Number of columns.
 * @param array $with  Whether there is "movement", are "crests", and has "form" a column.
 * @return int
 */
function gaffr_get_standings_width( $count, $with ) {
	$form = empty( $with['form'] ) ? 0 : 1;
	// In em of the text: the position with the longest word, and the numbers.
	$size = 9.5 + 1.55 * $count + 6 * $form;
	if ( ! empty( $with['movement'] ) ) {
		$size += 1.15;
	}
	if ( ! empty( $with['crests'] ) ) {
		$size += 2;
	}
	// Three numbers are worth a name on two lines. More of them are not.
	if ( $count > 3 || $form ) {
		$size += 2.5;
	}
	for ( $width = 11; $width < 60; $width += $width < 24 ? 1 : 2 ) {
		$text = max( 0.8125, min( 1, 0.55 + 0.018 * $width ) );
		$gap  = max( 0.45, min( 0.7, 0.03 * $width ) );
		if ( $size * $text + 1.1 + ( $count + $form ) * $gap <= $width ) {
			break;
		}
	}
	return $width;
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
 * Render the last results of a team, oldest first.
 *
 * @param array $row Row of the table.
 * @return string HTML.
 */
function gaffr_render_standings_form( $row ) {
	$results = array(
		'W' => 'win',
		'D' => 'draw',
		'L' => 'loss',
	);
	$names   = array(
		'win'  => _x( 'won', 'result', 'gaffr' ),
		'draw' => _x( 'drawn', 'result', 'gaffr' ),
		'loss' => _x( 'lost', 'result', 'gaffr' ),
	);
	$letters = gaffr_get_results();
	$chips   = '';
	$heard   = '';
	// The letters of a language are for the page. Saved are always these.
	preg_match_all( '/[WDL]/', gaffr_field( $row, 'form' ), $form );
	$form = array_slice( $form[0], -5 );
	foreach ( $form as $code ) {
		$result = $results[ $code ];
		$chips .= gaffr_render_result( $result, $letters[ $result ][0] );
		/* translators: 1: such as "2 goals", 2: such as "yellow card". */
		$heard = '' === $heard ? $names[ $result ] : sprintf( __( '%1$s, %2$s', 'gaffr' ), $heard, $names[ $result ] );
	}
	if ( ! $form ) {
		return '–';
	}
	$heard = 5 === count( $form )
		/* translators: %s: results, oldest first, such as "won, won, drawn, lost, won". */
		? sprintf( __( 'Last five: %s', 'gaffr' ), $heard )
		/* translators: %s: up to four results, oldest first, such as "won, drawn". */
		: sprintf( __( 'Last results: %s', 'gaffr' ), $heard );
	return '<span class="gaffr-standings__results">' . $chips . '<span class="gaffr-visually-hidden">' . esc_html( $heard ) . '</span></span>';
}

/**
 * Get the names of the icons for the movements of teams.
 *
 * @return string[] Icon names keyed by direction.
 */
function gaffr_get_movement_icons() {
	return array(
		'up'   => 'moved-up',
		'down' => 'moved-down',
		'same' => 'not-moved',
	);
}

/**
 * Get how the teams have moved: as typed, or else since the last round.
 *
 * The editor keeps the place that a team had before the round in "was". Teams that were
 * not there before are left out, and do not move the others.
 *
 * Mirrored in src/standings/movement.js.
 *
 * @param array[] $rows Rows of the table that have a team.
 * @return array[] "up", "down" or "same", and by how many places or null when that is not
 *                 known, keyed as the rows. Without teams that have no movement.
 */
function gaffr_get_movements( $rows ) {
	$before = array();
	foreach ( $rows as $index => $row ) {
		if ( isset( $row['was'] ) && is_array( $row['was'] ) && isset( $row['was'][0] ) && is_numeric( $row['was'][0] ) ) {
			$before[ $index ] = (int) $row['was'][0];
		}
	}
	$now = array_flip( array_keys( $before ) );
	asort( $before );
	$before     = array_flip( array_keys( $before ) );
	$directions = array(
		'+' => 'up',
		'-' => 'down',
		''  => 'same',
	);
	$movements  = array();
	foreach ( $rows as $index => $row ) {
		if ( preg_match( '/^([+-]?)(\d{0,2})$/', gaffr_field( $row, 'movement' ), $typed ) && '' !== $typed[0] ) {
			$movements[ $index ] = array( $directions[ $typed[1] ], '' === $typed[2] ? null : (int) $typed[2] );
		} elseif ( isset( $before[ $index ] ) ) {
			$places              = $before[ $index ] - $now[ $index ];
			$movements[ $index ] = array( 0 === $places ? 'same' : ( $places > 0 ? 'up' : 'down' ), abs( $places ) );
		}
	}
	return $movements;
}

/**
 * Get how a team has moved in words.
 *
 * @param int $places Number of places, less than 0 for down.
 * @return string
 */
function gaffr_get_movement_label( $places ) {
	if ( ! $places ) {
		return __( 'No change', 'gaffr' );
	}
	$count = abs( $places );
	/* translators: %s: number of places. */
	$up = _n( 'Up %s place', 'Up %s places', $count, 'gaffr' );
	/* translators: %s: number of places. */
	$down = _n( 'Down %s place', 'Down %s places', $count, 'gaffr' );
	return sprintf( $places > 0 ? $up : $down, number_format_i18n( $count ) );
}

/**
 * Render how a team has moved.
 *
 * @param array|null $movement See gaffr_get_movements(). Null to keep the space.
 * @return string HTML.
 */
function gaffr_render_movement( $movement ) {
	if ( ! $movement ) {
		return ' <span class="gaffr-standings__movement"></span>';
	}
	list( $direction, $places ) = $movement;

	$label = null === $places && 'same' !== $direction
		? ( 'up' === $direction ? __( 'Up', 'gaffr' ) : __( 'Down', 'gaffr' ) )
		: gaffr_get_movement_label( 'same' === $direction ? 0 : ( 'up' === $direction ? $places : -$places ) );
	return sprintf(
		' <span class="gaffr-standings__movement gaffr-standings__movement--%1$s">%2$s<span class="gaffr-visually-hidden">%3$s</span></span>',
		$direction,
		gaffr_icon( gaffr_get_movement_icons()[ $direction ] ),
		esc_html( $label )
	);
}

/**
 * Render when a table last changed, in the format, language and time zone of the site.
 *
 * @param int $time Unix timestamp.
 * @return string HTML.
 */
function gaffr_render_standings_updated( $time ) {
	// The clock of an editor's device can be ahead.
	$time = min( $time, time() );
	return sprintf(
		'<figcaption class="gaffr-standings__updated wp-element-caption">%s</figcaption>',
		sprintf(
			/* translators: %s: date and time. */
			esc_html__( 'Last updated %s', 'gaffr' ),
			sprintf(
				'<time datetime="%1$s">%2$s</time>',
				esc_attr( gmdate( 'c', $time ) ),
				/* translators: 1: date, 2: time. */
				esc_html( sprintf( __( '%1$s at %2$s', 'gaffr' ), wp_date( get_option( 'date_format' ), $time ), wp_date( get_option( 'time_format' ), $time ) ) )
			)
		)
	);
}

/**
 * Get what a table that follows a competition shows.
 *
 * @param array $attributes Block attributes.
 * @return array|null Data, competition and matches of the post. See
 *                    gaffr_build_competition_updates(). Null when there is no table for
 *                    readers.
 */
function gaffr_get_standings_source( $attributes ) {
	$competition_id = gaffr_get_block_competition( $attributes, gaffr_get_rendered_content( (int) get_the_ID() ) );
	if ( ! gaffr_is_competition_public( $competition_id ) ) {
		return null;
	}
	$data = gaffr_get_competition_updates( $competition_id )['data'];
	return $data['table'] ? array( $data, gaffr_get_competition( $competition_id ), gaffr_get_matches_here( $competition_id, (int) get_the_ID() ) ) : null;
}

/**
 * Fill in the attributes of a table from a competition, in place of what was typed.
 *
 * @param array   $attributes  Block attributes.
 * @param array   $data        See gaffr_build_competition_updates().
 * @param array   $competition See gaffr_clean_competition().
 * @param array[] $here        Matches that the post is about.
 * @return array
 */
function gaffr_fill_standings( $attributes, $data, $competition, $here ) {
	$teams = gaffr_get_teams( $competition );
	$own   = array_merge( array_column( $here, 'home' ), array_column( $here, 'away' ) );
	$rows  = array();
	foreach ( $data['table']['rows'] as $row ) {
		$rows[] = array(
			'team'      => esc_html( $row['name'] ),
			'crest'     => $teams[ $row['id'] ]['crest'] ?? array(),
			'zone'      => $row['zone'] ? 'place-' . $row['zone'][0] : '',
			'highlight' => in_array( $row['id'], $own, true ),
			'movement'  => ( $row['moved'] > 0 ? '+' : '' ) . $row['moved'],
			'key'       => $row['id'],
			'playing'   => $row['playing'],
			'level'     => $row['level'],
		) + $row['cells'];
	}
	$zones = array();
	foreach ( range( 0, 3 ) as $index ) {
		$zones[] = array(
			'slug'  => 'place-' . ( $index + 1 ),
			'label' => esc_html( $competition['zones'][ $index ]['label'] ?? '' ),
		);
	}
	return array(
		'sport'       => $competition['sport'],
		'caption'     => '' === gaffr_field( $attributes, 'caption' ) ? esc_html( $data['title'] ) : $attributes['caption'],
		'rows'        => $rows,
		'zones'       => $zones,
		'showForm'    => false,
		'showUpdated' => false,
	) + $attributes;
}

/**
 * Render the standings block.
 *
 * @param array         $attributes Block attributes.
 * @param string        $content    Saved content (unused).
 * @param WP_Block|null $block      Block instance (unused).
 * @param array|null    $preview    For the editor of a competition: what the table follows.
 *                                  See gaffr_get_standings_source().
 * @return string
 */
function gaffr_render_standings( $attributes, $content = '', $block = null, $preview = null ) {
	$source = $preview ?? ( 'competition' === $attributes['source'] ? gaffr_get_standings_source( $attributes ) : null );
	if ( $source ) {
		$attributes = gaffr_fill_standings( $attributes, ...$source );
	} elseif ( 'competition' === $attributes['source'] ) {
		return '';
	}
	$has_dots = $source && $attributes['showPlaying'];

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

	$head      = sprintf(
		'<th scope="col" class="gaffr-standings__position"><span class="gaffr-visually-hidden">%1$s</span></th><th scope="col" class="gaffr-standings__team">%2$s</th>',
		esc_html__( 'Position', 'gaffr' ),
		esc_html( gaffr_field( $labels, 'team', __( 'Team', 'gaffr' ) ) )
	);
	$movements = $attributes['showMovement'] ? gaffr_get_movements( array_values( $rows ) ) : array();

	$with  = array(
		'movement' => (bool) $movements,
		'crests'   => (bool) array_filter( $rows, static fn( $row ) => ! empty( $row['crest']['url'] ) ),
	);
	$sizes = gaffr_get_text_sizes( $columns, $rows, $labels );
	$room  = gaffr_get_standings_room( $columns, $sizes );
	$table = 'gaffr-standings__table';
	if ( $attributes['showForm'] ) {
		$form   = _x( 'Form', 'last results', 'gaffr' );
		$table .= ' gaffr-standings__table--form-' . gaffr_get_standings_width( $room ? max( $room ) : 0, $with + array( 'form' => true ) );
		unset( $room['form'] );

		$columns['form'] = array( $form, $form );
	}
	// Under a team name on a phone, a cell is laid out as a block, and browsers then need to
	// be told that it is one.
	$roles   = array( 'form' => array( ' role="columnheader"', ' role="cell"' ) );
	$classes = array();
	foreach ( $columns as $key => list( $short, $full ) ) {
		$classes[ $key ] = gaffr_get_column_class( $key );
		if ( isset( $room[ $key ] ) && $room[ $key ] > 1 ) {
			$classes[ $key ] .= ' gaffr-standings__room--' . gaffr_get_standings_width( $room[ $key ], $with );
		}
		if ( isset( $sizes[ $key ] ) ) {
			$classes[ $key ] .= ' is-text';
		}
		$head .= sprintf(
			'<th scope="col" class="%1$s"%4$s><span aria-hidden="true">%2$s</span><span class="gaffr-visually-hidden">%3$s</span></th>',
			esc_attr( $classes[ $key ] ),
			esc_html( gaffr_field( $labels, $key, $short ) ),
			esc_html( gaffr_field( $labels, $key . 'Name', $full ) ),
			$roles[ $key ][0] ?? ''
		);
	}

	// In a table without room for it, the first text goes under the name.
	$detail = (string) array_key_first( $sizes );
	$body   = '';
	$used   = array();
	$rows   = array_values( $rows );
	foreach ( $rows as $index => $row ) {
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
			$cells .= sprintf(
				'<td class="%1$s"%3$s>%2$s</td>',
				esc_attr( $classes[ $key ] ),
				'form' === $key && $attributes['showForm'] ? gaffr_render_standings_form( $row ) : esc_html( gaffr_field( $row, $key, '–' ) ),
				$roles[ $key ][1] ?? ''
			);
		}
		$name = esc_html( gaffr_field( $row, 'team' ) );
		$more = '' === $detail ? '' : gaffr_field( $row, $detail );
		if ( '' !== $more && $room[ $detail ] > 1 ) {
			$name .= sprintf(
				'<span class="gaffr-standings__detail gaffr-standings__detail--%1$d"><span class="gaffr-visually-hidden">, </span>%2$s</span>',
				gaffr_get_standings_width( $room[ $detail ], $with ),
				esc_html( $more )
			);
		}
		if ( $has_dots ) {
			// The word joiner keeps the dot on the line of the last word.
			$name .= sprintf(
				'<span class="gaffr-standings__playing"%1$s>&#8288;<span class="gaffr-visually-hidden">, %2$s</span></span>',
				$row['playing'] ? '' : ' data-off',
				esc_html__( 'playing now', 'gaffr' )
			);
		}
		$row_classes = array( 'gaffr-standings__row' );
		if ( $zone ) {
			$row_classes[] = 'gaffr-standings__row--zone-' . $zone[0];
		}
		if ( ! empty( $row['highlight'] ) ) {
			$row_classes[] = 'is-highlighted';
		}
		$body .= sprintf(
			'<tr class="%1$s"%7$s><td class="gaffr-standings__position">%2$s</td><th scope="row" class="gaffr-standings__team"><span class="gaffr-standings__team-inner">%3$s<span>%4$s</span></span>%5$s</th>%6$s</tr>',
			esc_attr( implode( ' ', $row_classes ) ),
			esc_html( number_format_i18n( $index + 1 ) ) . ( $movements ? gaffr_render_movement( $movements[ $index ] ?? null ) : '' ),
			gaffr_image( isset( $row['crest'] ) ? $row['crest'] : null, 'gaffr-standings__crest', 'thumbnail', true ),
			$source ? '<span class="gaffr-standings__name">' . esc_html( gaffr_field( $row, 'team' ) ) . '</span>' . substr( $name, strlen( esc_html( gaffr_field( $row, 'team' ) ) ) ) : $name,
			$zone || $source ? '<span class="gaffr-visually-hidden' . ( $source ? ' gaffr-standings__zone-name' : '' ) . '">' . ( $zone ? ', ' . esc_html( $zone[1] ) : '' ) . '</span>' : '',
			$cells,
			$source ? ' data-gaffr-key="' . esc_attr( $row['key'] ) . '"' . ( $preview && $row['level'] ? ' data-gaffr-level' : '' ) : ''
		);
	}

	$legend = '';
	foreach ( array_intersect_key( $zones, $used ) as $zone ) {
		$legend .= sprintf( '<li class="gaffr-standings__zone gaffr-standings__zone--%1$d">%2$s</li>', $zone[0], esc_html( $zone[1] ) );
	}

	if ( $has_dots ) {
		$legend .= sprintf( '<li class="gaffr-standings__zone gaffr-standings__legend-playing"%1$s><span class="gaffr-standings__dot"></span>%2$s</li>', $source[0]['table']['isLive'] ? '' : ' data-off', esc_html__( 'Playing now', 'gaffr' ) );
	}
	$notes = $source ? sprintf( '<ul class="gaffr-standings__notes" role="list"%1$s>%2$s</ul>', '' === $source[0]['table']['notes'] ? ' hidden' : '', $source[0]['table']['notes'] ) : '';
	$stand = $source ? '<span class="gaffr-standings__stand">' . $source[0]['table']['stand'] . '</span>' : '';

	$caption_id = wp_unique_id( 'gaffr-standings-' );
	$updated    = $attributes['showUpdated'] && isset( $attributes['updated'] ) ? (int) $attributes['updated'] : 0;
	$updated    = $updated > 0 ? gaffr_render_standings_updated( $updated ) : '';
	// As core does for a block with a caption. Named by its title, and not by the time.
	$wrapper = '' === $updated ? array( 'div', '' ) : array( 'figure', ' aria-labelledby="' . esc_attr( $caption_id ) . '"' );
	return sprintf(
		'<%7$s %1$s%8$s><div class="gaffr-standings__scroll" role="region" aria-labelledby="%2$s" tabindex="0"><table class="%10$s"><caption id="%2$s" class="gaffr-standings__caption">%3$s</caption><thead><tr>%4$s</tr></thead><tbody>%5$s</tbody></table></div>%6$s%9$s</%7$s>',
		$preview ? 'class="wp-block-gaffr-standings"' : get_block_wrapper_attributes( $source ? gaffr_follow_competition( $source[1]['id'], $source[0], array_column( $source[2], 'id' ) ) : array() ),
		esc_attr( $caption_id ),
		$source ? gaffr_element( 'span', 'gaffr-standings__title', $caption ) . $stand : esc_html( $caption ),
		$head,
		$body,
		'' === $legend ? '' : '<ul class="gaffr-standings__legend" role="list" aria-hidden="true">' . $legend . '</ul>' . $notes,
		$wrapper[0],
		$wrapper[1],
		$updated,
		esc_attr( $table )
	);
}
