<?php
/**
 * Tests the goals and cards of the players in a lineup.
 *
 * @package gaffr
 */

/**
 * Matching, counting and following.
 */
class Gaffr_Players_Test extends WP_UnitTestCase {

	const ID = 'test-liveblog-1';

	const LIVEBLOG = '<!-- wp:gaffr/liveblog {"liveblogId":"test-liveblog-1"} /-->';

	const BOARD = '<!-- wp:gaffr/scoreboard {"homeName":"Tarrow Bay","awayName":"Lantern Falls"} /-->';

	/**
	 * Post that contains the block.
	 *
	 * @var int
	 */
	private $post_id;

	/**
	 * Create a published post with a live blog.
	 */
	public function set_up() {
		parent::set_up();
		$this->post_id = self::factory()->post->create( array( 'post_content' => self::LIVEBLOG ) );
	}

	/**
	 * Read the cases that the editor's script is tested with too.
	 *
	 * @param string $group Group.
	 * @return array[]
	 */
	private static function cases( $group ) {
		$cases = json_decode( file_get_contents( dirname( __DIR__ ) . '/fixtures/lineups.json' ), true )[ $group ]; // phpcs:ignore WordPress.WP.AlternativeFunctions
		return array_combine(
			array_column( $cases, 'name' ),
			array_map(
				static function ( $row ) {
					return array( $row );
				},
				$cases
			)
		);
	}

	/**
	 * Names and their words.
	 *
	 * @return array[]
	 */
	public function data_words() {
		return self::cases( 'words' );
	}

	/**
	 * Names are compared without case, accents and punctuation, in any site language.
	 *
	 * @dataProvider data_words
	 * @param array $row Name and expected words.
	 */
	public function test_words( $row ) {
		$this->assertSame( $row['expected'], gaffr_get_name_words( $row['name'] ) );
		add_filter(
			'locale',
			static function () {
				return 'de_DE';
			}
		);
		$this->assertSame( $row['expected'], gaffr_get_name_words( $row['name'] ) );
	}

	/**
	 * Lineups and players to find in them.
	 *
	 * @return array[]
	 */
	public function data_find() {
		return self::cases( 'find' );
	}

	/**
	 * A goal goes to the one player it can be, or to nobody.
	 *
	 * @dataProvider data_find
	 * @param array $row Lineup, player and expected place.
	 */
	public function test_find( $row ) {
		$event = array(
			'side' => 'home',
			'type' => 'goal',
			'name' => $row['player'],
		);
		$this->assertSame( null === $row['expected'] ? array() : array( $row['expected'] ), array_keys( gaffr_count_marks( array( $event ), 'home', $row['lineup'] ) ) );
	}

	/**
	 * Events and the marks that come from them.
	 *
	 * @return array[]
	 */
	public function data_counts() {
		return self::cases( 'counts' );
	}

	/**
	 * Goals and cards are counted per player.
	 *
	 * @dataProvider data_counts
	 * @param array $row Events, side and expected marks.
	 */
	public function test_counts( $row ) {
		$marks = gaffr_count_marks( $row['events'], $row['side'], array( 'Marsh', 'Romy Kestrelby' ) );
		ksort( $marks );
		$this->assertSame( $row['expected'], $marks );
	}

	/**
	 * Lineups and their sides.
	 *
	 * @return array[]
	 */
	public function data_sides() {
		return self::cases( 'sides' );
	}

	/**
	 * A lineup has a side by choice, name or order.
	 *
	 * @dataProvider data_sides
	 * @param array $row Lineups, team names and expected sides.
	 */
	public function test_sides( $row ) {
		$this->assertSame( $row['expected'], gaffr_get_lineup_sides( $row['lineups'], $row['teams'] ) );
	}

	/**
	 * Kind, team and player of entries, and what they say.
	 *
	 * @return array[]
	 */
	public function data_events() {
		return array(
			'goal'                 => array( 'goal', 'home', 'Pellwick', array( 'home', 'goal', 'Pellwick' ) ),
			'penalty'              => array( 'goal', 'home', 'Pellwick (pen)', array( 'home', 'goal', 'Pellwick' ) ),
			'own goal'             => array( 'goal', 'home', 'Vintner (og)', array( 'away', 'own-goal', 'Vintner' ) ),
			'own goal with dots'   => array( 'goal', 'away', 'Pellwick (O.G.)', array( 'home', 'own-goal', 'Pellwick' ) ),
			'own goal in words'    => array( 'goal', 'away', 'Pellwick (own goal)', array( 'home', 'own-goal', 'Pellwick' ) ),
			'card with a note'     => array( 'red-card', 'home', 'Pellwick (og)', array( 'home', 'red-card', 'Pellwick' ) ),
			'without a team'       => array( 'goal', '', 'Pellwick', null ),
			'without a player'     => array( 'goal', 'home', '', null ),
			'only a note'          => array( 'goal', 'home', '(og)', null ),
			'substitution'         => array( 'substitution', 'home', 'Pellwick', null ),
			'card of another kind' => array( 'card', 'home', 'Pellwick', null ),
		);
	}

	/**
	 * An own goal belongs to the player's team, not to the one that gets the goal.
	 *
	 * @dataProvider data_events
	 * @param string        $kind     Kind.
	 * @param string        $team     Team.
	 * @param string        $player   Player.
	 * @param string[]|null $expected Side, type and name.
	 */
	public function test_events( $kind, $team, $player, $expected ) {
		$event = gaffr_get_player_event( compact( 'kind', 'team', 'player' ) );
		$this->assertSame( $expected, $event ? array_values( $event ) : null );
	}

	/**
	 * Players of a substitution, what lineups get and what readers see without a text.
	 *
	 * @return array[]
	 */
	public function data_substitutions() {
		return array(
			'both'           => array( 'Hartigan', 'Marsh', 'home', array( 'sub-on Hartigan', 'sub-off Marsh' ), 'Hartigan for Marsh' ),
			'only on'        => array( 'Hartigan', '', 'home', array( 'sub-on Hartigan' ), 'Hartigan' ),
			'only off'       => array( '', 'Marsh', 'home', array( 'sub-off Marsh' ), 'Marsh goes off' ),
			'without a team' => array( 'Hartigan', 'Marsh', '', array(), 'Hartigan for Marsh' ),
			'nobody'         => array( '', '', 'home', array(), '' ),
		);
	}

	/**
	 * A substitution gives an event for each player, with the minute in one notation.
	 *
	 * @dataProvider data_substitutions
	 * @param string   $on       Player on.
	 * @param string   $off      Player off.
	 * @param string   $team     Team.
	 * @param string[] $expected Types and names.
	 * @param string   $text     Text for readers.
	 */
	public function test_substitutions( $on, $off, $team, $expected, $text ) {
		$entry  = $this->save(
			array(
				'kind'      => 'substitution',
				'minute'    => '64',
				'team'      => $team,
				'player'    => $on,
				'playerOff' => $off,
			)
		);
		$events = array();
		foreach ( gaffr_get_player_events( $this->post_id, self::ID ) as $event ) {
			$events[] = $event['type'] . ' ' . $event['name'];
			$this->assertSame( array( 'home', "64'" ), array( $event['side'], $event['minute'] ) );
		}
		$this->assertSame( $expected, $events );
		$this->assertSame( $text, gaffr_entry_text( $entry ) );
		$this->assertSame( '', $this->save( array( 'kind' => 'goal' ), $entry['id'] )['playerOff'] );
	}

	/**
	 * An own goal can be marked in the language of the site too.
	 */
	public function test_translated_own_goal() {
		add_filter(
			'gettext_with_context_gaffr',
			static function ( $translation, $text ) {
				return 'OG' === $text ? 'C.S.C.' : $translation;
			},
			10,
			2
		);
		$event = array(
			'kind'   => 'goal',
			'team'   => 'home',
			'player' => 'Vintner (csc)',
		);
		$this->assertSame( 'own-goal', gaffr_get_player_event( $event )['type'] );
	}

	/**
	 * An own goal that was saved in the language of an editor is one for readers in
	 * that of the site, and the other way around.
	 */
	public function test_own_goal_across_languages() {
		$abbreviation = '';
		add_filter(
			'gettext_with_context_gaffr',
			static function ( $translation, $text ) use ( &$abbreviation ) {
				return 'OG' === $text && $abbreviation ? $abbreviation : $translation;
			},
			10,
			2
		);
		foreach ( array(
			array( 'ET', 'Vintner (et)', '', 'Vintner (og)' ),
			array( '', 'Vintner (OG)', 'C.S.C.', 'Vintner (c.s.c.)' ),
		) as list( $abbreviation, $typed, $other, $expected ) ) {
			$entry        = $this->save( array( 'player' => $typed ) );
			$abbreviation = $other;
			$this->assertSame(
				array(
					'side' => 'away',
					'type' => 'own-goal',
					'name' => 'Vintner',
				),
				gaffr_get_player_event( $entry )
			);
			$this->assertSame( $expected, gaffr_rest_editor_entry( $entry )['player'] );
			$this->assertSame( $expected, gaffr_entry_text( $entry ) );
			$this->assertSame( $expected, gaffr_get_counted_match( $this->post_id, self::ID )['homeScorers'][0]['text'] );
			wp_delete_post( $entry['id'], true );
		}
	}

	/**
	 * Values for goals, own goals and the card of a player, and what is heard.
	 *
	 * @return array[]
	 */
	public function data_typed() {
		return array(
			'nothing'             => array( array(), '' ),
			'a goal'              => array( array( 'goals' => 1 ), '1 goal' ),
			'goals and a card'    => array(
				array(
					'goals' => 2,
					'card'  => 'yellow',
				),
				'2 goals, yellow card',
			),
			'all of it'           => array(
				array(
					'goals'    => '3',
					'ownGoals' => 2,
					'card'     => 'second-yellow',
				),
				'3 goals, 2 own goals, second yellow card',
			),
			'yellow and red'      => array( array( 'card' => 'yellow-red' ), 'yellow card, red card' ),
			'too many'            => array( array( 'goals' => 1e300 ), '99 goals' ),
			'less than none'      => array( array( 'goals' => -4 ), '' ),
			'text'                => array( array( 'goals' => '<script>' ), '' ),
			'a list'              => array(
				array(
					'goals' => array( 2 ),
					'card'  => array( 'red' ),
				),
				'',
			),
			'true'                => array(
				array(
					'goals' => true,
					'card'  => true,
				),
				'',
			),
			'a card nobody knows' => array( array( 'card' => 'blue' ), '' ),
			'on and off'          => array(
				array(
					'on'  => '46',
					'off' => "80'",
				),
				'came on 46&#8242;, went off 80&#8242;',
			),
			'on, minute unknown'  => array( array( 'on' => '' ), 'came on' ),
			'markup as a minute'  => array( array( 'off' => '<b>1</b>" x="' ), 'went off 1&quot; x=&quot;' ),
			'a number as minute'  => array( array( 'on' => 46 ), '' ),
		);
	}

	/**
	 * Goals and cards entered by hand are printed, and values of the wrong type are not.
	 *
	 * @dataProvider data_typed
	 * @param array  $player   Player.
	 * @param string $expected What screen readers get.
	 */
	public function test_typed_marks( $player, $expected ) {
		$html = $this->render( self::lineup( array( 'players' => array( array( 'name' => 'Pellwick' ) + $player ) ) ) );
		$this->assertSame( array( 'Pellwick' => $expected ), self::read( $html ) );
		$this->assertStringNotContainsString( 'data-gaffr-', $html );
	}

	/**
	 * Get the markup of a lineup.
	 *
	 * @param array $attributes Block attributes.
	 * @return string
	 */
	private static function lineup( $attributes ) {
		return get_comment_delimited_block_content( 'gaffr/lineup', $attributes, '' );
	}

	/**
	 * Get the markup of a lineup with some names.
	 *
	 * @param string   $team  Team.
	 * @param string[] $names Players.
	 * @param array    $more  More attributes.
	 * @return string
	 */
	private static function team( $team, $names, $more = array() ) {
		$players = array();
		foreach ( $names as $name ) {
			$players[] = array( 'name' => $name );
		}
		return self::lineup(
			array(
				'teamName' => $team,
				'players'  => $players,
			) + $more
		);
	}

	/**
	 * Give the post other content and render it.
	 *
	 * @param string $content Content.
	 * @return string
	 */
	private function render( $content ) {
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => wp_slash( $content ),
			)
		);
		$GLOBALS['post'] = get_post( $this->post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		return do_blocks( $GLOBALS['post']->post_content );
	}

	/**
	 * Read what lineups say about each player.
	 *
	 * @param string $html HTML.
	 * @return string[] Goals and cards, keyed by name.
	 */
	private static function read( $html ) {
		preg_match_all( '#<li class="gaffr-lineup__(?:player|substitute)".*?</li>#s', $html, $items );
		$marks = array();
		foreach ( $items[0] as $item ) {
			preg_match( '#gaffr-lineup__name">([^<]*)#', $item, $name );
			preg_match( '#gaffr-lineup__marks"><span class="gaffr-visually-hidden">([^<]*)#', $item, $text );
			$marks[ $name[1] ] = isset( $text[1] ) ? $text[1] : '';
		}
		return $marks;
	}

	/**
	 * Publish or change an entry.
	 *
	 * @param array $data     Entry fields.
	 * @param int   $entry_id Entry to change.
	 * @return array
	 */
	private function save( $data, $entry_id = 0 ) {
		$new = array(
			'kind' => 'goal',
			'team' => 'home',
		);
		return gaffr_save_entry( $this->post_id, self::ID, $data + ( $entry_id ? array() : $new ), $entry_id );
	}

	/**
	 * Post contents, and what the lineup of the home team then shows for Marsh, who
	 * has a goal. The other team has a Marsh too.
	 *
	 * @return array[]
	 */
	public function data_following() {
		$home   = array( 'Marsh', 'Pellwick' );
		$away   = array( 'I. Marsh' );
		$second = str_replace( 'liveblog-1', 'liveblog-2', self::LIVEBLOG );
		return array(
			'by name, away first'       => array( self::BOARD . self::LIVEBLOG . self::team( 'Lantern Falls', $away ) . self::team( 'Tarrow Bay', $home ), '1 goal' ),
			'by order'                  => array( self::LIVEBLOG . self::team( '', $home ) . self::team( '', $away ), '1 goal' ),
			'side was chosen'           => array( self::LIVEBLOG . self::team( '', $home, array( 'side' => 'away' ) ), '' ),
			'alone with another name'   => array( self::BOARD . self::LIVEBLOG . self::team( 'Reds', $home ), '' ),
			'names of the timeline'     => array( '<!-- wp:gaffr/timeline {"homeName":"Reds","awayName":"Blues"} /-->' . self::LIVEBLOG . self::team( 'Blues', $home ), '' ),
			'entered manually'          => array( self::LIVEBLOG . self::team( '', $home, array( 'source' => 'manual' ) ), '' ),
			'another live blog'         => array( $second . self::LIVEBLOG . self::team( '', $home ), '' ),
			'chosen by ID'              => array( $second . self::LIVEBLOG . self::team( '', $home, array( 'liveblogId' => self::ID ) ), '1 goal' ),
			'the live blog was removed' => array( self::team( '', $home, array( 'liveblogId' => self::ID ) ), '1 goal' ),
			'no live blog'              => array( self::team( '', $home ), '' ),
		);
	}

	/**
	 * A lineup follows the live blog in its post, for its own team.
	 *
	 * @dataProvider data_following
	 * @param string $content  Post content.
	 * @param string $expected What Marsh has.
	 */
	public function test_following( $content, $expected ) {
		$this->save( array( 'player' => 'Marsh' ) );
		$shown = self::read( $this->render( $content ) );
		$this->assertSame( $expected, $shown['Marsh'] );
		$this->assertSame( '', $shown['Pellwick'] );
		$this->assertSame( '', isset( $shown['I. Marsh'] ) ? $shown['I. Marsh'] : '' );
	}

	/**
	 * Goals entered by hand before there was a live blog stay as they are.
	 */
	public function test_typed_marks_stay_next_to_a_live_blog() {
		$this->save( array( 'player' => 'Marsh' ) );
		$players = array(
			array( 'name' => 'Marsh' ),
			array(
				'name'  => 'Pellwick',
				'goals' => 3,
			),
		);
		$html    = $this->render( self::LIVEBLOG . self::lineup( array( 'players' => $players ) ) );
		$this->assertSame(
			array(
				'Marsh'    => '',
				'Pellwick' => '3 goals',
			),
			self::read( $html )
		);
	}

	/**
	 * Ask for updates, as a reader's page does.
	 *
	 * @return array
	 */
	private function poll() {
		return rest_do_request( new WP_REST_Request( 'GET', '/gaffr/v1/liveblogs/' . $this->post_id . '/' . self::ID . '/updates' ) )->get_data();
	}

	/**
	 * Apply an answer to a page, as the live blog's script does.
	 *
	 * @param string $html   Page.
	 * @param array  $answer Answer.
	 * @return string
	 */
	private static function apply( $html, $answer ) {
		return preg_replace_callback(
			'#(data-gaffr-player="(\w+)">(?:(?!</li>).)*?)<span class="gaffr-lineup__marks"[^>]*>.*?</li>#s',
			static function ( $item ) use ( $answer ) {
				$marks = (array) $answer['lineups'];
				$html  = isset( $marks[ $item[2] ] ) ? $marks[ $item[2] ] : '';
				return $item[1] . '<span class="gaffr-lineup__marks"' . ( '' === $html ? ' hidden' : '' ) . '>' . $html . '</span></li>';
			},
			$html
		);
	}

	/**
	 * Every change to an entry corrects the lineups on open pages, on the pitch and
	 * on the bench, to what a new page shows.
	 */
	public function test_changes_reach_open_pages() {
		$content = self::BOARD . self::LIVEBLOG . self::team( 'Tarrow Bay', array( 'Marsh' ), array( 'bench' => array( array( 'name' => 'Pellwick' ) ) ) );
		$lineup  = static function ( $html ) {
			return substr( $html, strpos( $html, 'gaffr-lineup__header' ) );
		};
		$page    = $lineup( $this->render( $content ) );
		$entry   = array();
		$steps   = array(
			'publish'         => function () use ( &$entry ) {
				$entry = $this->save( array( 'player' => 'Pellwick' ) );
				return array( '', '1 goal' );
			},
			'change player'   => function () use ( &$entry ) {
				$this->save( array( 'player' => 'Marsh' ), $entry['id'] );
				return array( '1 goal', '' );
			},
			'change the kind' => function () use ( &$entry ) {
				$this->save( array( 'kind' => 'yellow-card' ), $entry['id'] );
				return array( 'yellow card', '' );
			},
			'another card'    => function () {
				$this->save(
					array(
						'kind'   => 'yellow-card',
						'player' => 'Marsh',
					)
				);
				return array( 'second yellow card', '' );
			},
			'delete'          => function () use ( &$entry ) {
				gaffr_set_entry_deleted( $this->post_id, self::ID, $entry['id'], true );
				return array( 'yellow card', '' );
			},
			'undo'            => function () use ( &$entry ) {
				gaffr_set_entry_deleted( $this->post_id, self::ID, $entry['id'], false );
				return array( 'second yellow card', '' );
			},
			'substitution'    => function () use ( &$entry ) {
				$this->save(
					array(
						'kind'      => 'substitution',
						'minute'    => '64',
						'player'    => 'Pellwick',
						'playerOff' => 'Marsh',
					),
					$entry['id']
				);
				return array( 'yellow card, went off 64&#8242;', 'came on 64&#8242;' );
			},
			'other team'      => function () use ( &$entry ) {
				$this->save( array( 'team' => 'away' ), $entry['id'] );
				return array( 'yellow card', '' );
			},
		);
		foreach ( $steps as $name => $change ) {
			$expected = $change();
			$page     = self::apply( $page, $this->poll() );
			$this->assertSame( $expected, array_values( self::read( $page ) ), $name );
			$this->assertSame( $lineup( $this->render( $content ) ), $page, $name );
		}
	}

	/**
	 * Only a post with a lineup that follows has marks in its answers. The page does
	 * not have to ask for them.
	 */
	public function test_answers_stay_small() {
		$this->save( array( 'player' => 'Marsh' ) );
		foreach ( array(
			'no lineup'        => array( '', null ),
			'entered manually' => array( self::team( '', array( 'Marsh' ), array( 'source' => 'manual' ) ), null ),
			'nobody scored'    => array( self::team( '', array( 'Pellwick' ) ), 0 ),
			'one of two'       => array( self::team( '', array( 'Marsh', 'Pellwick' ) ), 1 ),
		) as $name => list( $lineup, $expected ) ) {
			$this->render( self::LIVEBLOG . $lineup );
			$answer = $this->poll();
			$this->assertSame( $expected, isset( $answer['lineups'] ) ? count( (array) $answer['lineups'] ) : null, $name );
		}
	}

	/**
	 * An open page keeps its marks when the lineup changes in the post: they go with
	 * the player and not with the place.
	 */
	public function test_marks_follow_the_player() {
		$this->save( array( 'player' => 'Marsh' ) );
		$page = $this->render( self::LIVEBLOG . self::team( 'Reds', array( 'Marsh', 'Pellwick' ) ) );
		$this->render( self::LIVEBLOG . self::team( 'Reds', array( 'Pellwick', 'Marsh' ) ) );
		$this->assertSame(
			array(
				'Marsh'    => '1 goal',
				'Pellwick' => '',
			),
			self::read( self::apply( $page, $this->poll() ) )
		);
	}

	/**
	 * A lineup in a synced pattern follows, and open pages update it. One in a
	 * template only follows by name.
	 */
	public function test_patterns_and_templates() {
		$this->save( array( 'player' => 'Marsh' ) );
		$lineup  = self::team( 'Tarrow Bay', array( 'Marsh' ) );
		$pattern = self::factory()->post->create(
			array(
				'post_type'    => 'wp_block',
				'post_content' => $lineup,
			)
		);
		$html    = $this->render( self::BOARD . self::LIVEBLOG . '<!-- wp:block {"ref":' . $pattern . '} /-->' );
		$this->assertSame( array( 'Marsh' => '1 goal' ), self::read( $html ) );
		$this->assertCount( 1, (array) $this->poll()['lineups'] );

		$this->render( self::BOARD . self::LIVEBLOG );
		$html = do_blocks( $lineup );
		$this->assertSame( array( 'Marsh' => '1 goal' ), self::read( $html ) );
		$this->assertStringNotContainsString( 'data-gaffr-follows', $html );
		$this->assertSame( array( 'Marsh' => '' ), self::read( do_blocks( self::team( 'Reds', array( 'Marsh' ) ) ) ) );
	}

	/**
	 * A lineup outside the content does not give away entries behind a password.
	 */
	public function test_password() {
		$this->save( array( 'player' => 'Marsh' ) );
		$this->render( self::LIVEBLOG );
		$lineup = self::team( '', array( 'Marsh' ), array( 'side' => 'home' ) );
		$this->assertSame( array( 'Marsh' => '1 goal' ), self::read( do_blocks( $lineup ) ) );
		wp_update_post(
			array(
				'ID'            => $this->post_id,
				'post_password' => 'sesame',
			)
		);
		$GLOBALS['post'] = get_post( $this->post_id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		$this->assertSame( array( 'Marsh' => '' ), self::read( do_blocks( $lineup ) ) );
	}

	/**
	 * Attributes nobody would save.
	 *
	 * @return array[]
	 */
	public function data_hostile() {
		$script = '<script>Marsh';
		return array(
			'wrong types'  => array(
				array(
					'teamName'   => array( 'x' ),
					'side'       => array( 'a' => 1 ),
					'liveblogId' => array( 'x' ),
					'source'     => 7,
					'players'    => 'x',
					'bench'      => array( 'a' => array( 'name' => array( 'b' => 1 ) ) ),
				),
			),
			'markup'       => array(
				array(
					'players' => array(
						array(
							'name'  => $script,
							'goals' => $script,
							'card'  => $script,
						),
					),
				),
			),
			'many players' => array( array( 'bench' => array_fill( 0, 5000, array( 'name' => 'Marsh' ) ) ) ),
		);
	}

	/**
	 * Lineups that are not what they should be break nothing.
	 *
	 * @dataProvider data_hostile
	 * @param array $attributes Attributes.
	 */
	public function test_hostile_lineups( $attributes ) {
		$this->save( array( 'player' => 'Marsh' ) );
		$html = $this->render( self::LIVEBLOG . self::lineup( $attributes ) );
		$this->assertStringNotContainsString( '<script', $html );
		$this->assertArrayHasKey( 'revision', $this->poll() );
	}
}
