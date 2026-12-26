<?php
/**
 * Renders the blocks about one match: scoreboard, timeline and match stats.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get the state of a scoreboard that follows a live blog.
 *
 * @param string $status Status of the live blog.
 * @return string "scheduled", "live" or "ended".
 */
function gaffr_scoreboard_state( $status ) {
	$states = array(
		'not-started' => 'scheduled',
		'live'        => 'live',
		'paused'      => 'live',
		'ended'       => 'ended',
	);
	return $states[ $status ];
}

/**
 * Prepare the score of a scoreboard for printing.
 *
 * @param array  $score  homeScore, awayScore, status, homeScorers and awayScorers.
 * @param string $status Status of the live blog it follows.
 * @return array Text for home and away, escaped HTML for the rest.
 */
function gaffr_prepare_score( $score, $status ) {
	$prepared = array(
		'home'   => gaffr_field( $score, 'homeScore' ),
		'away'   => gaffr_field( $score, 'awayScore' ),
		'status' => gaffr_minute( gaffr_field( $score, 'status' ) ),
		'state'  => gaffr_scoreboard_state( $status ),
	);
	foreach ( array( 'home', 'away' ) as $side ) {
		$prepared[ $side . 'Scorers' ] = '';
		foreach ( gaffr_rows( $score, $side . 'Scorers' ) as $row ) {
			$text = gaffr_field( $row, 'text' );
			if ( '' !== $text ) {
				$prepared[ $side . 'Scorers' ] .= '<li>' . gaffr_minute( $text ) . '</li>';
			}
		}
	}
	return $prepared;
}

/**
 * Render the scoreboard block.
 *
 * One that follows a live blog prints every part, hidden when empty, so that
 * the live blog's script can fill it in. See updateScoreboard() in
 * src/liveblog/followers.js. Any other prints nothing until it has content.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_scoreboard( $attributes, $content, $block ) {
	$home  = gaffr_field( $attributes, 'homeName', __( 'Home', 'gaffr' ) );
	$away  = gaffr_field( $attributes, 'awayName', __( 'Away', 'gaffr' ) );
	$score = gaffr_prepare_score( $attributes, 'ended' );

	$score['state'] = $attributes['state'];
	$is_linked      = gaffr_is_liveblog_id( $attributes['liveblogId'] ) && ! is_feed();
	if ( $is_linked ) {
		$post_id = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
		if ( post_password_required( $post_id ) ) {
			return '';
		}
		$stored = gaffr_get_score( $post_id, $attributes['liveblogId'] );
		$score  = gaffr_prepare_score( $stored ? $stored : $attributes, gaffr_get_state( $post_id, $attributes['liveblogId'] )['status'] );
	}

	$crests = array(
		'home' => gaffr_image( $attributes['homeCrest'], 'gaffr-scoreboard__crest', 'medium', true ),
		'away' => gaffr_image( $attributes['awayCrest'], 'gaffr-scoreboard__crest', 'medium', true ),
	);
	$filled = gaffr_field( $attributes, 'homeName' ) . gaffr_field( $attributes, 'awayName' )
		. $score['home'] . $score['away'] . $score['status'] . $score['homeScorers'] . $score['awayScorers']
		. gaffr_field( $attributes, 'competition' ) . gaffr_field( $attributes, 'venue' )
		. $crests['home'] . $crests['away'];
	if ( ! $is_linked && '' === $filled ) {
		return '';
	}

	$part = static function ( $is_shown, $tag, $attrs, $html ) use ( $is_linked ) {
		if ( ! $is_shown && ! $is_linked ) {
			return '';
		}
		return '<' . $tag . ' ' . $attrs . ( $is_shown ? '' : ' hidden' ) . '>' . $html . '</' . $tag . '>';
	};
	$side = static function ( $key, $name ) use ( $crests ) {
		return sprintf(
			'<div class="gaffr-scoreboard__side gaffr-scoreboard__side--%1$s">%2$s%3$s</div>',
			$key,
			$crests[ $key ],
			gaffr_element( 'span', 'gaffr-scoreboard__name', $name )
		);
	};

	/* translators: 1: home team, 2: home score, 3: away team, 4: away score. */
	$sentence  = sprintf( __( '%1$s %2$s, %3$s %4$s', 'gaffr' ), $home, '{home}', $away, '{away}' );
	$has_score = '' !== $score['home'] || '' !== $score['away'];
	$is_live   = 'live' === $score['state'];

	$middle = $part( ! $has_score, 'span', 'class="gaffr-scoreboard__versus"', esc_html( gaffr_field( $attributes, 'versus', __( 'v', 'gaffr' ) ) ) )
		. $part(
			$has_score,
			'span',
			'class="gaffr-scoreboard__sentence gaffr-visually-hidden"',
			esc_html(
				strtr(
					$sentence,
					array(
						'{home}' => $score['home'],
						'{away}' => $score['away'],
					)
				)
			)
		)
		. $part(
			$has_score,
			'span',
			'class="gaffr-scoreboard__score" aria-hidden="true"',
			sprintf(
				'<span class="gaffr-scoreboard__digits">%1$s</span><span class="gaffr-scoreboard__separator">–</span><span class="gaffr-scoreboard__digits">%2$s</span>',
				esc_html( $score['home'] ),
				esc_html( $score['away'] )
			)
		)
		. $part(
			'' !== $score['status'],
			'span',
			'class="gaffr-scoreboard__status"',
			$part( $is_live, 'span', 'class="gaffr-scoreboard__dot" aria-hidden="true"', '' )
			. $part( $is_live, 'span', 'class="gaffr-scoreboard__live gaffr-visually-hidden"', esc_html__( 'Live', 'gaffr' ) . ' ' )
			. '<span class="gaffr-scoreboard__status-text">' . $score['status'] . '</span>'
		);

	$scorers = '';
	foreach ( array(
		'home' => $home,
		'away' => $away,
	) as $key => $name ) {
		$items    = $score[ $key . 'Scorers' ];
		$scorers .= $part(
			'' !== $items,
			'ul',
			sprintf(
				'class="gaffr-scoreboard__scorers gaffr-scoreboard__scorers--%1$s" role="list" aria-label="%2$s"',
				$key,
				/* translators: %s: team name. */
				esc_attr( sprintf( __( 'Scorers for %s', 'gaffr' ), $name ) )
			),
			$items
		);
	}
	$has_scorers = '' !== $score['homeScorers'] . $score['awayScorers'];

	$extra = array( 'class' => 'is-' . sanitize_html_class( $score['state'] ) );
	if ( $is_linked ) {
		$extra['data-gaffr-follows']  = $post_id . '/' . $attributes['liveblogId'];
		$extra['data-gaffr-sentence'] = $sentence;
	}

	return sprintf(
		'<div %1$s>%2$s<div class="gaffr-scoreboard__board">%3$s<div class="gaffr-scoreboard__middle">%4$s</div>%5$s</div>%6$s%7$s</div>',
		get_block_wrapper_attributes( $extra ),
		gaffr_element( 'p', 'gaffr-scoreboard__competition', gaffr_field( $attributes, 'competition' ) ),
		$side( 'home', $home ),
		$middle,
		$side( 'away', $away ),
		$part( $has_scorers, 'div', 'class="gaffr-scoreboard__details"', $scorers ),
		gaffr_element( 'p', 'gaffr-scoreboard__venue', gaffr_field( $attributes, 'venue' ) )
	);
}

/**
 * Get a live blog's key events as timeline events.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array[]
 */
function gaffr_get_timeline_events( $post_id, $liveblog_id ) {
	$events  = array();
	$entries = gaffr_get_entries(
		$post_id,
		$liveblog_id,
		array(
			'order'  => 'asc',
			'pinned' => true,
		)
	);
	foreach ( $entries as $entry ) {
		$events[] = array(
			'minute' => '' === $entry['minute'] ? wp_date( get_option( 'time_format' ), $entry['date'] ) : $entry['minute'],
			'kind'   => $entry['kind'],
			'text'   => str_replace( '<br', ' <br', $entry['content'] ),
			'side'   => '',
		);
	}
	return $events;
}

/**
 * Render the events of a timeline.
 *
 * @param array[]  $events Events: minute, kind, text and side.
 * @param string[] $labels Replacement kind labels.
 * @param string   $home   Home team.
 * @param string   $away   Away team.
 * @return string List items.
 */
function gaffr_render_timeline_events( $events, $labels, $home = '', $away = '' ) {
	$items = '';
	foreach ( $events as $event ) {
		$minute = gaffr_field( $event, 'minute' );
		$text   = gaffr_field( $event, 'text' );
		$side   = isset( $event['side'] ) && in_array( $event['side'], array( 'home', 'away' ), true ) ? $event['side'] : 'none';
		$chip   = gaffr_render_chip( isset( $event['kind'] ) ? $event['kind'] : '', $labels );
		if ( '' === $minute && '' === $text && '' === $chip ) {
			continue;
		}
		$items .= sprintf(
			'<li class="gaffr-timeline__event gaffr-timeline__event--%1$s"><span class="gaffr-timeline__minute">%2$s</span><div class="gaffr-timeline__body">%3$s%4$s%5$s</div></li>',
			$side,
			gaffr_minute( $minute ),
			'none' === $side ? '' : '<span class="gaffr-timeline__team gaffr-visually-hidden">' . esc_html( 'home' === $side ? $home : $away ) . ': </span>',
			$chip,
			'' === $text ? '' : '<span class="gaffr-timeline__text">' . gaffr_minute( $text ) . '</span>'
		);
	}
	return $items;
}

/**
 * Render the timeline block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_timeline( $attributes, $content, $block ) {
	$home   = gaffr_field( $attributes, 'homeName', __( 'Home', 'gaffr' ) );
	$away   = gaffr_field( $attributes, 'awayName', __( 'Away', 'gaffr' ) );
	$labels = (array) $attributes['labels'];
	$events = gaffr_rows( $attributes, 'events' );
	$extra  = array();

	$is_linked = 'liveblog' === $attributes['source'];
	if ( $is_linked ) {
		$post_id     = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
		$liveblog_id = $attributes['liveblogId'];
		if ( ! gaffr_is_liveblog_id( $liveblog_id ) || post_password_required( $post_id ) ) {
			return '';
		}
		$labels = gaffr_get_state( $post_id, $liveblog_id )['labels'];
		$events = gaffr_get_timeline_events( $post_id, $liveblog_id );
		$extra  = array( 'data-gaffr-follows' => $post_id . '/' . $liveblog_id );
	}

	$items = gaffr_render_timeline_events( $events, $labels, $home, $away );
	if ( '' === $items && ( ! $is_linked || is_feed() ) ) {
		return '';
	}

	$sides          = array_intersect( array( 'home', 'away' ), array_column( $events, 'side' ) );
	$extra['class'] = $sides ? 'has-sides' : 'has-no-sides';
	return sprintf(
		'<div %1$s%2$s>%3$s<ol class="gaffr-timeline__events" role="list">%4$s</ol></div>',
		get_block_wrapper_attributes( $extra ),
		'' === $items ? ' hidden' : '',
		$sides ? sprintf( '<div class="gaffr-timeline__sides" aria-hidden="true">%s%s</div>', gaffr_element( 'span', 'gaffr-timeline__side', $home ), gaffr_element( 'span', 'gaffr-timeline__side', $away ) ) : '',
		$items
	);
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
