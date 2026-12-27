<?php
/**
 * Tests for the patterns, and for blocks that take the competition of the live blog.
 *
 * @package gaffr
 */

/**
 * Tests for the patterns.
 */
class Gaffr_Patterns_Test extends WP_UnitTestCase {

	/**
	 * Get all blocks in some content.
	 *
	 * @param array[] $blocks Parsed blocks.
	 * @return array[]
	 */
	private function flatten( $blocks ) {
		$all = array();
		foreach ( $blocks as $block ) {
			if ( $block['blockName'] ) {
				$all = array_merge( $all, array( $block ), $this->flatten( $block['innerBlocks'] ) );
			}
		}
		return $all;
	}

	/**
	 * Both have each block of a match once, and nothing that the blocks do not know.
	 */
	public function test_patterns() {
		foreach ( array( 'live-match', 'live-match-tabs' ) as $name ) {
			$pattern = WP_Block_Patterns_Registry::get_instance()->get_registered( 'gaffr/' . $name );
			$blocks  = $this->flatten( parse_blocks( $pattern['content'] ) );
			$counts  = array_count_values( array_column( $blocks, 'blockName' ) );
			foreach ( array( 'scoreboard', 'live-scores', 'standings', 'liveblog', 'match-stats' ) as $block ) {
				$this->assertSame( 1, $counts[ 'gaffr/' . $block ] ?? 0, "$name, $block" );
			}
			$this->assertSame( 2, $counts['gaffr/lineup'], $name );
			foreach ( $blocks as $block ) {
				$type = WP_Block_Type_Registry::get_instance()->get_registered( $block['blockName'] );
				$this->assertNotNull( $type, $block['blockName'] );
				$this->assertSame( array(), array_diff_key( $block['attrs'], $type->attributes, array( 'anchor' => 1 ) ), $name . ', ' . $block['blockName'] );
				$this->assertArrayNotHasKey( 'liveblogId', $block['attrs'], 'The editor gives each live blog its own.' );
				$this->assertArrayNotHasKey( 'competition', $block['attrs'], 'The live blog has it.' );
			}
		}
	}

	/**
	 * A tab that nobody has filled says so, one with content does not, and one without a block
	 * of this plugin is left alone.
	 */
	public function test_empty_tabs() {
		$content = WP_Block_Patterns_Registry::get_instance()->get_registered( 'gaffr/live-match-tabs' )['content'];
		$get     = static function ( $content ) {
			preg_match_all( '/<section[^>]* id="([a-z]+)".*?<\/section>/s', do_blocks( $content ), $tabs, PREG_SET_ORDER );
			return array_map( static fn( $html ) => trim( wp_strip_all_tags( $html ) ), array_column( $tabs, 0, 1 ) );
		};
		$tabs    = $get( $content );
		$this->assertSame( 'The lineups are not out yet.', $tabs['lineups'] );
		$this->assertSame( 'There are no stats yet.', $tabs['stats'] );
		$this->assertSame( 'There is nothing here yet.', $tabs['table'] );

		$tabs = $get( str_replace( '{"side":"home"}', '{"side":"home","teamName":"Alder","players":[{"name":"Morvy"}]}', $content ) );
		$this->assertStringContainsString( 'Morvy', $tabs['lineups'] );
		$this->assertStringNotContainsString( 'not out yet', $tabs['lineups'] );

		$block = array( 'innerBlocks' => parse_blocks( '<!-- wp:spacer --><div></div><!-- /wp:spacer -->' ) );
		$this->assertSame( '<section></section>', gaffr_fill_empty_tab( '<section></section>', $block ) );
	}

	/**
	 * With an anchor on the Tabs block, WordPress handles each arrow key twice.
	 */
	public function test_tabs_have_no_anchor() {
		$content = WP_Block_Patterns_Registry::get_instance()->get_registered( 'gaffr/live-match-tabs' )['content'];
		foreach ( $this->flatten( parse_blocks( $content ) ) as $block ) {
			if ( 'core/tabs' === $block['blockName'] ) {
				$this->assertSame( array( 'className' => 'gaffr-tabs' ), $block['attrs'] );
				$this->assertDoesNotMatchRegularExpression( '/<div[^>]* id=/', $block['innerContent'][0] );
				return;
			}
		}
		$this->fail( 'No tabs.' );
	}

	/**
	 * The scores and the table show the competition that is chosen in the live blog of the post,
	 * unless they have their own.
	 */
	public function test_competition_of_the_live_blog() {
		$block = static fn( $name, $attributes ) => get_comment_delimited_block_content( 'gaffr/' . $name, $attributes, '' );
		$add   = static fn( $title ) => self::factory()->post->create(
			array(
				'post_type'    => 'gaffr_competition',
				'post_title'   => $title,
				'post_content' => $block(
					'competition',
					array(
						'teams' => array(
							array(
								'id'   => 'ash',
								'name' => $title . ' Ash',
							),
						),
					)
				),
			)
		);
		$first = $add( 'First' );
		$other = $add( 'Other' );
		$show  = function ( $content ) {
			$post_id = self::factory()->post->create( array( 'post_content' => $content ) );
			$this->go_to( get_permalink( $post_id ) );
			setup_postdata( get_post( $post_id ) );
			return do_blocks( $content );
		};
		$live  = $block(
			'liveblog',
			array(
				'liveblogId'  => 'match-0001',
				'competition' => $first,
			)
		);
		$table = array( 'source' => 'competition' );

		$html = $show( $live . $block( 'standings', $table ) . $block( 'live-scores', array() ) );
		$this->assertStringContainsString( 'First Ash', $html );
		$this->assertStringContainsString( 'wp-block-gaffr-live-scores', $html );

		$html = $show( $live . $block( 'standings', $table + array( 'competition' => $other ) ) );
		$this->assertStringContainsString( 'Other Ash', $html );
		$this->assertStringNotContainsString( 'First Ash', $html );

		$html = $show( $block( 'standings', $table ) . $block( 'live-scores', array() ) );
		$this->assertStringNotContainsString( 'wp-block-gaffr-live-scores', $html );
	}
}
