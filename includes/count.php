<?php
/**
 * What a live blog counts in place of minutes, such as laps, and where it is now.
 *
 * The number comes from the latest entry that has one, or from the editor, who can publish
 * one without an entry.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get what a live blog counts.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array|null One of the units in gaffr_get_sports(), with its "slug". Null for
 *                    minutes.
 */
function gaffr_get_unit( $post_id, $liveblog_id ) {
	$units = array_filter( array_map( static fn( $sport ) => $sport['units'], gaffr_get_sports() ) );
	if ( ! $units ) {
		return null;
	}
	foreach ( gaffr_find_match_blocks( gaffr_get_rendered_content( $post_id ) ) as list( $name, $attributes ) ) {
		if ( 'liveblog' === $name && gaffr_field( $attributes, 'liveblogId' ) === $liveblog_id ) {
			$offered = $units[ gaffr_field( $attributes, 'sport' ) ] ?? array();
			$slug    = gaffr_field( $attributes, 'unit' );
			$slug    = isset( $offered[ $slug ] ) ? $slug : array_key_first( $offered );
			return null === $slug ? null : $offered[ $slug ] + array( 'slug' => $slug );
		}
	}
	return null;
}

/**
 * Read the number of a lap, or what else is counted.
 *
 * @param string $text What was typed, such as "23" or "Lap 23".
 * @param array  $unit See gaffr_get_unit().
 * @return int 0 for any other text.
 */
function gaffr_read_number( $text, $unit ) {
	$pattern = str_replace( '%s', '(\d{1,4})', preg_quote( $unit['text'], '/' ) );
	$found   = preg_match( '/^(?|(\d{1,4})|' . $pattern . ')$/iu', gaffr_ascii_digits( trim( $text ) ), $number );
	return $found ? (int) $number[1] : 0;
}

/**
 * Get where a live blog is in its count.
 *
 * The latest number counts, also when it is lower than the one before. It is as old as the
 * first time that it was given, so repeating it does not make it new.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array|null {
 *     Null for a live blog with minutes.
 *
 *     @type int        $number 0 for none yet.
 *     @type int        $since  When it was first given, as a Unix timestamp.
 *     @type int        $until  When it is too old to be shown, or 0 for never.
 *     @type array|null $entry  Entry that has it. Null when it was published without one.
 *     @type array[]    $steps  All numbers, oldest first: "number" and "time" of each.
 * }
 */
function gaffr_get_count( $post_id, $liveblog_id ) {
	$unit = gaffr_get_unit( $post_id, $liveblog_id );
	if ( ! $unit ) {
		return null;
	}
	$steps = array();
	foreach ( gaffr_get_entries( $post_id, $liveblog_id, array( 'order' => 'asc' ) ) as $entry ) {
		$number = gaffr_read_number( $entry['minute'], $unit );
		if ( $number ) {
			$steps[] = array( $entry['date'], $entry['id'], 0, $number, $entry );
		}
	}
	$stored = get_post_meta( $post_id, '_gaffr_liveblog_count_' . $liveblog_id, true );
	foreach ( array_filter( (array) $stored, 'is_array' ) as $index => list( $number, $time, $entry_id ) ) {
		$steps[] = array( $time, $entry_id, 1 + $index, $number, null );
	}
	usort( $steps, static fn( $a, $b ) => array_slice( $a, 0, 3 ) <=> array_slice( $b, 0, 3 ) );
	$last = end( $steps );
	if ( ! $last ) {
		return array(
			'number' => 0,
			'since'  => 0,
			'until'  => 0,
			'entry'  => null,
			'steps'  => array(),
		);
	}
	$since = $last[0];
	$entry = $last[4];
	foreach ( array_reverse( $steps ) as $step ) {
		if ( $step[3] !== $last[3] ) {
			break;
		}
		$since = $step[0];
		$entry = $entry ?? $step[4];
	}
	return array(
		'number' => $last[3],
		'since'  => $since,
		'until'  => $unit['lasts'] ? $since + $unit['lasts'] : 0,
		'entry'  => $entry,
		'steps'  => array_map(
			static fn( $step ) => array(
				'number' => $step[3],
				'time'   => $step[0],
			),
			$steps
		),
	);
}

/**
 * Publish a number without an entry.
 *
 * Buttons send the number that they counted from. When somebody else has published another
 * one since, theirs stays, so that two clicks at once are one lap and not two.
 *
 * @param int      $post_id     ID of the post that contains the block.
 * @param string   $liveblog_id Live blog ID.
 * @param int      $number      Number.
 * @param int|null $from        Number that it was counted from. Null for one that was typed.
 * @return true|WP_Error
 */
function gaffr_update_count( $post_id, $liveblog_id, $number, $from = null ) {
	$count = gaffr_get_count( $post_id, $liveblog_id );
	if ( ! $count ) {
		return new WP_Error( 'gaffr_no_count', __( 'This live blog does not count anything. Save the post first if it is new.', 'gaffr' ), array( 'status' => 400 ) );
	}
	if ( $number === $count['number'] || ( null !== $from && $from !== $count['number'] ) ) {
		return true;
	}
	$ids      = gaffr_get_entry_ids( $post_id, $liveblog_id );
	$key      = '_gaffr_liveblog_count_' . $liveblog_id;
	$stored   = array_filter( (array) get_post_meta( $post_id, $key, true ), 'is_array' );
	$stored[] = array( max( 1, min( 9999, $number ) ), time(), $ids ? max( $ids ) : 0 );
	// Enough for a long race. Older ones only say what is long over.
	update_post_meta( $post_id, $key, array_slice( $stored, -200 ) );
	return true;
}
