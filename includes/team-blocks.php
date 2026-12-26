<?php
/**
 * Renders the blocks about teams and players: lineup, form guide, player card
 * and standings.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Split players into the lines of a formation.
 *
 * Mirrored in src/lineup/formation.js.
 *
 * @param string  $formation Numbers separated by hyphens, such as "4-3-3".
 * @param bool    $keeper    Whether the first player stands alone behind the lines.
 * @param array[] $players   Players, from the back line to the front.
 * @return array[] Players with x and y, in percent of the pitch.
 */
function gaffr_place_players( $formation, $keeper, $players ) {
	$lines = array_values( array_filter( array_map( 'absint', explode( '-', $formation ) ) ) );
	if ( $keeper ) {
		array_unshift( $lines, 1 );
	}
	$lines = $lines ? $lines : array( max( 1, count( $players ) ) );

	// More players than places: the rest join the front line.
	$lines[ count( $lines ) - 1 ] += max( 0, count( $players ) - array_sum( $lines ) );

	$placed = array();
	$total  = count( $players );
	$next   = 0;
	foreach ( $lines as $line => $size ) {
		for ( $place = 0; $place < $size && $next < $total; $place++ ) {
			$player      = $players[ $next++ ];
			$player['x'] = round( 100 * ( $place + 0.5 ) / $size, 2 );
			$player['y'] = count( $lines ) > 1 ? round( 90 - 80 * $line / ( count( $lines ) - 1 ), 2 ) : 50;
			$placed[]    = $player;
		}
	}
	return $placed;
}

/**
 * Render a player's number, name and note.
 *
 * @param array $player Player.
 * @return string
 */
function gaffr_render_lineup_player( $player ) {
	return gaffr_element( 'span', 'gaffr-lineup__number', gaffr_field( $player, 'number' ) )
		. ' <span class="gaffr-lineup__name">' . esc_html( gaffr_field( $player, 'name' ) )
		. ( '' === gaffr_field( $player, 'note' ) ? '' : ' <span class="gaffr-lineup__note">' . gaffr_minute( gaffr_field( $player, 'note' ) ) . '</span>' )
		. '</span>';
}

/**
 * Render the lineup block.
 *
 * @param array $attributes Block attributes.
 * @return string
 */
function gaffr_render_lineup( $attributes ) {
	$has_name = static function ( $player ) {
		return '' !== gaffr_field( $player, 'name' );
	};
	$team     = gaffr_field( $attributes, 'teamName' );
	$players  = gaffr_place_players( $attributes['formation'], $attributes['hasKeeper'], gaffr_rows( $attributes, 'players' ) );
	$players  = array_filter( $players, $has_name );
	$bench    = array_filter( gaffr_rows( $attributes, 'bench' ), $has_name );
	$coach    = gaffr_field( $attributes, 'coach' );
	if ( ! $players && ! $bench ) {
		return '';
	}

	$starters = '';
	foreach ( $players as $player ) {
		$starters .= sprintf(
			'<li class="gaffr-lineup__player" style="--gaffr-x:%1$s%%;--gaffr-y:%2$s%%">%3$s</li>',
			esc_attr( number_format( $player['x'], 2, '.', '' ) ),
			esc_attr( number_format( $player['y'], 2, '.', '' ) ),
			gaffr_render_lineup_player( $player )
		);
	}
	$substitutes = '';
	foreach ( $bench as $player ) {
		$substitutes .= '<li class="gaffr-lineup__substitute">' . gaffr_render_lineup_player( $player ) . '</li>';
	}

	$markings = 'soccer' === $attributes['pitch']
		? '<svg class="gaffr-lineup__markings" viewBox="0 0 300 380" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M0 190h300M75 380v-55h150v55M75 0v55h150V0M115 380v-20h70v20M115 0v20h70V0"/><circle cx="150" cy="190" r="38"/></svg>'
		: '';

	return sprintf(
		'<div %1$s><div class="gaffr-lineup__header">%2$s%3$s</div>%4$s%5$s%6$s</div>',
		get_block_wrapper_attributes( array( 'class' => 'has-pitch-' . sanitize_html_class( $attributes['pitch'] ) ) ),
		gaffr_element( 'p', 'gaffr-lineup__team', $team ),
		$attributes['showFormation'] ? gaffr_element( 'p', 'gaffr-lineup__formation', $attributes['formation'] ) : '',
		'' === $starters ? '' : sprintf(
			'<div class="gaffr-lineup__pitch">%1$s<ol class="gaffr-lineup__players" role="list" aria-label="%2$s">%3$s</ol></div>',
			$markings,
			/* translators: %s: team name. */
			esc_attr( '' === $team ? __( 'Starting lineup', 'gaffr' ) : sprintf( __( 'Starting lineup for %s', 'gaffr' ), $team ) ),
			$starters
		),
		'' === $substitutes ? '' : sprintf(
			'<div class="gaffr-lineup__bench"><p class="gaffr-lineup__bench-title">%1$s</p><ul class="gaffr-lineup__substitutes" role="list">%2$s</ul></div>',
			esc_html( gaffr_field( $attributes, 'benchLabel', __( 'Bench', 'gaffr' ) ) ),
			$substitutes
		),
		'' === $coach ? '' : sprintf(
			'<p class="gaffr-lineup__coach"><span class="gaffr-lineup__coach-label">%1$s</span> %2$s</p>',
			esc_html( gaffr_field( $attributes, 'coachLabel', __( 'Coach', 'gaffr' ) ) ),
			esc_html( $coach )
		)
	);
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

/**
 * Get the columns of a league table.
 *
 * Mirrored in src/standings/edit.js.
 *
 * @return array[] Short label and full name keyed by column.
 */
function gaffr_get_standings_columns() {
	return array(
		'played'     => array( _x( 'P', 'played', 'gaffr' ), __( 'Played', 'gaffr' ) ),
		'won'        => array( _x( 'W', 'won', 'gaffr' ), __( 'Won', 'gaffr' ) ),
		'drawn'      => array( _x( 'D', 'drawn', 'gaffr' ), __( 'Drawn', 'gaffr' ) ),
		'lost'       => array( _x( 'L', 'lost', 'gaffr' ), __( 'Lost', 'gaffr' ) ),
		'goals'      => array( _x( 'G', 'goals', 'gaffr' ), __( 'Goals for and against', 'gaffr' ) ),
		'difference' => array( _x( 'GD', 'goal difference', 'gaffr' ), __( 'Goal difference', 'gaffr' ) ),
		'points'     => array( _x( 'Pts', 'points', 'gaffr' ), __( 'Points', 'gaffr' ) ),
	);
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
	$columns = array_diff_key( gaffr_get_standings_columns(), array_flip( array_filter( (array) $attributes['hiddenColumns'], 'is_string' ) ) );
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
		$cells = '';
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
