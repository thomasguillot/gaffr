<?php
/**
 * Tests what the blocks say about a match in a few words.
 *
 * @package gaffr
 */

/**
 * The live blog tells the story, and the other blocks give the facts.
 */
class Gaffr_Facts_Test extends WP_UnitTestCase {

	const ID = 'facts-test-1';

	const BOARD = '<!-- wp:gaffr/scoreboard {"homeName":"Tarrow Bay","awayName":"Lantern Falls"} /-->';

	const LIVEBLOG = '<!-- wp:gaffr/liveblog {"liveblogId":"facts-test-1"} /-->';

	/**
	 * Post that contains the blocks.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * Write a post with a live blog.
	 *
	 * @param string $content Blocks.
	 */
	private function write_post( $content ) {
		$this->post_id = self::factory()->post->create( array( 'post_content' => $content ) );
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'live' ) );
		$this->go_to( get_permalink( $this->post_id ) );
		the_post();
	}

	/**
	 * Publish a key event.
	 *
	 * @param array $data Entry fields.
	 * @return int Entry ID.
	 */
	private function publish( $data ) {
		return gaffr_save_entry( $this->post_id, self::ID, $data + array( 'pinned' => true ) )['id'];
	}

	/**
	 * Ask for updates, as an open page does.
	 *
	 * @param array $params Parameters.
	 * @return array
	 */
	private function poll( $params = array() ) {
		$request = new WP_REST_Request( 'GET', '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::ID . '/updates' );
		$request->set_query_params( $params + array( 'timeline' => 1 ) );
		return rest_do_request( $request )->get_data();
	}

	/**
	 * Send a request as someone who can edit the post.
	 *
	 * @param string $method Method.
	 * @param string $path   Path after the live blog's own.
	 * @param array  $params Parameters.
	 * @return array
	 */
	private function ask_as_editor( $method, $path, $params ) {
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'administrator' ) ) );
		$request = new WP_REST_Request( $method, '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::ID . $path );
		foreach ( $params as $key => $value ) {
			$request->set_param( $key, $value );
		}
		$data = rest_do_request( $request )->get_data();
		wp_set_current_user( 0 );
		return $data;
	}

	/**
	 * Say that entries were last changed some time ago.
	 *
	 * @param int[] $entry_ids Entry IDs.
	 * @param int   $time      Unix timestamp.
	 */
	private function set_modified( $entry_ids, $time ) {
		global $wpdb;
		foreach ( $entry_ids as $entry_id ) {
			$wpdb->update( $wpdb->posts, array( 'post_modified_gmt' => gmdate( 'Y-m-d H:i:s', $time ) ), array( 'ID' => $entry_id ) ); // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			clean_post_cache( $entry_id );
		}
	}

	/**
	 * Get text without tags and double spaces.
	 *
	 * @param string $html HTML.
	 * @return string
	 */
	private static function read( $html ) {
		return trim( preg_replace( '/\s+/', ' ', html_entity_decode( wp_strip_all_tags( str_replace( '<', ' <', $html ) ) ) ) );
	}

	/**
	 * Get the text next to the kind of an entry on open pages.
	 *
	 * @param int $entry_id Entry ID.
	 * @return string
	 */
	private function read_labels( $entry_id ) {
		$html = array_column( $this->poll()['entries'], 'html', 'id' )[ $entry_id ];
		return self::read( preg_replace( '/^.*?<\/time>|<div class="gaffr-liveblog__content.*$/s', '', $html ) );
	}

	/**
	 * Entries, and what the key events and the timeline make of them.
	 *
	 * @return array[]
	 */
	public function data_facts() {
		$text = array( 'content' => 'A long story that <em>nobody</em> has to read twice on the same page, ever.' );
		$home = array( 'team' => 'home' ) + $text;
		$cut  = 'A long story that nobody has to read twice on…';
		return array(
			'goal'              => array(
				array(
					'kind'   => 'goal',
					'player' => 'Pellwick',
				) + $home,
				'Goal · Pellwick (Tarrow Bay)',
				'Tarrow Bay: Goal Pellwick',
			),
			'penalty'           => array(
				array(
					'kind'   => 'goal',
					'player' => 'Pellwick (pen)',
				) + $home,
				'Goal · Pellwick (pen, Tarrow Bay)',
				'Tarrow Bay: Goal Pellwick (pen)',
			),
			'own goal'          => array(
				array(
					'kind'   => 'goal',
					'player' => 'Vintner (og)',
				) + $home,
				'Own goal · Vintner (Lantern Falls)',
				'Tarrow Bay: Own goal Vintner',
			),
			'without a player'  => array( array( 'kind' => 'goal' ) + $home, 'Goal · Tarrow Bay', 'Tarrow Bay: Goal' ),
			'without a team'    => array( array( 'kind' => 'goal' ) + $text, 'Goal · ' . $cut, 'Goal ' . $cut ),
			'substitution'      => array(
				array(
					'kind'      => 'substitution',
					'player'    => 'Kestrelby',
					'playerOff' => 'Morvy',
				) + $home,
				'Substitution · Kestrelby for Morvy (Tarrow Bay)',
				'Tarrow Bay: Substitution Kestrelby for Morvy',
			),
			'a review'          => array( array( 'kind' => 'review' ) + $text, 'VAR review · ' . $cut, 'VAR review ' . $cut ),
			'kickoff'           => array( array( 'kind' => 'kick-off' ) + $text, 'Kickoff', 'Kickoff' ),
			'without a kind'    => array( $text, $cut, $cut ),
			'the kind for text' => array( array( 'kind' => 'update' ) + $text, $cut, $cut ),
			'an ampersand'      => array(
				array(
					'kind'   => 'goal',
					'player' => 'A & Co',
				) + $home,
				'Goal · A & Co (Tarrow Bay)',
				'Tarrow Bay: Goal A & Co',
			),
		);
	}

	/**
	 * Key events and timelines have the same facts, on the page and in updates.
	 *
	 * @dataProvider data_facts
	 * @param array  $data     Entry fields.
	 * @param string $line     Expected key event.
	 * @param string $timeline Expected event of the timeline.
	 */
	public function test_short_form( $data, $line, $timeline ) {
		$this->write_post( self::BOARD . '<!-- wp:gaffr/liveblog {"liveblogId":"facts-test-1","showKeyEvents":true} /--><!-- wp:gaffr/timeline /-->' );
		$id   = $this->publish( array( 'minute' => '14' ) + $data );
		$html = do_blocks( get_post( $this->post_id )->post_content );
		preg_match( '/<ol class="gaffr-liveblog__key-events-list".*?<\/ol>/s', $html, $list );
		preg_match( '/<ol class="gaffr-timeline__events".*?<\/ol>/s', $html, $events );

		$this->assertSame( '14′ ' . $line, self::read( $list[0] ) );
		$this->assertStringContainsString( 'href="#gaffr-entry-' . $id . '"', $list[0] );
		$this->assertSame( '14′ ' . $timeline, self::read( $events[0] ) );
		$this->assertSame( '14′ ' . $line, self::read( $this->poll()['keyEvents'] ) );
	}

	/**
	 * Posts, and whether their live blog lists the key events.
	 *
	 * @return array[]
	 */
	public function data_key_events() {
		$typed  = '<!-- wp:gaffr/timeline --><!-- wp:gaffr/timeline-event {"text":"Typed"} /--><!-- /wp:gaffr/timeline -->';
		$chosen = str_replace( '{"', '{"showKeyEvents":true,"', self::LIVEBLOG );
		return array(
			'alone'                         => array( self::LIVEBLOG, true ),
			'a timeline that follows'       => array( self::LIVEBLOG . '<!-- wp:gaffr/timeline /-->', false ),
			'a timeline before it'          => array( '<!-- wp:gaffr/timeline /-->' . self::LIVEBLOG, false ),
			'a timeline typed by hand'      => array( self::LIVEBLOG . $typed, true ),
			'a timeline that has no source' => array( self::LIVEBLOG . '<!-- wp:gaffr/timeline {"source":"manual"} /-->', true ),
			'a timeline of another'         => array( self::LIVEBLOG . '<!-- wp:gaffr/timeline {"liveblogId":"facts-test-2"} /-->', true ),
			'chosen with a timeline'        => array( $chosen . '<!-- wp:gaffr/timeline /-->', true ),
			'turned off'                    => array( str_replace( ':true', ':false', $chosen ), false ),
		);
	}

	/**
	 * The key events are left out next to a timeline that has them, unless chosen.
	 *
	 * @dataProvider data_key_events
	 * @param string $content  Blocks.
	 * @param bool   $expected Whether the live blog has the list.
	 */
	public function test_key_events_are_not_listed_twice( $content, $expected ) {
		$this->write_post( $content );
		$this->publish( array( 'content' => 'Something' ) );
		$this->assertSame( $expected, str_contains( do_blocks( $content ), 'gaffr-liveblog__key-event"' ) );
	}

	/**
	 * A second yellow card says so everywhere, and no longer when the first one goes.
	 */
	public function test_second_yellow_card() {
		$this->write_post( self::BOARD . self::LIVEBLOG . '<!-- wp:gaffr/timeline /-->' );
		$card   = array(
			'kind' => 'yellow-card',
			'team' => 'away',
		);
		$second = $this->publish(
			$card + array(
				'minute' => '80',
				'player' => 'Vintner',
			)
		);
		$other  = $this->publish(
			$card + array(
				'minute' => '85',
				'player' => 'Oakensley',
			)
		);
		$this->assertSame( 'Yellow card Vintner · Lantern Falls Key event', $this->read_labels( $second ) );

		$first = $this->publish(
			$card + array(
				'minute' => '20',
				'player' => 'vintner',
			)
		);
		$poll  = $this->poll();
		$this->assertSame( 'Second yellow card Vintner · Lantern Falls Key event', $this->read_labels( $second ) );
		$this->assertStringStartsWith( 'Yellow card', $this->read_labels( $first ) );
		$this->assertStringStartsWith( 'Yellow card', $this->read_labels( $other ) );
		$this->assertStringContainsString( 'Second yellow card · Vintner (Lantern Falls)', self::read( $poll['keyEvents'] ) );
		$this->assertStringContainsString( 'Lantern Falls: Second yellow card Vintner', self::read( do_blocks( '<!-- wp:gaffr/timeline /-->' ) ) );

		gaffr_set_entry_deleted( $this->post_id, self::ID, $first, true );
		$this->assertStringStartsWith( 'Yellow card', $this->read_labels( $second ) );
		$this->assertNotSame( array_column( $poll['entries'], 'version', 'id' )[ $second ], array_column( $this->poll()['entries'], 'version', 'id' )[ $second ] );
	}

	/**
	 * Two players with the same last name are not taken for one, unless the lineup
	 * has only one.
	 */
	public function test_second_yellow_card_of_someone_else() {
		foreach ( array(
			'Yellow card'        => array(),
			'Second yellow card' => array( array( 'name' => 'Jo Morvy' ), array( 'name' => 'Pellwick' ) ),
		) as $expected => $players ) {
			$lineup = '<!-- wp:gaffr/lineup ' . wp_json_encode(
				array(
					'side'    => 'home',
					'players' => $players,
				)
			) . ' /-->';
			$this->write_post( self::BOARD . self::LIVEBLOG . $lineup );
			foreach ( array( 'J. Morvy', 'Morvy' ) as $index => $player ) {
				$last = $this->publish(
					array(
						'minute' => (string) ( 20 + $index ),
						'kind'   => 'yellow-card',
						'team'   => 'home',
						'player' => $player,
					)
				);
			}
			$this->assertStringStartsWith( $expected . ' Morvy', $this->read_labels( $last ) );
		}
	}

	/**
	 * The end of a period has the score of that moment, also after a goal is added or
	 * corrected later, on pages that missed nothing else.
	 */
	public function test_score_at_the_end_of_a_period() {
		$this->write_post( self::BOARD . self::LIVEBLOG );
		$goal  = array(
			'kind' => 'goal',
			'team' => 'home',
		);
		$first = $this->publish( $goal + array( 'minute' => '14' ) );
		$half  = $this->publish(
			array(
				'kind'   => 'half-time',
				'minute' => '45',
			)
		);
		$this->publish( $goal + array( 'minute' => '60' ) );
		$full = $this->publish(
			array(
				'kind'   => 'full-time',
				'minute' => '90+3',
			)
		);
		$this->assertSame( array( 'Halftime 1–0 Key event', 'Full time 2–0 Key event' ), array( $this->read_labels( $half ), $this->read_labels( $full ) ) );
		$this->assertStringContainsString( 'Halftime · 1–0', self::read( $this->poll()['keyEvents'] ) );

		$versions = array_column( $this->poll()['entries'], 'version', 'id' );
		$this->set_modified( array( $half, $full ), time() - 600 );
		gaffr_save_entry( $this->post_id, self::ID, array( 'team' => 'away' ), $first );
		$entries = array_column( $this->poll( array( 'since' => time() ) )['entries'], null, 'id' );
		$this->assertStringContainsString( '0–1', self::read( $entries[ $half ]['html'] ) );
		$this->assertStringContainsString( '1–1', self::read( $entries[ $full ]['html'] ) );
		$this->assertNotSame( $versions[ $half ], $entries[ $half ]['version'] );
		$this->assertStringContainsString( 'data-version="' . $entries[ $half ]['version'] . '"', $entries[ $half ]['html'] );

		$editor = array_column( $this->ask_as_editor( 'GET', '', array( 'since' => time() ) )['entries'], 'who', 'id' );
		$this->assertSame( array( '0–1', '1–1' ), array( $editor[ $half ], $editor[ $full ] ) );
	}

	/**
	 * With a score that was corrected by hand, only the end of the match has one.
	 */
	public function test_corrected_score() {
		$this->write_post( self::BOARD . self::LIVEBLOG );
		$half = $this->publish(
			array(
				'kind'   => 'half-time',
				'minute' => '45',
			)
		);
		$full = $this->publish(
			array(
				'kind'   => 'full-time',
				'minute' => '90',
			)
		);
		gaffr_update_score( $this->post_id, self::ID, array( 'homeScore' => '3' ) );
		$this->assertSame( array( 'Halftime Key event', 'Full time 3–0 Key event' ), array( $this->read_labels( $half ), $this->read_labels( $full ) ) );
	}

	/**
	 * Entries, and what a scoreboard says some minutes later.
	 *
	 * @return array[]
	 */
	public function data_minutes() {
		return array(
			'just now'       => array( array( 'minute' => '80' ), 3, 'live', '80′' ),
			'too long ago'   => array( array( 'minute' => '80' ), 5, 'live', 'Live' ),
			'since kickoff'  => array( array( 'kind' => 'kick-off' ), 5, 'live', 'Live' ),
			'other text'     => array( array( 'minute' => 'Lap 34' ), 5, 'live', 'Live' ),
			'during a pause' => array( array( 'minute' => '80' ), 5, 'paused', 'Paused' ),
			'halftime'       => array( array( 'kind' => 'half-time' ), 14, 'live', 'Halftime' ),
			'full time'      => array( array( 'kind' => 'full-time' ), 300, 'live', 'Full time' ),
		);
	}

	/**
	 * The minute goes after a while, on the page and in updates. A page from a cache
	 * knows when.
	 *
	 * @dataProvider data_minutes
	 * @param array  $data     Entry fields.
	 * @param int    $age      Minutes since the entry was published.
	 * @param string $status   Status of the live blog.
	 * @param string $expected What the scoreboard says.
	 */
	public function test_old_minute( $data, $age, $status, $expected ) {
		$this->write_post( self::BOARD . self::LIVEBLOG );
		gaffr_update_state( $this->post_id, self::ID, array( 'status' => $status ) );
		$date = time() - $age * MINUTE_IN_SECONDS;
		$this->publish(
			$data + array(
				'content' => 'A text',
				'date'    => $date,
			)
		);
		$score = $this->poll()['score'];
		$html  = do_blocks( self::BOARD );
		$this->assertSame( $expected, self::read( $score['status'] ) );
		$this->assertStringContainsString( '__status-text">' . $score['status'] . '</span>', $html );

		$until = '80′' === $expected ? $date + 4 * MINUTE_IN_SECONDS : 0;
		$this->assertSame( $until, $score['until'] );
		$this->assertSame( (bool) $until, str_contains( $html, 'data-gaffr-until="' . $until . '"' ) );
	}

	/**
	 * What an editor typed in place of the minute stays.
	 */
	public function test_typed_status_stays() {
		$this->write_post( self::BOARD . self::LIVEBLOG );
		$this->publish(
			array(
				'minute'  => '80',
				'content' => 'A text',
				'date'    => time() - 60,
			)
		);
		gaffr_update_score( $this->post_id, self::ID, array( 'status' => 'Injury break' ) );
		$this->assertSame( array( 'Injury break', 0 ), array( $this->poll()['score']['status'], $this->poll()['score']['until'] ) );
	}

	/**
	 * After a correction, only an entry that ends the match has the score, and not one
	 * after which play went on.
	 */
	public function test_corrected_score_in_extra_time() {
		$this->write_post( self::BOARD . self::LIVEBLOG );
		$full = $this->publish(
			array(
				'kind'   => 'full-time',
				'minute' => '90',
			)
		);
		gaffr_update_score( $this->post_id, self::ID, array( 'homeScore' => '4' ) );
		$this->assertStringContainsString( '4–0', $this->read_labels( $full ) );
		foreach ( array(
			array( 'kind' => 'kick-off' ),
			array(
				'minute'  => '100',
				'content' => 'On we go.',
			),
		) as $play ) {
			$entry = $this->publish( $play );
			$this->assertSame( 'Full time Key event', $this->read_labels( $full ) );
			wp_delete_post( $entry, true );
		}
		$this->assertStringContainsString( '4–0', $this->read_labels( $full ) );
	}

	/**
	 * Two teams can have players of the same name.
	 */
	public function test_second_yellow_card_is_within_a_team() {
		$this->write_post( self::BOARD . self::LIVEBLOG );
		foreach ( array( 'home', 'away' ) as $team ) {
			$last = $this->publish(
				array(
					'kind'   => 'yellow-card',
					'team'   => $team,
					'player' => 'Morvy',
				)
			);
		}
		$this->assertStringStartsWith( 'Yellow card', $this->read_labels( $last ) );
	}

	/**
	 * The answer to a saved entry has its facts, so that the editor shows them at once.
	 */
	public function test_saved_entry_has_its_facts() {
		$this->write_post( self::BOARD . self::LIVEBLOG );
		$card = array(
			'kind'   => 'yellow-card',
			'team'   => 'home',
			'player' => 'Morvy',
		);
		$this->publish( $card );
		$this->assertSame( 'second-yellow-card', $this->ask_as_editor( 'POST', '/entries', $card )['shown'] );
	}

	/**
	 * Blocks around and on a timeline that WordPress hides.
	 *
	 * @return array[]
	 */
	public function data_hidden_timelines() {
		$hide = static fn( $visibility ) => '{"metadata":{"blockVisibility":' . $visibility . '}}';
		return array(
			'hidden'                 => array( '<!-- wp:gaffr/timeline ' . $hide( 'false' ) . ' /-->', true ),
			'hidden on phones'       => array( '<!-- wp:gaffr/timeline ' . $hide( '{"viewport":{"mobile":false}}' ) . ' /-->', true ),
			'in a hidden group'      => array( '<!-- wp:group ' . $hide( 'false' ) . ' --><!-- wp:gaffr/timeline /--><!-- /wp:group -->', true ),
			'next to a hidden block' => array( '<!-- wp:group ' . $hide( 'false' ) . ' --><!-- /wp:group --><!-- wp:gaffr/timeline /-->', false ),
			'shown everywhere'       => array( '<!-- wp:gaffr/timeline ' . $hide( '{"viewport":{"mobile":true}}' ) . ' /-->', false ),
		);
	}

	/**
	 * The live blog keeps its key events when some readers do not see the timeline.
	 *
	 * @dataProvider data_hidden_timelines
	 * @param string $timeline Blocks.
	 * @param bool   $expected Whether the live blog has the list.
	 */
	public function test_hidden_timeline_leaves_the_key_events( $timeline, $expected ) {
		$this->write_post( self::LIVEBLOG . $timeline );
		$this->publish( array( 'content' => 'Something' ) );
		$this->assertSame( $expected, str_contains( do_blocks( self::LIVEBLOG . $timeline ), 'gaffr-liveblog__key-event"' ) );
	}

	/**
	 * An entry whose kind is gone with its plugin has its text, and never an empty link.
	 */
	public function test_kind_of_a_plugin_that_is_off() {
		$add = static fn( $kinds ) => $kinds + array(
			'rugby-kick' => array(
				'label' => 'Kick',
				'team'  => true,
			),
		);
		add_filter( 'gaffr_kinds', $add );
		$this->write_post( self::LIVEBLOG );
		$this->publish(
			array(
				'kind'    => 'rugby-kick',
				'team'    => 'home',
				'content' => 'Wide.',
				'minute'  => '13',
			)
		);
		$this->publish(
			array(
				'kind'   => 'rugby-kick',
				'team'   => 'home',
				'minute' => '14',
			)
		);
		$this->assertSame( '13′ Kick 14′ Kick', self::read( $this->poll()['keyEvents'] ) );
		remove_filter( 'gaffr_kinds', $add );
		$this->assertSame( '13′ Wide. 14′ Update', self::read( $this->poll()['keyEvents'] ) );
	}

	/**
	 * Who renames "Update" wants to see the new name.
	 */
	public function test_renamed_update_keeps_its_name() {
		$this->write_post( self::LIVEBLOG );
		$this->publish(
			array(
				'kind'    => 'update',
				'content' => 'Morvy is down.',
			)
		);
		$this->assertStringEndsWith( ' Morvy is down.', self::read( $this->poll()['keyEvents'] ) );
		gaffr_update_state( $this->post_id, self::ID, array( 'labels' => array( 'update' => 'Injury' ) ) );
		$poll = $this->poll();
		$this->assertStringEndsWith( 'Injury · Morvy is down.', self::read( $poll['keyEvents'] ) );
		$this->assertStringEndsWith( 'Injury Morvy is down.', self::read( $poll['timeline'] ) );
	}

	/**
	 * A pause with an old minute is not live, but halftime in a pause is.
	 */
	public function test_paused_scoreboard_is_not_live() {
		foreach ( array(
			'Paused'   => '',
			'Halftime' => 'half-time',
		) as $status => $kind ) {
			$this->write_post( self::BOARD . self::LIVEBLOG );
			gaffr_update_state( $this->post_id, self::ID, array( 'status' => 'paused' ) );
			$this->publish(
				array(
					'minute'  => '45',
					'kind'    => $kind,
					'content' => 'A text',
					'date'    => time() - 600,
				)
			);
			$html = do_blocks( self::BOARD );
			$this->assertStringContainsString( '__status-text">' . $status . '<', $html );
			$hidden = 'Paused' === $status ? 1 : 0;
			$this->assertSame( $hidden, preg_match( '/__dot"[^>]* hidden>/', $html ) );
			$this->assertSame( $hidden, preg_match( '/__live [^>]* hidden>/', $html ) );
		}
	}

	/**
	 * A scoreboard whose live blog was removed is over, and does not say "Live".
	 */
	public function test_scoreboard_without_its_live_blog() {
		$board = str_replace( '{"', '{"liveblogId":"facts-test-1","', self::BOARD );
		$this->write_post( $board );
		$this->publish(
			array(
				'minute'  => '80',
				'content' => 'A text',
				'date'    => time() - 600,
			)
		);
		$html = do_blocks( $board );
		$this->assertStringContainsString( '__status-text">Ended<', $html );
		$this->assertStringContainsString( 'is-ended', $html );
	}

	/**
	 * An event that is not a match has no score.
	 */
	public function test_no_score_without_a_match() {
		$this->write_post( self::LIVEBLOG );
		$this->assertSame( 'Halftime Key event', $this->read_labels( $this->publish( array( 'kind' => 'half-time' ) ) ) );
	}
}
