<?php
/**
 * Tests the lineup.
 *
 * @package gaffr
 */

/**
 * Players, substitutes and coach.
 */
class Gaffr_Lineup_Test extends WP_UnitTestCase {

	/**
	 * Render a lineup.
	 *
	 * @param array $attributes Block attributes.
	 * @return string
	 */
	private function render( $attributes ) {
		return do_blocks( '<!-- wp:gaffr/lineup ' . wp_json_encode( $attributes ) . ' /-->' );
	}

	/**
	 * Turning off the substitutes or the coach keeps them out of the page.
	 */
	public function test_hidden_substitutes_and_coach_print_nothing() {
		$lineup = array(
			'players' => array( array( 'name' => 'Keeper' ) ),
			'bench'   => array( array( 'name' => 'Reserve' ) ),
			'coach'   => 'Manager',
		);
		$shown  = $this->render( $lineup );
		$hidden = $this->render(
			array_merge(
				$lineup,
				array(
					'showBench' => false,
					'showCoach' => false,
				)
			)
		);
		$this->assertStringContainsString( 'Reserve', $shown );
		$this->assertStringContainsString( 'Manager', $shown );
		$this->assertStringNotContainsString( 'Reserve', $hidden );
		$this->assertStringNotContainsString( 'Manager', $hidden );
	}

	/**
	 * Places left empty by a larger formation do not push the others aside.
	 */
	public function test_leftover_empty_places_do_not_move_the_players() {
		$players = array( array( 'name' => 'Keeper' ), array( 'name' => 'Striker' ) );
		$lineup  = array( 'formation' => '1' );
		$this->assertSame(
			$this->render( $lineup + array( 'players' => $players ) ),
			$this->render( $lineup + array( 'players' => array_merge( $players, array( array( 'name' => '' ), array( 'number' => '' ) ) ) ) )
		);
	}
}
