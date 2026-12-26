<?php
/**
 * Tests that another plugin can add a sport with nothing but the public filters,
 * the routes and the blocks. The example in docs/add-another-sport.md is this one.
 *
 * @package gaffr
 */

/**
 * A small set for rugby.
 */
class Gaffr_Extension_Test extends WP_UnitTestCase {

	/**
	 * Post with a match.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * Filter that adds the kinds.
	 *
	 * @var callable
	 */
	private $add_sport;

	/**
	 * Add the sport, as an extension would.
	 */
	public function set_up() {
		parent::set_up();
		add_filter(
			'gaffr_icons',
			static function ( $icons ) {
				return $icons + array( 'rugby-ball' => '<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14Z"/>' );
			}
		);
		$this->add_sport = static function ( $kinds ) {
				$sport = array(
					'rugby-try'        => array(
						'label'  => 'Try',
						'icon'   => 'rugby-ball',
						'points' => 5,
					),
					'rugby-conversion' => array(
						'label'  => 'Conversion',
						'icon'   => 'rugby-ball',
						'points' => 2,
					),
					'rugby-penalty'    => array(
						'label'  => 'Penalty',
						'icon'   => 'rugby-ball',
						'points' => 3,
					),
				);
				return $kinds + $sport;
		};
		add_filter( 'gaffr_kinds', $this->add_sport );
		$author = self::factory()->user->create( array( 'role' => 'author' ) );
		wp_set_current_user( $author );
		$this->post_id = self::factory()->post->create(
			array(
				'post_author'  => $author,
				'post_content' => '<!-- wp:gaffr/scoreboard {"homeName":"Reds","awayName":"Blues"} /--><!-- wp:gaffr/liveblog {"liveblogId":"rugby-match-1"} /--><!-- wp:gaffr/timeline /-->',
			)
		);
		$this->go_to( get_permalink( $this->post_id ) );
	}

	/**
	 * Send a request about the live blog.
	 *
	 * @param string $method Method.
	 * @param string $path   Path after the live blog's own.
	 * @param array  $params Parameters.
	 * @return array
	 */
	private function send( $method, $path = '', $params = array() ) {
		$request = new WP_REST_Request( $method, '/gaffr/v1/liveblogs/' . $this->post_id . '/rugby-match-1' . $path );
		if ( 'GET' === $method ) {
			$request->set_query_params( $params );
		} else {
			$request->set_body_params( $params );
		}
		return rest_do_request( $request )->get_data();
	}

	/**
	 * Print the page and get the text of one of its blocks.
	 *
	 * @param string $block Block name without the namespace.
	 * @return string
	 */
	private function read( $block ) {
		setup_postdata( get_post( $this->post_id ) );
		foreach ( parse_blocks( get_post( $this->post_id )->post_content ) as $parsed ) {
			if ( 'gaffr/' . $block === $parsed['blockName'] ) {
				return trim( preg_replace( '/\s+/', ' ', html_entity_decode( wp_strip_all_tags( str_replace( '<', ' <', render_block( $parsed ) ) ) ) ) );
			}
		}
		return '';
	}

	/**
	 * Points, scorers, timeline and state of a match with halves of 40 minutes.
	 */
	public function test_rugby_match() {
		$this->send( 'PUT', '', array( 'status' => 'live' ) );
		$enter = function ( $minute, $kind, $team = '', $player = '' ) {
			return $this->send(
				'POST',
				'/entries',
				array(
					'minute' => $minute,
					'kind'   => $kind,
					'team'   => $team,
					'player' => $player,
					'pinned' => true,
				)
			);
		};
		$enter( '1', 'kick-off' );
		$enter( '12', 'rugby-try', 'home', 'Vale' );
		$enter( '13', 'rugby-conversion', 'home', 'Marsh' );
		$enter( '30', 'rugby-penalty', 'away', 'Finch' );
		$enter( '38', 'rugby-try', 'home', 'Vale' );
		$enter( '40', 'half-time' );
		$this->assertStringContainsString( 'Reds 12, Blues 3', $this->read( 'scoreboard' ) );
		$this->assertStringContainsString( 'Half-time', $this->read( 'scoreboard' ) );

		$missed = $enter( '41', 'rugby-try' );
		$this->assertStringContainsString( 'Reds 12, Blues 3', $this->read( 'scoreboard' ) );
		$this->send( 'PUT', '/entries/' . $missed['id'], array( 'team' => 'away' ) );

		$updates = $this->send( 'GET', '/updates', array( 'timeline' => 1 ) );
		$this->assertSame( array( '12', '8', '41&#8242;', 'live' ), array( $updates['score']['home'], $updates['score']['away'], $updates['score']['status'], $updates['state'] ) );
		$this->assertSame( '<li>Vale 12&#8242;, 38&#8242;</li><li>Marsh 13&#8242;</li>', $updates['score']['homeScorers'] );
		$this->assertSame( 3, substr_count( $updates['timeline'], 'gaffr-timeline__event--home' ) );
		$this->assertStringContainsString( 'M5 19C5 10', $updates['timeline'] );
		$this->assertStringContainsString( '12′ Reds: Try Vale', $this->read( 'timeline' ) );

		$enter( '80', 'full-time' );
		$this->assertSame( 'ended', $this->send( 'GET', '/updates' )['state'] );
	}

	/**
	 * Get what readers see of the match.
	 *
	 * @return array Score, scorers and the players named in the timeline.
	 */
	private function read_result() {
		$updates = $this->send( 'GET', '/updates', array( 'timeline' => 1 ) );
		return array( $updates['score']['home'], $updates['score']['away'], $updates['score']['homeScorers'], $updates['score']['awayScorers'], substr_count( $updates['timeline'], 'event--home' ) );
	}

	/**
	 * A result stays when the plugin that added the kind is turned off or changes its
	 * points, and so does all of an entry that is edited meanwhile.
	 */
	public function test_result_stays_without_the_extension() {
		$this->send( 'PUT', '', array( 'status' => 'live' ) );
		$try    = array(
			'minute' => '12',
			'kind'   => 'rugby-try',
			'team'   => 'home',
			'player' => 'Vale',
			'pinned' => true,
		);
		$entry  = $this->send( 'POST', '/entries', $try );
		$result = array( '5', '0', '<li>Vale 12&#8242;</li>', '', 1 );
		$this->assertSame( $result, $this->read_result() );

		remove_filter( 'gaffr_kinds', $this->add_sport );
		$this->assertSame( $result, $this->read_result() );
		$this->assertStringNotContainsString( 'Photo', $this->read( 'liveblog' ) );
		$edited = $this->send( 'PUT', '/entries/' . $entry['id'], array( 'content' => 'Over in the corner.' ) );
		$this->assertEquals( $try, array_intersect_key( $edited, $try ) );
		// The edit form sends every field, also those of a kind it does not know.
		$edited = $this->send( 'PUT', '/entries/' . $entry['id'], array_diff_key( $edited, array( 'version' => '' ) ) );
		$this->assertEquals( $try, array_intersect_key( $edited, $try ) );
		$this->assertSame( $result, $this->read_result() );

		add_filter(
			'gaffr_kinds',
			static function ( $kinds ) {
				$kinds['rugby-try'] = array(
					'label'  => 'Try',
					'points' => 4,
				);
				return $kinds;
			}
		);
		$this->send( 'PUT', '/entries/' . $entry['id'], array( 'content' => 'Old rules.' ) );
		$this->assertSame( $result, $this->read_result() );
		$this->send( 'POST', '/entries', $try );
		$this->assertSame( '9', $this->read_result()[0] );
	}

	/**
	 * An extension that removes the goal and the final whistle changes nothing in a
	 * soccer match on the same site, also in entries from before points were saved.
	 */
	public function test_removed_kinds_keep_old_results() {
		$goal = array(
			'minute' => '13',
			'kind'   => 'goal',
			'team'   => 'home',
			'player' => 'Pellwick',
			'pinned' => true,
		);
		$this->send( 'POST', '/entries', $goal );
		$old = $this->send( 'POST', '/entries', array( 'team' => 'away' ) + $goal );
		delete_post_meta( $old['id'], '_gaffr_points' );
		$this->send(
			'POST',
			'/entries',
			array(
				'minute' => '90',
				'kind'   => 'full-time',
			)
		);
		$pages = array( $this->read( 'scoreboard' ), $this->read( 'timeline' ), $this->read( 'liveblog' ) );
		$this->assertStringContainsString( 'Reds 1, Blues 1', $pages[0] );
		$this->assertStringContainsString( 'Full-time', $pages[0] );

		add_filter( 'gaffr_kinds', static fn( $kinds ) => array_diff_key( $kinds, array_flip( array( 'goal', 'full-time' ) ) ) );
		$this->send( 'PUT', '/entries/' . $old['id'], array( 'pinned' => true ) );
		$this->assertSame( $pages, array( $this->read( 'scoreboard' ), $this->read( 'timeline' ), $this->read( 'liveblog' ) ) );
		$this->assertSame( 'ended', $this->send( 'GET', '/updates' )['state'] );
		$this->assertTrue( $this->read_editor_kinds()['goal']['removed'] );
	}

	/**
	 * Get the kinds that the editor's scripts receive.
	 *
	 * @return array[] Kinds keyed by slug.
	 */
	private function read_editor_kinds() {
		do_action( 'enqueue_block_editor_assets' );
		$scripts = wp_scripts()->get_data( 'gaffr-liveblog-editor-script', 'before' );
		$script  = end( $scripts );
		preg_match( '/window\.gaffrEditor = (\{.*?\});/s', $script, $match );
		return array_column( json_decode( $match[1], true )['kinds'], null, 'slug' );
	}

	/**
	 * The editor offers the kinds, with a team and a player for those with points.
	 */
	public function test_kinds_in_the_editor() {
		$kinds = $this->read_editor_kinds();
		$this->assertSame( array( false, 1 ), array( $kinds['goal']['removed'], $kinds['goal']['points'] ) );
		$this->assertSame( array( true, 5 ), array( $kinds['rugby-try']['team'], $kinds['rugby-try']['points'] ) );
		$this->assertSame( array( false, 0 ), array( $kinds['update']['team'], $kinds['update']['points'] ) );
	}
}
