<?php
/**
 * Renders the lineup.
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

	// Empty places left over from a larger formation.
	$total = array_sum( $lines );
	for ( $last = count( $players ) - 1; $last >= $total; $last-- ) {
		if ( gaffr_is_captain( $players[ $last ] ) || '' !== gaffr_field( $players[ $last ], 'number' ) . gaffr_field( $players[ $last ], 'name' ) . gaffr_field( $players[ $last ], 'note' ) ) {
			break;
		}
		unset( $players[ $last ] );
	}

	// More players than places: the rest join the front line.
	$lines[ count( $lines ) - 1 ] += max( 0, count( $players ) - $total );

	$placed = array();
	$count  = count( $players );
	$next   = 0;
	foreach ( $lines as $line => $size ) {
		for ( $place = 0; $place < $size && $next < $count; $place++ ) {
			$player      = $players[ $next++ ];
			$player['x'] = round( 100 * ( $place + 0.5 ) / $size, 2 );
			$player['y'] = count( $lines ) > 1 ? round( 90 - 80 * $line / ( count( $lines ) - 1 ), 2 ) : 50;
			$placed[]    = $player;
		}
	}
	return $placed;
}

/**
 * Whether a player is marked as the captain.
 *
 * @param array $player Player.
 * @return bool
 */
function gaffr_is_captain( $player ) {
	return isset( $player['captain'] ) && true === $player['captain'];
}

/**
 * Render a player's number, name and note.
 *
 * @param array $player     Player.
 * @param bool  $is_captain Whether to show the player as the captain.
 * @return string
 */
function gaffr_render_lineup_player( $player, $is_captain ) {
	$name = esc_html( gaffr_field( $player, 'name' ) );
	if ( $is_captain ) {
		$name = sprintf(
			'<span class="gaffr-lineup__captain">%1$s</span><span class="gaffr-lineup__armband"> <span aria-hidden="true">%2$s</span> <span class="gaffr-visually-hidden">%3$s</span></span>',
			$name,
			esc_html_x( 'C', 'captain, one letter in a badge', 'gaffr' ),
			esc_html__( 'Captain', 'gaffr' )
		);
	}
	return gaffr_element( 'span', 'gaffr-lineup__number', gaffr_field( $player, 'number' ) )
		. ' <span class="gaffr-lineup__name">' . $name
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
	$has_name  = static function ( $player ) {
		return '' !== gaffr_field( $player, 'name' );
	};
	$team      = gaffr_field( $attributes, 'teamName' );
	$formation = '' === $attributes['formation'] ? '4-3-3' : $attributes['formation'];
	$players   = gaffr_place_players( $formation, $attributes['hasKeeper'], gaffr_rows( $attributes, 'players' ) );
	$players   = array_filter( $players, $has_name );
	$bench     = $attributes['showBench'] ? array_filter( gaffr_rows( $attributes, 'bench' ), $has_name ) : array();
	$coach     = $attributes['showCoach'] ? gaffr_field( $attributes, 'coach' ) : '';
	if ( ! $players && ! $bench ) {
		return '';
	}

	$has_captain   = false;
	$render_player = static function ( $player ) use ( &$has_captain ) {
		$is_captain  = ! $has_captain && gaffr_is_captain( $player );
		$has_captain = $has_captain || $is_captain;
		return gaffr_render_lineup_player( $player, $is_captain );
	};

	$starters = '';
	foreach ( $players as $player ) {
		$starters .= sprintf(
			'<li class="gaffr-lineup__player" style="--gaffr-x:%1$s%%;--gaffr-y:%2$s%%">%3$s</li>',
			esc_attr( number_format( $player['x'], 2, '.', '' ) ),
			esc_attr( number_format( $player['y'], 2, '.', '' ) ),
			$render_player( $player )
		);
	}
	$substitutes = '';
	foreach ( $bench as $player ) {
		$substitutes .= '<li class="gaffr-lineup__substitute">' . $render_player( $player ) . '</li>';
	}

	$markings = 'soccer' === $attributes['pitch']
		? '<svg class="gaffr-lineup__markings" viewBox="0 0 300 380" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><path d="M0 190h300M75 380v-55h150v55M75 0v55h150V0M115 380v-20h70v20M115 0v20h70V0"/><circle cx="150" cy="190" r="38"/></svg>'
		: '';

	return sprintf(
		'<div %1$s><div class="gaffr-lineup__header">%2$s%3$s</div>%4$s%5$s%6$s</div>',
		get_block_wrapper_attributes( array( 'class' => 'has-pitch-' . sanitize_html_class( $attributes['pitch'] ) ) ),
		gaffr_element( 'p', 'gaffr-lineup__team', $team ),
		$attributes['showFormation'] ? gaffr_element( 'p', 'gaffr-lineup__formation', $formation ) : '',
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
