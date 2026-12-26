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
 * @param array[] $places    Places that a sport gives its players instead, as x and y.
 *                           Not used when there are more players than places.
 * @return array[] Players with x and y, in percent of the pitch.
 */
function gaffr_place_players( $formation, $keeper, $players, $places = array() ) {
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

	if ( $places && count( $players ) <= count( $places ) ) {
		foreach ( $players as $index => $player ) {
			list( $x, $y ) = $places[ $index ];

			// The styles count from the right there, but a left wing stays on the left.
			$players[ $index ]['x'] = is_rtl() ? 100 - $x : $x;
			$players[ $index ]['y'] = $y;
		}
		return $players;
	}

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
 * Render a player's number, name, note, and goals and cards.
 *
 * @param array  $player     Player.
 * @param bool   $is_captain Whether to show the player as the captain.
 * @param string $marks      Goals and cards. See gaffr_render_marks().
 * @param bool   $is_linked  Whether the live blog's script can add some later.
 * @return string
 */
function gaffr_render_lineup_player( $player, $is_captain, $marks = '', $is_linked = false ) {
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
		. '</span>'
		. ( '' === $marks && ! $is_linked ? '' : ' <span class="gaffr-lineup__marks"' . ( '' === $marks ? ' hidden' : '' ) . '>' . $marks . '</span>' );
}

/**
 * Get the goals and cards of a lineup from the live blog that it follows.
 *
 * @param array    $attributes Block attributes.
 * @param WP_Block $block      Block instance.
 * @return array|null {
 *     Null when it follows none.
 *
 *     @type array[]  $marks Marks keyed by place. See gaffr_count_marks().
 *     @type string   $key   Post ID and live blog ID. Empty when open pages do not update.
 *     @type int      $index Place of the lineup in the post.
 * }
 */
function gaffr_get_followed_marks( $attributes, $block ) {
	$post_id     = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
	$content     = gaffr_get_rendered_content( $post_id );
	$ids         = gaffr_get_liveblog_ids( $content );
	$liveblog_id = $post_id && ! post_password_required( $post_id ) ? gaffr_get_lineup_followed_id( $attributes, $ids ) : '';
	if ( '' === $liveblog_id ) {
		return null;
	}

	$lineups = gaffr_get_lineups( $content, $liveblog_id );
	$index   = array_search( $block->parsed_block['attrs'], array_column( $lineups, 'attributes' ), true );
	// One in a template is not among those of the post, and has only its name.
	$side = false === $index
		? gaffr_get_own_side( $attributes, gaffr_get_board_names( $content, $liveblog_id ) )
		: $lineups[ $index ]['side'];
	return array(
		'marks' => gaffr_count_marks( gaffr_get_player_events( $post_id, $liveblog_id ), $side, gaffr_get_player_names( gaffr_get_lineup_players( $attributes ) ) ),
		'key'   => false !== $index && in_array( $liveblog_id, $ids, true ) && ! is_feed() ? $post_id . '/' . $liveblog_id : '',
		'index' => (int) $index,
	);
}

/**
 * Render the lineup block.
 *
 * One that follows a live blog has a place for goals and cards at every player,
 * for the live blog's script. See updateLineup() in src/liveblog/followers.js.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_lineup( $attributes, $content, $block ) {
	$has_name  = static function ( $player ) {
		return '' !== gaffr_field( $player, 'name' );
	};
	$team      = gaffr_field( $attributes, 'teamName' );
	$is_soccer = 'soccer' === $attributes['sport'];
	$sport     = gaffr_get_block_sport( $attributes );
	$formation = '' === $attributes['formation'] ? (string) key( $sport ? $sport['formations'] : array() ) : $attributes['formation'];
	$formation = '' === $formation ? '4-3-3' : $formation;
	$layout    = isset( $sport['formations'][ $formation ] ) ? $sport['formations'][ $formation ] : array(
		'label'  => $formation,
		'places' => array(),
	);
	$players   = gaffr_place_players( $formation, $is_soccer && $attributes['hasKeeper'], gaffr_rows( $attributes, 'players' ), $layout['places'] );
	$players   = array_filter( $players, $has_name );
	$bench     = $attributes['showBench'] ? array_filter( gaffr_rows( $attributes, 'bench' ), $has_name ) : array();
	$coach     = $attributes['showCoach'] ? gaffr_field( $attributes, 'coach' ) : '';
	if ( ! $players && ! $bench ) {
		return '';
	}

	$followed      = gaffr_get_followed_marks( $attributes, $block );
	$is_linked     = $followed && '' !== $followed['key'];
	$has_captain   = false;
	$render_player = static function ( $attrs, $player, $place ) use ( &$has_captain, $attributes, $followed, $is_linked ) {
		$is_captain  = ! $has_captain && gaffr_is_captain( $player );
		$has_captain = $has_captain || $is_captain;
		if ( $followed ) {
			$marks = isset( $followed['marks'][ $place ] ) ? gaffr_render_marks( $followed['marks'][ $place ] ) : '';
		} else {
			$marks = gaffr_render_marks( gaffr_get_typed_marks( $player ) );
		}
		$key = $is_linked ? ' data-gaffr-player="' . gaffr_get_player_key( $attributes, $followed['index'], $player ) . '"' : '';
		return '<li ' . $attrs . $key . '>' . gaffr_render_lineup_player( $player, $is_captain, $marks, $is_linked ) . '</li>';
	};

	$starters = '';
	foreach ( $players as $place => $player ) {
		$starters .= $render_player(
			sprintf(
				'class="gaffr-lineup__player" style="--gaffr-x:%1$s%%;--gaffr-y:%2$s%%"',
				esc_attr( number_format( $player['x'], 2, '.', '' ) ),
				esc_attr( number_format( $player['y'], 2, '.', '' ) )
			),
			$player,
			$place
		);
	}
	$substitutes = '';
	$first       = count( gaffr_rows( $attributes, 'players' ) );
	foreach ( $bench as $place => $player ) {
		$substitutes .= $render_player( 'class="gaffr-lineup__substitute"', $player, $first + $place );
	}

	$pitch  = $attributes['pitch'];
	$shapes = '';
	if ( 'soccer' === $pitch && $is_soccer ) {
		$shapes = '<path d="M0 190h300M75 380v-55h150v55M75 0v55h150V0M115 380v-20h70v20M115 0v20h70V0"/><circle cx="150" cy="190" r="38"/>';
	} elseif ( 'soccer' === $pitch ) {
		$shapes = $sport ? $sport['field']['shapes'] : '';
		$pitch  = '' === $shapes ? 'plain' : $attributes['sport'];
	}
	$markings = '' === $shapes ? '' : '<svg class="gaffr-lineup__markings" viewBox="0 0 300 380" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false">' . $shapes . '</svg>';

	$extra = array( 'class' => 'has-pitch-' . sanitize_html_class( $pitch ) );
	if ( $is_linked ) {
		$extra['data-gaffr-follows'] = $followed['key'];
	}

	return sprintf(
		'<div %1$s><div class="gaffr-lineup__header">%2$s%3$s</div>%4$s%5$s%6$s</div>',
		get_block_wrapper_attributes( $extra ),
		gaffr_element( 'p', 'gaffr-lineup__team', $team ),
		$attributes['showFormation'] ? gaffr_element( 'p', 'gaffr-lineup__formation', $layout['label'] ) : '',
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
