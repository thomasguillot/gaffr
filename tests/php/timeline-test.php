<?php
/**
 * Tests the timeline.
 *
 * @package gaffr
 */

/**
 * Timelines typed by hand, and those that follow a live blog.
 */
class Gaffr_Timeline_Test extends WP_UnitTestCase {

	/**
	 * Events print the names and labels set on the timeline.
	 */
	public function test_events_use_the_names_and_labels_of_the_timeline() {
		$html = do_blocks( '<!-- wp:gaffr/timeline {"homeName":"Hosts","labels":{"goal":"Try"}} --><!-- wp:gaffr/timeline-event {"minute":"12\'","kind":"goal","side":"home","text":"Somebody"} /--><!-- wp:gaffr/timeline-event {"kind":"half-time"} /--><!-- /wp:gaffr/timeline -->' );
		$this->assertStringContainsString( 'has-sides', $html );
		$this->assertStringContainsString( '>Hosts: </span>', $html );
		$this->assertStringContainsString( '<span class="gaffr-chip__label">Try</span>', $html );
	}

	/**
	 * Team names are not shown over events that belong to neither team.
	 */
	public function test_no_team_names_without_sides() {
		$html = do_blocks( '<!-- wp:gaffr/timeline {"homeName":"Hosts"} --><!-- wp:gaffr/timeline-event {"kind":"full-time"} /--><!-- /wp:gaffr/timeline -->' );
		$this->assertStringContainsString( 'has-no-sides', $html );
		$this->assertStringNotContainsString( 'Hosts', $html );
	}

	/**
	 * An event that is not printed does not bring the team names with it.
	 */
	public function test_no_team_names_for_an_empty_event_of_a_team() {
		$html = do_blocks( '<!-- wp:gaffr/timeline {"homeName":"Hosts"} --><!-- wp:gaffr/timeline-event {"kind":"full-time"} /--><!-- wp:gaffr/timeline-event {"side":"home"} /--><!-- /wp:gaffr/timeline -->' );
		$this->assertStringContainsString( 'has-no-sides', $html );
		$this->assertStringNotContainsString( 'Hosts', $html );
	}

	/**
	 * A timeline whose events are all empty prints nothing.
	 */
	public function test_empty_events_print_nothing() {
		$this->assertSame( '', do_blocks( '<!-- wp:gaffr/timeline --><!-- wp:gaffr/timeline-event {"side":"home"} /--><!-- /wp:gaffr/timeline -->' ) );
	}

	/**
	 * A timeline that follows a live blog keeps its own events, without showing them.
	 */
	public function test_linked_timeline_leaves_out_its_own_events() {
		$post = self::factory()->post->create( array( 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"timeline-test-1"} /-->' ) );
		gaffr_save_entry(
			$post,
			'timeline-test-1',
			array(
				'content' => 'From the live blog',
				'pinned'  => true,
			)
		);
		$this->go_to( get_permalink( $post ) );
		the_post();
		$html = do_blocks( '<!-- wp:gaffr/timeline {"source":"liveblog","liveblogId":"timeline-test-1"} --><!-- wp:gaffr/timeline-event {"text":"Typed by hand","side":"home"} /--><!-- /wp:gaffr/timeline -->' );
		$this->assertStringContainsString( 'From the live blog', $html );
		$this->assertStringContainsString( 'has-no-sides', $html );
		$this->assertStringNotContainsString( 'Typed by hand', $html );
	}
}
