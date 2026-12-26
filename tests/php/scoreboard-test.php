<?php
/**
 * Tests the scoreboard.
 *
 * @package gaffr
 */

/**
 * Parts of the scoreboard that can be turned off.
 */
class Gaffr_Scoreboard_Test extends WP_UnitTestCase {

	const PARTS = array(
		'homeName'    => 'Hosts',
		'competition' => 'Coast Cup',
		'venue'       => 'Harbor Park',
		'homeScorers' => array( array( 'text' => 'Pellwick 13' ) ),
	);

	const OFF = array(
		'showCompetition' => false,
		'showScorers'     => false,
		'showVenue'       => false,
	);

	/**
	 * Render a scoreboard.
	 *
	 * @param array $attributes Block attributes.
	 * @return string
	 */
	private function render( $attributes ) {
		return do_blocks( get_comment_delimited_block_content( 'gaffr/scoreboard', $attributes, '' ) );
	}

	/**
	 * Parts show unless they are turned off, and what was entered in them stays off the page.
	 */
	public function test_parts_can_be_turned_off() {
		$shown  = $this->render( self::PARTS );
		$hidden = $this->render( self::PARTS + self::OFF );
		foreach ( array( 'Coast Cup', 'Harbor Park', 'Pellwick 13' ) as $text ) {
			$this->assertStringContainsString( $text, $shown );
			$this->assertStringNotContainsString( $text, $hidden );
		}
		$this->assertStringContainsString( 'Hosts', $hidden );
	}

	/**
	 * A scoreboard with nothing left to show prints nothing.
	 */
	public function test_only_hidden_parts_print_nothing() {
		$this->assertSame( '', $this->render( array_diff_key( self::PARTS, array( 'homeName' => '' ) ) + self::OFF ) );
	}

	/**
	 * A linked scoreboard keeps the elements that the script on the page fills in, out of sight.
	 */
	public function test_linked_scorers_stay_hidden() {
		$post_id = self::factory()->post->create( array( 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"test-liveblog-1"} /-->' ) );
		$this->go_to( get_permalink( $post_id ) );
		$GLOBALS['post'] = get_post( $post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$html            = $this->render( self::PARTS + self::OFF + array( 'liveblogId' => 'test-liveblog-1' ) );
		$this->assertStringContainsString( '<div hidden><div class="gaffr-scoreboard__details"', $html );
	}

	/**
	 * Names, scores and how much room they need.
	 *
	 * @return array[]
	 */
	public function data_fits() {
		$cases = json_decode( file_get_contents( dirname( __DIR__ ) . '/fixtures/scoreboard-fit.json' ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		return array_combine( array_column( $cases, 'name' ), array_map( static fn( $row ) => array( $row ), $cases ) );
	}

	/**
	 * The same as in the editor and the script of the live blog.
	 *
	 * @dataProvider data_fits
	 * @param array $row Names, score, text and the expected number.
	 */
	public function test_room_for_the_names( $row ) {
		$this->assertSame( $row['expected'], gaffr_get_scoreboard_fit( $row['names'], $row['score'], $row['text'] ) );
	}

	/**
	 * The layout is the same whatever the status says.
	 */
	public function test_status_does_not_change_the_layout() {
		$board = array(
			'homeName'  => 'Saltmarrow',
			'awayName'  => 'Tidemouth',
			'homeScore' => '1',
			'awayScore' => '0',
		);
		foreach ( array( "12'", 'Half-time', 'After extra time' ) as $status ) {
			$this->assertStringNotContainsString( 'data-gaffr-fit', $this->render( $board + array( 'status' => $status ) ) );
		}
	}

	/**
	 * A scoreboard with short names has nothing that a narrow screen changes.
	 */
	public function test_only_long_names_need_rows() {
		$score = array(
			'homeScore' => '1',
			'awayScore' => '0',
		);
		$this->assertStringNotContainsString( 'data-gaffr-fit', $this->render( $score + array( 'homeName' => 'Lantern Falls' ) ) );
		$this->assertStringContainsString( 'data-gaffr-fit="1"', $this->render( $score + array( 'homeName' => 'Brackenholt' ) ) );
	}
}
