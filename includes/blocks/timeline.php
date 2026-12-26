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
	return gaffr_render_timeline_event(
		$attributes,
		isset( $block->context['gaffr/kindLabels'] ) ? (array) $block->context['gaffr/kindLabels'] : array(),
		gaffr_field( $block->context, 'gaffr/homeName', __( 'Home', 'gaffr' ) ),
		gaffr_field( $block->context, 'gaffr/awayName', __( 'Away', 'gaffr' ) ),
		true
	);
}

/**
 * Render the key events of a live blog.
 *
 * @param array[]  $events See gaffr_get_timeline_events().
 * @param string[] $labels Replacement kind labels.
 * @return string List items.
 */
function gaffr_render_timeline_events( $events, $labels ) {
	$items = '';
	foreach ( $events as $event ) {
		$items .= gaffr_render_timeline_event( $event, $labels );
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
	$sides = array();
	$extra = gaffr_gap_style( $attributes );

	$is_linked = 'liveblog' === $attributes['source'];
	if ( $is_linked ) {
		$post_id     = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
		$liveblog_id = $attributes['liveblogId'];
		if ( ! gaffr_is_liveblog_id( $liveblog_id ) || post_password_required( $post_id ) ) {
			return '';
		}
		$items = gaffr_render_timeline_events( gaffr_get_timeline_events( $post_id, $liveblog_id ), gaffr_get_state( $post_id, $liveblog_id )['labels'] );

		$extra['data-gaffr-follows'] = $post_id . '/' . $liveblog_id;
	} else {
		$items = gaffr_join_items( $content, 'li' );
		foreach ( $block->inner_blocks as $event ) {
			$sides[] = isset( $event->attributes['side'] ) ? $event->attributes['side'] : '';
		}
		$sides = array_filter( $sides );
	}

	if ( '' === $items && ( ! $is_linked || is_feed() ) ) {
		return '';
	}

	$home           = gaffr_field( $attributes, 'homeName', __( 'Home', 'gaffr' ) );
	$away           = gaffr_field( $attributes, 'awayName', __( 'Away', 'gaffr' ) );
	$extra['class'] = $sides ? 'has-sides' : 'has-no-sides';
	return sprintf(
		'<div %1$s%2$s>%3$s<ol class="gaffr-timeline__events" role="list">%4$s</ol></div>',
		get_block_wrapper_attributes( $extra ),
		'' === $items ? ' hidden' : '',
		$sides ? sprintf( '<div class="gaffr-timeline__sides" aria-hidden="true">%s%s</div>', gaffr_element( 'span', 'gaffr-timeline__side', $home ), gaffr_element( 'span', 'gaffr-timeline__side', $away ) ) : '',
		$items
	);
}
