<?php
/**
 * Tests the match stats.
 *
 * @package gaffr
 */

/**
 * Stats as child blocks.
 */
class Gaffr_Match_Stats_Test extends WP_UnitTestCase {

	/**
	 * A stat reads as one sentence with the names of the teams.
	 */
	public function test_stat_uses_the_names_of_the_teams() {
		$html = do_blocks( '<!-- wp:gaffr/match-stats {"homeName":"Hosts","awayName":"Visitors"} --><!-- wp:gaffr/match-stat {"label":"Shots","home":"3"} /--><!-- /wp:gaffr/match-stats -->' );
		$this->assertStringContainsString( 'Shots: Hosts 3, Visitors 0', $html );
		$this->assertStringContainsString( '--gaffr-share:100.00%', $html );
	}

	/**
	 * Stats that were never filled in are left out, and so is a block with only those.
	 */
	public function test_stats_without_values_print_nothing() {
		$this->assertSame( '', do_blocks( '<!-- wp:gaffr/match-stats {"homeName":"Hosts"} --><!-- wp:gaffr/match-stat {"label":"Possession"} /--><!-- wp:gaffr/match-stat {"label":"Shots"} /--><!-- /wp:gaffr/match-stats -->' ) );
	}

	/**
	 * Block spacing reaches the page, and nothing else does through it.
	 */
	public function test_block_spacing() {
		$render = static function ( $gap ) {
			return do_blocks( '<!-- wp:gaffr/match-stats ' . wp_json_encode( array( 'style' => array( 'spacing' => array( 'blockGap' => $gap ) ) ) ) . ' --><!-- wp:gaffr/match-stat {"label":"Shots","home":"3"} /--><!-- /wp:gaffr/match-stats -->' );
		};
		$this->assertStringContainsString( 'style="--_block-gap:var(--wp--preset--spacing--40)"', $render( 'var:preset|spacing|40' ) );
		$this->assertStringContainsString( 'style="--_block-gap:2rem"', $render( '2rem' ) );
		$this->assertStringNotContainsString( '--_block-gap', $render( '1px;position:fixed' ) );
	}

	/**
	 * The bar is split by the numbers, in whatever digits they were typed.
	 */
	public function test_bar_in_other_digits() {
		foreach ( array( array( '٥٨%', '٤٢%', '58.00' ), array( '۱٬۲۰۴', '۳۰۱', '80.00' ), array( '１．８', '0.6', '75.00' ) ) as list( $home, $away, $share ) ) {
			$html = do_blocks( '<!-- wp:gaffr/match-stats --><!-- wp:gaffr/match-stat ' . wp_json_encode( array( 'label' => 'Shots' ) + compact( 'home', 'away' ) ) . ' /--><!-- /wp:gaffr/match-stats -->' );
			$this->assertStringContainsString( '--gaffr-share:' . $share . '%', $html );
		}
	}
}
