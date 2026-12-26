<?php
/**
 * Renders the timeline and its events.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get a live blog's key events as timeline events.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param string $content     Content of the post.
 * @return array[]
 */
function gaffr_get_timeline_events( $post_id, $liveblog_id, $content ) {
	$events = array();
	$labels = gaffr_get_state( $post_id, $liveblog_id )['labels'];
	foreach ( gaffr_add_match_facts( gaffr_get_key_entries( $post_id, $liveblog_id ), $post_id, $liveblog_id, $content ) as $entry ) {
		$short    = gaffr_get_short_form( $entry, $labels );
		$events[] = array(
			'minute' => gaffr_get_time_label( $entry ),
			'kind'   => $short['kind'],
			'text'   => esc_html( $short['text'] . ( '' === $short['note'] ? '' : ' (' . $short['note'] . ')' ) ),
			'side'   => $entry['team'],
		);
	}
	return $events;
}

/**
 * Render an event of a timeline.
 *
 * @param array    $event    Event: minute, kind, text and side.
 * @param string[] $labels   Replacement kind labels.
 * @param string   $home     Home team.
 * @param string   $away     Away team.
 * @param bool     $is_block Whether this is a block being rendered, which can have
 *                           styles of its own.
 * @return string List item, or an empty string for an empty event.
 */
function gaffr_render_timeline_event( $event, $labels, $home = '', $away = '', $is_block = false ) {
	$minute = gaffr_field( $event, 'minute' );
	$minute = gaffr_parse_minute( $minute ) ? gaffr_match_minute( $minute ) : $minute;
	$text   = gaffr_field( $event, 'text' );
	$side   = isset( $event['side'] ) && in_array( $event['side'], array( 'home', 'away' ), true ) ? $event['side'] : 'none';
	$chip   = gaffr_render_chip( isset( $event['kind'] ) ? $event['kind'] : '', $labels );
	if ( '' === $minute && '' === $text && '' === $chip ) {
		return '';
	}
	$class = 'gaffr-timeline__event gaffr-timeline__event--' . $side;
	return sprintf(
		'<li %1$s><span class="gaffr-timeline__minute">%2$s</span><div class="gaffr-timeline__body">%3$s%4$s%5$s</div></li>',
		$is_block ? get_block_wrapper_attributes( array( 'class' => $class ) ) : 'class="' . $class . '"',
		gaffr_minute( $minute ),
		'none' === $side ? '' : '<span class="gaffr-timeline__team gaffr-visually-hidden">' . esc_html( 'home' === $side ? $home : $away ) . ': </span>',
		$chip,
		'' === $text ? '' : '<span class="gaffr-timeline__text">' . gaffr_minute( $text ) . '</span>'
	);
}

/**
 * Render the timeline event block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_timeline_event_block( $attributes, $content, $block ) {
	list( $home, $away ) = gaffr_fill_team_names( gaffr_field( $block->context, 'gaffr/homeName' ), gaffr_field( $block->context, 'gaffr/awayName' ), $block );
	return gaffr_render_timeline_event(
		$attributes,
		isset( $block->context['gaffr/kindLabels'] ) ? (array) $block->context['gaffr/kindLabels'] : array(),
		$home,
		$away,
		true
	);
}

/**
 * Render the key events of a live blog.
 *
 * @param array[]  $events See gaffr_get_timeline_events().
 * @param string[] $labels Replacement kind labels.
 * @param string   $home   Home team.
 * @param string   $away   Away team.
 * @return string List items.
 */
function gaffr_render_timeline_events( $events, $labels, $home = '', $away = '' ) {
	$items = '';
	foreach ( $events as $event ) {
		$items .= gaffr_render_timeline_event( $event, $labels, $home, $away );
	}
	return $items;
}

/**
 * Render the timeline block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Rendered events.
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_timeline( $attributes, $content, $block ) {
	$extra = gaffr_gap_style( $attributes );
	$home  = gaffr_field( $attributes, 'homeName' );
	$away  = gaffr_field( $attributes, 'awayName' );

	$post_id     = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
	$liveblog_id = '';
	// Events typed by hand stay until the live blog is chosen over them.
	if ( $post_id && ( 'liveblog' === $attributes['source'] || ! count( $block->inner_blocks ) ) ) {
		$post_content = gaffr_get_rendered_content( $post_id );
		$liveblog_id  = gaffr_get_followed_id( $attributes, gaffr_get_liveblog_ids( $post_content ) );
	}
	if ( '' !== $liveblog_id ) {
		if ( post_password_required( $post_id ) ) {
			return '';
		}
		$names = gaffr_get_team_names( $post_content, $liveblog_id );
		$home  = '' === $home ? $names[0] : $home;
		$away  = '' === $away ? $names[1] : $away;

		$extra['data-gaffr-follows'] = $post_id . '/' . $liveblog_id;
	}
	list( $home, $away ) = gaffr_fill_team_names( $home, $away, $block );

	if ( '' !== $liveblog_id ) {
		$items = gaffr_render_timeline_events( gaffr_get_timeline_events( $post_id, $liveblog_id, $post_content ), gaffr_get_state( $post_id, $liveblog_id )['labels'], $home, $away );
	} else {
		$items = gaffr_join_items( $content, 'li' );
	}
	if ( '' === $items && ( '' === $liveblog_id || is_feed() ) ) {
		return '';
	}

	$sides          = 1 === preg_match( '/<li [^>]*\bgaffr-timeline__event--(home|away)\b/', $items );
	$extra['class'] = $sides ? 'has-sides' : 'has-no-sides';
	return sprintf(
		'<div %1$s%2$s>%3$s<ol class="gaffr-timeline__events" role="list">%4$s</ol></div>',
		get_block_wrapper_attributes( $extra ),
		'' === $items ? ' hidden' : '',
		// The live blog's script shows the names once an event has a side.
		$sides || '' !== $liveblog_id ? sprintf( '<div class="gaffr-timeline__sides" aria-hidden="true">%s%s</div>', gaffr_element( 'span', 'gaffr-timeline__side', $home ), gaffr_element( 'span', 'gaffr-timeline__side', $away ) ) : '',
		$items
	);
}
