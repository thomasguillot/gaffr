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
	 * A lineup or player card that was saved at full width is wide.
	 */
	public function test_full_width_is_wide() {
		foreach ( array(
			'<!-- wp:gaffr/lineup {"align":"full","players":[{"name":"Marsh"}]} /-->',
			'<!-- wp:gaffr/player-card {"align":"full","name":"Marsh"} /-->',
		) as $block ) {
			$html = do_blocks( $block );
			$this->assertStringContainsString( 'alignwide', $html );
			$this->assertStringNotContainsString( 'alignfull', $html );
		}
	}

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
	 * A lineup saved without a formation keeps the one it always had.
	 */
	public function test_a_lineup_without_a_formation_is_4_3_3() {
		$this->assertStringContainsString( '<p class="gaffr-lineup__formation">4-3-3</p>', $this->render( array( 'players' => array( array( 'name' => 'Keeper' ) ) ) ) );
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

	/**
	 * Get the names of the players that wear an armband.
	 *
	 * @param string $html Rendered lineup.
	 * @return string[]
	 */
	private function get_captains( $html ) {
		preg_match_all( '#gaffr-lineup__captain">([^<]*)</span><span class="gaffr-lineup__armband"#', $html, $matches );
		return $matches[1];
	}

	/**
	 * The captain keeps a note, and screen readers get the word, not the letter.
	 */
	public function test_the_captain_has_an_armband_and_a_note() {
		$html = $this->render(
			array(
				'players' => array(
					array( 'name' => 'Keeper' ),
					array(
						'name'    => 'Defender',
						'note'    => "52'",
						'captain' => true,
					),
				),
			)
		);
		$this->assertSame( array( 'Defender' ), $this->get_captains( $html ) );
		$this->assertStringContainsString( '<span aria-hidden="true">C</span> <span class="gaffr-visually-hidden">Captain</span>', $html );
		$this->assertStringContainsString( '52&#8242;', $html );
	}

	/**
	 * A team has one captain, whatever was saved.
	 */
	public function test_only_the_first_captain_has_an_armband() {
		$captain = array( 'captain' => true );
		$html    = $this->render(
			array(
				'players' => array( array( 'name' => 'Keeper' ), array( 'name' => 'Defender' ) + $captain ),
				'bench'   => array( array( 'name' => 'Reserve' ) + $captain ),
			)
		);
		$this->assertSame( array( 'Defender' ), $this->get_captains( $html ) );
	}

	/**
	 * Values of the wrong type mark nobody as the captain.
	 *
	 * @dataProvider data_wrong_types
	 *
	 * @param mixed $value Saved value.
	 */
	public function test_wrong_types_do_not_make_a_captain( $value ) {
		$html = $this->render(
			array(
				'players' => array(
					array(
						'name'    => 'Keeper',
						'captain' => $value,
					),
				),
			)
		);
		$this->assertStringContainsString( 'Keeper', $html );
		$this->assertSame( array(), $this->get_captains( $html ) );
	}

	/**
	 * Values that are not true.
	 *
	 * @return array[]
	 */
	public function data_wrong_types() {
		return array(
			'false'  => array( false ),
			'null'   => array( null ),
			'text'   => array( 'false' ),
			'number' => array( 1 ),
			'list'   => array( array( true ) ),
			'object' => array( array( 'a' => 'b' ) ),
		);
	}
}
