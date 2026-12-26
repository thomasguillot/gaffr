<?php
/**
 * Plugin Name:       Gaffr
 * Plugin URI:        https://github.com/thomasguillot/gaffr
 * Description:       Sports and live-coverage blocks for magazines and blogs, built around a live blog block.
 * Version:           1.0.0
 * Requires at least: 7.2
 * Requires PHP:      8.3
 * Author:            Thomas Guillot
 * Author URI:        https://thomasguillot.com/
 * License:           GPL-2.0-or-later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       gaffr
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

require_once __DIR__ . '/includes/helpers.php';
require_once __DIR__ . '/includes/entries.php';
require_once __DIR__ . '/includes/match.php';
require_once __DIR__ . '/includes/players.php';
require_once __DIR__ . '/includes/cache.php';
require_once __DIR__ . '/includes/rest.php';
require_once __DIR__ . '/includes/liveblog.php';
require_once __DIR__ . '/includes/schema.php';
require_once __DIR__ . '/includes/blocks/scoreboard.php';
require_once __DIR__ . '/includes/blocks/timeline.php';
require_once __DIR__ . '/includes/blocks/match-stats.php';
require_once __DIR__ . '/includes/blocks/lineup.php';
require_once __DIR__ . '/includes/blocks/form-guide.php';
require_once __DIR__ . '/includes/blocks/player-card.php';
require_once __DIR__ . '/includes/blocks/standings.php';

/**
 * Register the blocks.
 */
function gaffr_register_blocks() {
	$blocks = array(
		'liveblog'          => 'gaffr_render_liveblog',
		'scoreboard'        => 'gaffr_render_scoreboard',
		'timeline'          => 'gaffr_render_timeline',
		'timeline/event'    => 'gaffr_render_timeline_event_block',
		'match-stats'       => 'gaffr_render_match_stats',
		'match-stats/stat'  => 'gaffr_render_match_stat',
		'lineup'            => 'gaffr_render_lineup',
		'form-guide'        => 'gaffr_render_form_guide',
		'form-guide/result' => 'gaffr_render_form_result',
		'player-card'       => 'gaffr_render_player_card',
		'player-card/stat'  => 'gaffr_render_player_stat',
		'standings'         => 'gaffr_render_standings',
	);
	foreach ( $blocks as $name => $callback ) {
		register_block_type( __DIR__ . '/build/' . $name, array( 'render_callback' => $callback ) );
	}
}
add_action( 'init', 'gaffr_register_blocks' );

/**
 * Add a block category for the plugin's blocks.
 *
 * @param array[] $categories Block categories.
 * @return array[]
 */
function gaffr_block_category( $categories ) {
	$categories[] = array(
		'slug'  => 'gaffr',
		'title' => __( 'Sports', 'gaffr' ),
	);
	return $categories;
}
add_filter( 'block_categories_all', 'gaffr_block_category' );

/**
 * Pass the entry kinds, and the icons of a lineup, to the editor scripts.
 */
function gaffr_editor_data() {
	$kinds   = array();
	$offered = gaffr_get_kinds();
	foreach ( gaffr_get_known_kinds() as $slug => $kind ) {
		$kinds[] = array(
			'slug'     => $slug,
			'label'    => $kind['label'],
			'icon'     => gaffr_icon( $kind['icon'] ),
			'optional' => $kind['optional'],
			'removed'  => ! isset( $offered[ $slug ] ),
			'team'     => $kind['team'],
			'period'   => $kind['period'],
			'points'   => $kind['points'],
		);
	}
	$data = array(
		'kinds' => $kinds,
		'marks' => gaffr_get_mark_icons(),
	);
	$data = 'window.gaffrEditor = ' . wp_json_encode( $data, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES ) . ';';
	foreach ( array( 'liveblog', 'timeline', 'timeline-event', 'lineup' ) as $block ) {
		wp_add_inline_script( 'gaffr-' . $block . '-editor-script', $data, 'before' );
	}
}
add_action( 'enqueue_block_editor_assets', 'gaffr_editor_data' );
