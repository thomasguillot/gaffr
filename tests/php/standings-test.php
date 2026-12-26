<?php
/**
 * Tests the standings.
 *
 * @package gaffr
 */

/**
 * League tables.
 */
class Gaffr_Standings_Test extends WP_UnitTestCase {

	/**
	 * Render a table.
	 *
	 * @param array $row        The only team.
	 * @param array $attributes Other attributes.
	 * @return string
	 */
	private static function render( $row, $attributes = array() ) {
		$attributes['rows'] = array( $row + array( 'team' => 'Alder' ) );
		return do_blocks( get_comment_delimited_block_content( 'gaffr/standings', $attributes, '' ) );
	}

	/**
	 * Get the cells of a table after the team.
	 *
	 * @param string $html HTML.
	 * @return string[]
	 */
	private static function read_cells( $html ) {
		preg_match_all( '/<td class="gaffr-standings__(?!position)[^"]*"[^>]*>(.*?)<\/td>/s', $html, $cells );
		return $cells[1];
	}

	/**
	 * Goals, a typed goal difference, and the one that is printed.
	 *
	 * @return array[]
	 */
	public function data_goal_difference() {
		return array(
			'more for'         => array( '36', '18', '', '+18' ),
			'more against'     => array( '18', '36', '', '−18' ),
			'level'            => array( '18', '18', '', '0' ),
			'corrected'        => array( '36', '18', '+15', '+15' ),
			'other digits'     => array( '٣٦', '١٨', '', '+18' ),
			'not known yet'    => array( '36', '', '', '–' ),
			'not a number'     => array( '36', 'x', '', '–' ),
			'typed on its own' => array( '', '', '−2', '−2' ),
		);
	}

	/**
	 * The goal difference follows from the goals, until one is typed.
	 *
	 * @dataProvider data_goal_difference
	 * @param string $scored   Goals for.
	 * @param string $against  Goals against.
	 * @param string $typed    Goal difference in the table.
	 * @param string $expected Goal difference on the page.
	 */
	public function test_goal_difference( $scored, $against, $typed, $expected ) {
		$cells = self::read_cells(
			self::render(
				array(
					'for'        => $scored,
					'against'    => $against,
					'difference' => $typed,
				)
			)
		);
		$this->assertCount( 8, $cells );
		$this->assertSame( $expected, $cells[6] );
	}
}
