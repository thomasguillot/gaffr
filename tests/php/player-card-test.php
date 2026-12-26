<?php
/**
 * Tests the player card.
 *
 * @package gaffr
 */

/**
 * Stats as child blocks.
 */
class Gaffr_Player_Card_Test extends WP_UnitTestCase {

	/**
	 * Stats that were never filled in are left out, without an empty list.
	 */
	public function test_stats_without_a_value_are_left_out() {
		$html = do_blocks( '<!-- wp:gaffr/player-card {"name":"Somebody"} --><!-- wp:gaffr/player-stat {"label":"Games","value":"0"} /--><!-- wp:gaffr/player-stat {"label":"Goals"} /--><!-- /wp:gaffr/player-card -->' );
		$this->assertStringContainsString( '<dt>Games</dt><dd>0</dd>', $html );
		$this->assertStringNotContainsString( 'Goals', $html );

		$html = do_blocks( '<!-- wp:gaffr/player-card {"name":"Somebody"} --><!-- wp:gaffr/player-stat {"label":"Goals"} /--><!-- /wp:gaffr/player-card -->' );
		$this->assertStringNotContainsString( '<dl', $html );
	}
}
