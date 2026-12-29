<?php
/**
 * Plugin Name:       Gaffr
 * Plugin URI:        https://github.com/thomasguillot/gaffr
 * Description:       A live blog and match blocks for soccer (football).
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
require_once __DIR__ . '/includes/sports.php';
require_once __DIR__ . '/includes/table.php';
require_once __DIR__ . '/includes/competitions.php';
require_once __DIR__ . '/includes/matches.php';
require_once __DIR__ . '/includes/entries.php';
require_once __DIR__ . '/includes/match.php';
require_once __DIR__ . '/includes/players.php';
require_once __DIR__ . '/includes/count.php';
require_once __DIR__ . '/includes/followers.php';
require_once __DIR__ . '/includes/finals.php';
require_once __DIR__ . '/includes/cache.php';
require_once __DIR__ . '/includes/import.php';
require_once __DIR__ . '/includes/rest.php';
require_once __DIR__ . '/includes/competition-updates.php';
require_once __DIR__ . '/includes/competition-rest.php';
require_once __DIR__ . '/includes/liveblog.php';
require_once __DIR__ . '/includes/schema.php';
require_once __DIR__ . '/includes/patterns.php';
require_once __DIR__ . '/includes/blocks/scoreboard.php';
require_once __DIR__ . '/includes/blocks/timeline.php';
require_once __DIR__ . '/includes/blocks/match-stats.php';
require_once __DIR__ . '/includes/blocks/lineup.php';
require_once __DIR__ . '/includes/blocks/form-guide.php';
require_once __DIR__ . '/includes/blocks/player-card.php';
require_once __DIR__ . '/includes/blocks/standings.php';
require_once __DIR__ . '/includes/blocks/live-scores.php';
require_once __DIR__ . '/includes/blocks/competition.php';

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
		'live-scores'       => 'gaffr_render_live_scores',
		'competition'       => 'gaffr_render_competition',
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
 * Write a sport as lists, because JavaScript does not keep the order of keys that
 * are numbers.
 *
 * @param array $sport See gaffr_get_sports().
 * @return array
 */
function gaffr_prepare_editor_sport( $sport ) {
	$columns    = array();
	$formations = array();
	foreach ( $sport['columns'] as $key => $column ) {
		$columns[] = array_merge( array( (string) $key ), $column );
	}
	foreach ( $sport['formations'] as $key => $formation ) {
		$formations[] = array( 'value' => (string) $key ) + $formation;
	}
	return array(
		'kinds'      => $sport['kinds'],
		// An object, also when it is empty.
		'units'      => (object) $sport['units'],
		'columns'    => $columns,
		'formations' => $formations,
		'field'      => $sport['field'],
		'label'      => $sport['label'],
	);
}

/**
 * Leave out of the rules of a table what only the server uses.
 *
 * @param array $rules See gaffr_clean_table_rules().
 * @return array
 */
function gaffr_prepare_editor_rules( $rules ) {
	return array(
		'options' => (object) $rules['options'],
		'numbers' => (object) array_map( static fn( $number ) => $number['label'], $rules['numbers'] ),
	) + array_intersect_key( $rules, array_flip( array( 'win', 'draw', 'loss', 'bonus_column', 'words' ) ) );
}

/**
 * Pass the entry kinds, the icons of a lineup and the sports to the editor scripts.
 */
function gaffr_editor_data() {
	$kinds   = array();
	$offered = gaffr_get_kinds();
	$own     = gaffr_get_built_in_kinds();
	foreach ( gaffr_get_known_kinds() + gaffr_get_special_kinds() as $slug => $kind ) {
		$kinds[] = array(
			'slug'     => $slug,
			'label'    => $kind['label'],
			'icon'     => gaffr_icon( $kind['icon'] ),
			'optional' => $kind['optional'],
			'removed'  => ! isset( $offered[ $slug ] ),
			'team'     => $kind['team'],
			'period'   => $kind['period'],
			'points'   => $kind['points'],
			'keyEvent' => $kind['key_event'],
			'player'   => $kind['player'],
			'value'    => $kind['value'],
			'sport'    => $kind['sport'],
			'own'      => isset( $own[ $slug ] ),
		);
	}
	$data = array(
		'kinds'     => $kinds,
		'marks'     => gaffr_get_mark_icons(),
		'sports'    => array_map( 'gaffr_prepare_editor_sport', gaffr_get_sports() ),
		'movements' => array_map( 'gaffr_icon', gaffr_get_movement_icons() ),
		'followers' => array_keys( gaffr_get_followers() ),
		'rules'     => (object) array_map( 'gaffr_prepare_editor_rules', array_filter( array( 'soccer' => gaffr_get_table_rules( 'soccer' ) ) + array_map( static fn( $sport ) => $sport['table'], gaffr_get_sports() ) ) ),
	);
	$data = 'window.gaffrEditor = ' . wp_json_encode( $data, JSON_HEX_TAG | JSON_UNESCAPED_SLASHES ) . ';';
	foreach ( array( 'liveblog', 'timeline', 'timeline-event', 'lineup', 'standings', 'competition' ) as $block ) {
		wp_add_inline_script( 'gaffr-' . $block . '-editor-script', $data, 'before' );
	}
}
add_action( 'enqueue_block_editor_assets', 'gaffr_editor_data' );
