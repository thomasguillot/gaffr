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

	/**
	 * Saved results, and what is seen and heard of them.
	 *
	 * @return array[]
	 */
	public function data_form() {
		return array(
			'five'      => array( 'WWDLW', 'WWDLW', 'Last five: won, won, drawn, lost, won' ),
			'six'       => array( 'LWWDLW', 'WWDLW', 'Last five: won, won, drawn, lost, won' ),
			'fewer'     => array( 'DL', 'DL', 'Last results: drawn, lost' ),
			'none'      => array( '', '', '' ),
			'not a one' => array( '<b>w</b>', '', '' ),
		);
	}

	/**
	 * The column Form has the chips of the form guide, and says them in words.
	 *
	 * @dataProvider data_form
	 * @param string $form     Saved results.
	 * @param string $letters  Expected letters.
	 * @param string $expected Expected words.
	 */
	public function test_form( $form, $letters, $expected ) {
		$cell = self::read_cells( self::render( array( 'form' => $form ), array( 'showForm' => true ) ) )[8];
		preg_match_all( '/gaffr-form-guide__chip--(\w)\w+"><span aria-hidden="true">(\w)</', $cell, $chips );
		$this->assertSame( $letters, implode( '', $chips[2] ) );
		$this->assertSame( strtolower( $letters ), implode( '', $chips[1] ) );
		$this->assertSame( $expected, preg_match( '/visually-hidden">([^<]*)/', $cell, $heard ) ? $heard[1] : '' );
	}

	/**
	 * What the rows remember, and what is heard next to each position.
	 *
	 * @return array[]
	 */
	public function data_movement() {
		return array(
			'worked out'     => array( array( array( 'was' => array( 3, 1 ) ), array( 'was' => array( 1 ) ), array( 'was' => array( 2 ) ) ), array( 'Up 2 places', 'Down 1 place', 'Down 1 place' ) ),
			'a new team'     => array( array( array( 'was' => array( 1 ) ), array(), array( 'was' => array( 2 ) ) ), array( 'No change', '', 'No change' ) ),
			'typed'          => array(
				array(
					array(
						'movement' => '+1',
						'was'      => array( 1 ),
					),
					array( 'movement' => '-' ),
					array( 'movement' => '0' ),
				),
				array( 'Up 1 place', 'Down', 'No change' ),
			),
			'nothing known'  => array( array( array(), array(), array() ), array() ),
			'something else' => array( array( array( 'was' => 'x' ), array( 'was' => array( 'x' ) ), array( 'movement' => '<b>9</b>9999' ) ), array() ),
		);
	}

	/**
	 * A mark next to the position says how a team has moved, when that is known.
	 *
	 * @dataProvider data_movement
	 * @param array[]  $rows     Rows without their names.
	 * @param string[] $expected What is heard for each, or an empty array for no marks.
	 */
	public function test_movement( $rows, $expected ) {
		foreach ( $rows as $index => $row ) {
			$rows[ $index ]['team'] = 'Team ' . $index;
		}
		$html = do_blocks(
			get_comment_delimited_block_content(
				'gaffr/standings',
				array(
					'rows'         => $rows,
					'showMovement' => true,
				),
				''
			)
		);
		preg_match_all( '/<span class="gaffr-standings__movement[^"]*">(.*?)<\/td>/s', $html, $marks );
		$this->assertSame( $expected, array_map( 'wp_strip_all_tags', $marks[1] ) );
		$this->assertSame( count( array_filter( $expected ) ), substr_count( $html, '<svg' ) );
	}

	/**
	 * Columns with their priority or null, and for how many of them the table has room
	 * when each shows. The same tables as in tests/room.test.js.
	 *
	 * @return array[]
	 */
	public function data_room() {
		$soccer = array_map( '__return_empty_array', gaffr_get_standings_columns( null ) );
		return array(
			'soccer'             => array(
				$soccer,
				array(
					'played'     => 3,
					'won'        => 6,
					'drawn'      => 6,
					'lost'       => 6,
					'for'        => 8,
					'against'    => 8,
					'difference' => 2,
					'points'     => 1,
				),
			),
			'without difference' => array(
				array_diff_key( $soccer, array( 'difference' => 1 ) ),
				array(
					'played'  => 2,
					'won'     => 5,
					'drawn'   => 5,
					'lost'    => 5,
					'for'     => 7,
					'against' => 7,
					'points'  => 1,
				),
			),
			'another sport'      => array(
				array(
					'played'      => array( 'P', 'Played', null ),
					'goals'       => array( 'G', 'Goals', null ),
					'sport-bonus' => array( 'BP', 'Bonus points', null ),
					'sport-extra' => array( 'X', 'Extra', null ),
					'sport-first' => array( 'F', 'First', 95 ),
					'points'      => array( 'Pts', 'Points', 5 ),
				),
				array(
					'played'      => 3,
					'goals'       => 7,
					'sport-bonus' => 4,
					'sport-extra' => 5,
					'sport-first' => 2,
					'points'      => 1,
				),
			),
		);
	}

	/**
	 * The points are the last to go, and columns that are off leave their room to others.
	 *
	 * @dataProvider data_room
	 * @param array[] $columns  Columns.
	 * @param int[]   $expected Number of columns, keyed by column.
	 */
	public function test_room( $columns, $expected ) {
		$this->assertSame( $expected, gaffr_get_standings_room( $columns ) );
	}

	/**
	 * Number of columns, what else takes room, and the narrowest block in em. The same as
	 * in tests/room.test.js.
	 *
	 * @return array[]
	 */
	public function data_width() {
		return array(
			array( 3, array(), 14 ),
			array( 3, array( 'movement' => true ), 15 ),
			array( 3, array( 'crests' => true ), 17 ),
			array(
				3,
				array(
					'movement' => true,
					'crests'   => true,
				),
				18,
			),
			array(
				6,
				array(
					'movement' => true,
					'crests'   => true,
				),
				30,
			),
			array(
				8,
				array(
					'movement' => true,
					'form'     => true,
				),
				40,
			),
			array( 40, array(), 60 ),
		);
	}

	/**
	 * Marks, crests and the last results take room from the columns.
	 *
	 * @dataProvider data_width
	 * @param int   $count    Number of columns.
	 * @param array $with     What else takes room.
	 * @param int   $expected Width.
	 */
	public function test_width( $count, $with, $expected ) {
		$this->assertSame( $expected, gaffr_get_standings_width( $count, $with ) );
	}

	/**
	 * One crest or mark in a table is enough to leave room for it.
	 */
	public function test_crest_and_movement_take_room() {
		$this->assertStringContainsString( 'gaffr-standings__played gaffr-standings__room--14', self::render( array( 'was' => array( 1 ) ) ) );
		$html = self::render(
			array(
				'was'   => array( 1 ),
				'crest' => array( 'url' => 'https://example.org/crest.svg' ),
			),
			array( 'showMovement' => true )
		);
		$this->assertStringContainsString( 'gaffr-standings__played gaffr-standings__room--18', $html );
	}

	/**
	 * A heading and its cell hide together, and the last results are a column at every width.
	 */
	public function test_heading_and_cell_hide_together() {
		$html = self::render(
			array( 'form' => 'W' ),
			array(
				'showForm'      => true,
				'hiddenColumns' => array( 'against' ),
			)
		);
		preg_match_all( '/<th scope="col" class="([^"]*)"( role="columnheader")?/', $html, $headings );
		preg_match_all( '/<t[dh](?: scope="row")? class="([^"]*)"( role="cell")?/', strstr( $html, '<tbody>' ), $cells );
		$this->assertSame( $headings[1], $cells[1] );
		$this->assertContains( 'gaffr-standings__won gaffr-standings__room--28', $cells[1] );
		$this->assertContains( 'gaffr-standings__points', $cells[1] );
		$this->assertSame( ' role="columnheader"', end( $headings[2] ) );
		$this->assertSame( ' role="cell"', end( $cells[2] ) );
		$this->assertStringContainsString( '<table class="gaffr-standings__table gaffr-standings__table--form-36">', $html );
	}

	/**
	 * There are four looks for zones, and every further zone has the last one.
	 */
	public function test_fifth_zone_looks_like_the_fourth() {
		$zones = array_map(
			static fn( $slug ) => array(
				'slug'  => $slug,
				'label' => strtoupper( $slug ),
			),
			array( 'a', 'b', 'c', 'd', 'e' )
		);
		$html  = self::render( array( 'zone' => 'e' ), array( 'zones' => $zones ) );
		$this->assertStringContainsString( 'gaffr-standings__row--zone-4', $html );
		$this->assertStringNotContainsString( 'zone-5', $html );
	}

	/**
	 * A table without the column and the line has no trace of them.
	 */
	public function test_form_and_last_updated_are_off() {
		$html = self::render(
			array(
				'form'     => 'WWD',
				'was'      => array( 2 ),
				'movement' => '+1',
			),
			array( 'updated' => 1798303260 )
		);
		$this->assertStringStartsWith( '<div ', $html );
		foreach ( array( 'movement', '<svg', 'form', 'role="cell"', 'role="columnheader"', 'figcaption', '2026' ) as $trace ) {
			$this->assertStringNotContainsString( $trace, $html );
		}
	}

	/**
	 * The line says when the table changed, in the format and time zone of the site, and
	 * only when that is known.
	 */
	public function test_last_updated() {
		update_option( 'timezone_string', 'America/New_York' );
		update_option( 'date_format', 'j F Y' );
		update_option( 'time_format', 'H:i' );
		$html = self::render(
			array(),
			array(
				'showUpdated' => true,
				'updated'     => 1798303260,
			)
		);
		$this->assertStringContainsString( '<time datetime="2026-12-26T16:41:00+00:00">26 December 2026 at 11:41</time></figcaption></figure>', $html );
		$this->assertSame( 1, preg_match( '/^<figure [^>]*aria-labelledby="([^"]+)".*<caption id="\1"/s', $html ) );

		$this->assertStringNotContainsString( 'figcaption', self::render( array(), array( 'showUpdated' => true ) ) );
		$ahead = self::render(
			array(),
			array(
				'showUpdated' => true,
				'updated'     => time() + DAY_IN_SECONDS,
			)
		);
		$this->assertStringContainsString( wp_date( 'j F Y' ), $ahead );
	}
}
