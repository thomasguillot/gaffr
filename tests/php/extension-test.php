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
		add_filter(
			'gaffr_kinds',
			static function ( $kinds ) {
				$sport = array(
					'try'        => array(
						'label'  => 'Try',
						'icon'   => 'rugby-ball',
						'points' => 5,
					),
					'conversion' => array(
						'label'  => 'Conversion',
						'icon'   => 'rugby-ball',
						'points' => 2,
					),
					'penalty'    => array(
						'label'  => 'Penalty',
						'icon'   => 'rugby-ball',
						'points' => 3,
					),
				);
				unset( $kinds['goal'] );
				return $sport + $kinds;
			}
		);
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
		$enter( '12', 'try', 'home', 'Vale' );
		$enter( '13', 'conversion', 'home', 'Marsh' );
		$enter( '30', 'penalty', 'away', 'Finch' );
		$enter( '38', 'try', 'home', 'Vale' );
		$enter( '40', 'half-time' );
		$this->assertStringContainsString( 'Reds 12, Blues 3', $this->read( 'scoreboard' ) );
		$this->assertStringContainsString( 'Half-time', $this->read( 'scoreboard' ) );

		$missed = $enter( '41', 'try' );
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
	 * The editor offers the kinds, with a team and a player for those with points.
	 */
	public function test_kinds_in_the_editor() {
		do_action( 'enqueue_block_editor_assets' );
		$script = implode( wp_scripts()->get_data( 'gaffr-liveblog-editor-script', 'before' ) );
		preg_match( '/window\.gaffrEditor = (\{.*?\});/s', $script, $match );
		$kinds = array_column( json_decode( $match[1], true )['kinds'], null, 'slug' );
		$this->assertArrayNotHasKey( 'goal', $kinds );
		$this->assertSame( array( true, 5 ), array( $kinds['try']['team'], $kinds['try']['points'] ) );
		$this->assertSame( array( false, 0 ), array( $kinds['update']['team'], $kinds['update']['points'] ) );
	}
}
