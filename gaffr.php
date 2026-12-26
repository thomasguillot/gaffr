<?php
/**
 * Plugin Name:       Gaffr
 * Plugin URI:        https://github.com/thomasguillot/gaffr
 * Description:       Sports and live-coverage blocks for magazines and blogs, built around a live blog block.
 * Version:           1.0.0
 * Requires at least: 7.2
 * Requires PHP:      7.4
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
		'liveblog'    => 'gaffr_render_liveblog',
		'scoreboard'  => 'gaffr_render_scoreboard',
		'timeline'    => 'gaffr_render_timeline',
		'match-stats' => 'gaffr_render_match_stats',
		'lineup'      => 'gaffr_render_lineup',
		'form-guide'  => 'gaffr_render_form_guide',
		'player-card' => 'gaffr_render_player_card',
		'standings'   => 'gaffr_render_standings',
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
 * Pass the entry kinds to the editor scripts.
 */
function gaffr_editor_data() {
	$kinds = array();
	foreach ( gaffr_get_kinds() as $slug => $kind ) {
		$kinds[] = array(
			'slug'     => $slug,
			'label'    => $kind['label'],
			'icon'     => gaffr_icon( $kind['icon'] ),
			'optional' => $kind['optional'],
		);
	}
	$data = 'window.gaffrEditor = ' . wp_json_encode( array( 'kinds' => $kinds ), JSON_HEX_TAG | JSON_UNESCAPED_SLASHES ) . ';';
	foreach ( array( 'liveblog', 'timeline' ) as $block ) {
		wp_add_inline_script( 'gaffr-' . $block . '-editor-script', $data, 'before' );
	}
}
add_action( 'enqueue_block_editor_assets', 'gaffr_editor_data' );
