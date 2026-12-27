<?php
/**
 * Patterns to start a match page from.
 *
 * Another plugin with a sport has patterns of its own, with the same class on its tabs.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get the markup of a block with inner HTML.
 *
 * @param string $name       Block name without "core/".
 * @param array  $attributes Block attributes.
 * @param string $html       HTML that the editor saves for it.
 * @return string
 */
function gaffr_get_block_markup( $name, $attributes = array(), $html = '' ) {
	return get_comment_delimited_block_content( $name, $attributes, $html ) . "\n\n";
}

/**
 * Get the markup of columns next to each other.
 *
 * @param string[] $columns Content of each column.
 * @param bool     $is_wide Whether they are wider than the text.
 * @return string
 */
function gaffr_get_columns_markup( $columns, $is_wide = true ) {
	$html = '';
	foreach ( $columns as $column ) {
		$html .= gaffr_get_block_markup( 'column', array(), '<div class="wp-block-column">' . trim( $column ) . '</div>' );
	}
	return gaffr_get_block_markup( 'columns', $is_wide ? array( 'align' => 'wide' ) : array(), '<div class="wp-block-columns' . ( $is_wide ? ' alignwide' : '' ) . '">' . trim( $html ) . '</div>' );
}

/**
 * Get the markup of a heading.
 *
 * @param string $text Text.
 * @return string
 */
function gaffr_get_heading_markup( $text ) {
	return gaffr_get_block_markup( 'heading', array(), '<h2 class="wp-block-heading">' . esc_html( $text ) . '</h2>' );
}

/**
 * Get the markup of tabs.
 *
 * The Tabs block has no HTML anchor. With one, WordPress handles each arrow key twice, and the
 * focus never leaves the first tab.
 *
 * @param string $label  What a screen reader calls the tabs.
 * @param array  $panels Content of each tab, keyed by its anchor: a name and markup.
 * @return string
 */
function gaffr_get_tabs_markup( $label, $panels ) {
	$buttons = '';
	$html    = '';
	foreach ( $panels as $anchor => list( $name, $content ) ) {
		$buttons .= '<button type="button" role="tab">' . esc_html( $name ) . '</button>';
		$html    .= gaffr_get_block_markup(
			'tab-panel',
			array(
				'label'  => $name,
				'anchor' => $anchor,
			),
			'<section role="tabpanel" tabindex="0" id="' . esc_attr( $anchor ) . '" class="wp-block-tab-panel">' . trim( $content ) . '</section>'
		);
	}
	$list = gaffr_get_block_markup( 'tab-list', array( 'ariaLabel' => $label ), '<div role="tablist" aria-label="' . esc_attr( $label ) . '" class="wp-block-tab-list">' . $buttons . '</div>' );
	return gaffr_get_block_markup(
		'tabs',
		array( 'className' => 'gaffr-tabs' ),
		'<div class="wp-block-tabs gaffr-tabs">' . $list . trim( gaffr_get_block_markup( 'tab-panels', array(), '<div class="wp-block-tab-panels">' . trim( $html ) . '</div>' ) ) . '</div>'
	);
}

/**
 * Register the patterns of a match page.
 */
function gaffr_register_patterns() {
	$stats = '';
	foreach ( array(
		__( 'Possession', 'gaffr' ),
		__( 'Shots', 'gaffr' ),
		__( 'On target', 'gaffr' ),
		__( 'Corners', 'gaffr' ),
		__( 'Fouls', 'gaffr' ),
	) as $stat ) {
		$stats .= gaffr_get_block_markup( 'gaffr/match-stat', array( 'label' => $stat ) );
	}
	$stats   = gaffr_get_block_markup( 'gaffr/match-stats', array(), $stats );
	$lineups = array(
		gaffr_get_block_markup( 'gaffr/lineup', array( 'side' => 'home' ) ),
		gaffr_get_block_markup( 'gaffr/lineup', array( 'side' => 'away' ) ),
	);
	$board   = gaffr_get_block_markup( 'gaffr/scoreboard', array( 'align' => 'wide' ) );
	$feed    = gaffr_get_block_markup( 'gaffr/liveblog' );
	$scores  = gaffr_get_block_markup( 'gaffr/live-scores' );
	$table   = gaffr_get_block_markup(
		'gaffr/standings',
		array(
			'source'       => 'competition',
			'showMovement' => true,
		)
	);

	register_block_pattern_category( 'gaffr', array( 'label' => __( 'Soccer', 'gaffr' ) ) );
	$shared = array(
		'categories' => array( 'gaffr' ),
		'postTypes'  => array( 'post', 'page' ),
		'keywords'   => array( __( 'match', 'gaffr' ), __( 'live', 'gaffr' ), __( 'football', 'gaffr' ) ),
	);
	register_block_pattern(
		'gaffr/live-match',
		$shared + array(
			'title'       => __( 'Live Match', 'gaffr' ),
			'description' => __( 'Scoreboard, live scores, table, live blog, stats and lineups under each other.', 'gaffr' ),
			'content'     => $board
				. gaffr_get_columns_markup( array( $scores, $table ) )
				. $feed
				. gaffr_get_heading_markup( __( 'By the numbers', 'gaffr' ) ) . $stats
				. gaffr_get_heading_markup( __( 'Lineups', 'gaffr' ) ) . gaffr_get_columns_markup( $lineups ),
		)
	);
	register_block_pattern(
		'gaffr/live-match-tabs',
		$shared + array(
			'title'       => __( 'Live Match with Tabs', 'gaffr' ),
			'description' => __( 'A scoreboard, and tabs with the live blog, stats, lineups, table and live scores.', 'gaffr' ),
			'content'     => $board . gaffr_get_tabs_markup(
				__( 'Match', 'gaffr' ),
				array(
					'live'    => array( _x( 'Live', 'tab', 'gaffr' ), $feed ),
					'stats'   => array( _x( 'Stats', 'tab', 'gaffr' ), $stats ),
					'lineups' => array( _x( 'Lineups', 'tab', 'gaffr' ), gaffr_get_columns_markup( $lineups, false ) ),
					'table'   => array( _x( 'Table', 'tab', 'gaffr' ), $table ),
					'scores'  => array( _x( 'Scores', 'tab', 'gaffr' ), $scores ),
				)
			),
		)
	);
}
add_action( 'init', 'gaffr_register_patterns', 11 );

/**
 * Load the style of the class "gaffr-tabs" on each page that has a Tabs block.
 */
function gaffr_register_tabs_style() {
	$path  = dirname( __DIR__ ) . '/build/tabs/index';
	$asset = is_readable( $path . '.asset.php' ) ? require $path . '.asset.php' : array( 'version' => false );
	wp_enqueue_block_style(
		'core/tabs',
		array(
			'handle' => 'gaffr-tabs',
			'src'    => plugins_url( 'build/tabs/index.css', __DIR__ ),
			'path'   => $path . '.css',
			'ver'    => $asset['version'],
		)
	);
}
add_action( 'init', 'gaffr_register_tabs_style' );

/**
 * Get what a tab says to readers while its blocks have nothing to show.
 *
 * @param array[] $blocks Parsed blocks in it.
 * @return string Text, or an empty string for a tab without a block of this plugin.
 */
function gaffr_get_empty_tab_text( $blocks ) {
	$texts = array(
		'gaffr/lineup'      => __( 'The lineups are not out yet.', 'gaffr' ),
		'gaffr/match-stats' => __( 'There are no stats yet.', 'gaffr' ),
	);
	$found = '';
	foreach ( $blocks as $block ) {
		$name  = (string) $block['blockName'];
		$text  = $texts[ $name ] ?? ( str_starts_with( $name, 'gaffr/' ) ? __( 'There is nothing here yet.', 'gaffr' ) : gaffr_get_empty_tab_text( $block['innerBlocks'] ) );
		$found = '' === $found ? $text : $found;
	}
	return $found;
}

/**
 * Put a sentence into a tab that has nothing to show, so that nobody opens a blank one.
 *
 * The tab itself stays: one that comes and goes would move the others.
 *
 * @param string $html  HTML of the tab.
 * @param array  $block Parsed block.
 * @return string
 */
function gaffr_fill_empty_tab( $html, $block ) {
	if ( '' !== trim( wp_strip_all_tags( $html ) ) || preg_match( '/<(?:img|svg|video|audio|iframe|canvas|input|button)\b/i', $html ) ) {
		return $html;
	}
	$text = gaffr_get_empty_tab_text( $block['innerBlocks'] );
	$end  = strripos( $html, '</section>' );
	if ( '' === $text || false === $end ) {
		return $html;
	}
	return substr_replace( $html, '<p class="gaffr-tabs__empty">' . esc_html( $text ) . '</p>', $end, 0 );
}
add_filter( 'render_block_core/tab-panel', 'gaffr_fill_empty_tab', 10, 2 );
