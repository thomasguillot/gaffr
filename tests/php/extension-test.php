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
		$enter( '13', 'rugby-conversion', 'home', 'Morvy' );
		$enter( '30', 'rugby-penalty', 'away', 'Finch' );
		$enter( '38', 'rugby-try', 'home', 'Vale' );
		$enter( '40', 'half-time' );
		$this->assertStringContainsString( 'Reds 12, Blues 3', $this->read( 'scoreboard' ) );
		$this->assertStringContainsString( 'Halftime', $this->read( 'scoreboard' ) );

		$missed = $enter( '41', 'rugby-try' );
		$this->assertStringContainsString( 'Reds 12, Blues 3', $this->read( 'scoreboard' ) );
		$this->send( 'PUT', '/entries/' . $missed['id'], array( 'team' => 'away' ) );

		$updates = $this->send( 'GET', '/updates', array( 'timeline' => 1 ) );
		$this->assertSame( array( '12', '8', '41&#8242;', 'live' ), array( $updates['score']['home'], $updates['score']['away'], $updates['score']['status'], $updates['state'] ) );
		$this->assertSame( '<li>Vale 12&#8242;, 38&#8242;</li><li>Morvy 13&#8242;</li>', $updates['score']['homeScorers'] );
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
		$this->assertStringContainsString( 'Full time', $pages[0] );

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

	/**
	 * A column that a sport adds cannot take the class of a part of the table.
	 */
	public function test_column_classes() {
		$this->assertSame(
			array( 'gaffr-standings__points', 'gaffr-standings__goals', 'gaffr-standings__column--results' ),
			array_map( 'gaffr_get_column_class', array( 'points', 'goals', 'results' ) )
		);
	}

	/**
	 * A sport says which of Gaffr's kinds without a sport the editor offers for it.
	 */
	public function test_kinds_that_a_sport_offers() {
		add_filter(
			'gaffr_sports',
			static fn() => array(
				'racing' => array( 'kinds' => array( 'Update', 7, 'full-time' ) ),
				'sail'   => array( 'kinds' => array() ),
				'chess'  => array( 'kinds' => 'update' ),
				'golf'   => array(),
			)
		);
		$this->assertSame(
			array(
				'racing' => array( 'update', 'full-time' ),
				'sail'   => array(),
				'chess'  => null,
				'golf'   => null,
			),
			array_map( static fn( $sport ) => $sport['kinds'], gaffr_get_sports() )
		);
		$this->assertSame( array(), gaffr_prepare_editor_sport( gaffr_get_sports()['sail'] )['kinds'] );
		$kinds = $this->read_editor_kinds();
		$this->assertSame( array( true, false ), array( $kinds['update']['own'], $kinds['rugby-try']['own'] ) );
	}

	/**
	 * The documentation names every kind of Gaffr that a sport can list, and every one
	 * that it cannot.
	 */
	public function test_documented_kinds() {
		$page = file_get_contents( dirname( __DIR__, 2 ) . '/docs/add-another-sport.md' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		preg_match_all( '/^\| `([a-z-]+)` \| ([^|]+) \| [^|]+ \|$/m', $page, $rows );
		$listable = array();
		$soccer   = array();
		foreach ( gaffr_get_built_in_kinds() as $slug => $kind ) {
			if ( empty( $kind['sport'] ) ) {
				$listable[ $slug ] = $kind['label'];
			} else {
				$soccer[] = '`' . $slug . '`';
			}
		}
		$this->assertSame( $listable, array_combine( $rows[1], $rows[2] ) );
		$this->assertStringContainsString( implode( ' and ', $soccer ) . ' belong to soccer', $page );
	}

	/**
	 * Add all that an extension can: a sport, and kinds with every key.
	 */
	private function add_everything() {
		add_filter(
			'gaffr_sports',
			static fn( $sports ) => $sports + array(
				'rugby' => array(
					'columns'    => array(
						'played'      => array(
							'short' => 'P',
							'label' => 'Played',
						),
						'rugby-bonus' => array(
							'short'    => 'BP',
							'label'    => 'Bonus points',
							'sorts'    => true,
							'priority' => '95',
						),
						'points'      => array(
							'short' => 'Pts',
							'label' => 'Points',
						),
					),
					'formations' => array(
						'1-2' => array(
							'label'  => 'Threes',
							'places' => array( array( 50, 10 ), array( 20, 60 ), array( 80.5, 60 ) ),
						),
					),
					'field'      => array(
						'label'  => 'Rugby field',
						'shapes' => '<path d="M0 22h300" onclick="x"/>',
					),
				),
			)
		);
		add_filter(
			'gaffr_kinds',
			static function ( $kinds ) {
				$kinds['rugby-conversion']['short'] = 'con';
				$kinds['rugby-red']                 = array(
					'label' => 'Long red',
					'icon'  => 'red-card',
					'team'  => true,
				);
				foreach ( array( 'rugby-try', 'rugby-conversion', 'rugby-penalty', 'rugby-red' ) as $slug ) {
					$kinds[ $slug ]['sport'] = 'rugby';
				}
				return $kinds;
			},
			11
		);
	}

	/**
	 * Put a block in the post and get what it prints.
	 *
	 * @param string $name       Block name without the namespace.
	 * @param array  $attributes Block attributes.
	 * @return string HTML.
	 */
	private function render( $name, $attributes ) {
		$markup = get_comment_delimited_block_content( 'gaffr/' . $name, $attributes, '' );
		return render_block( parse_blocks( $markup )[0] );
	}

	/**
	 * A column with text has room for its longest one, and before that the text is under
	 * the name.
	 */
	public function test_column_with_text() {
		add_filter(
			'gaffr_sports',
			static fn( $sports ) => $sports + array(
				'racing' => array(
					'columns' => array(
						'racing-team' => array(
							'label'    => 'Team',
							'priority' => 20,
							'text'     => true,
						),
						'points'      => array( 'label' => 'Points' ),
					),
				),
			)
		);
		$table = array(
			'sport' => 'racing',
			'rows'  => array(
				array(
					'team'        => 'Ann',
					'racing-team' => 'Brown &amp; Sons <b>',
					'points'      => '9',
				),
				array(
					'team'   => 'Bob',
					'points' => '8',
				),
			),
		);
		$width = gaffr_get_standings_width( 4, array() );
		$html  = $this->render( 'standings', $table );
		$this->assertStringContainsString( '<th scope="col" class="gaffr-standings__column--racing-team gaffr-standings__room--' . $width . ' is-text">', $html );
		$this->assertStringContainsString( '<td class="gaffr-standings__column--racing-team gaffr-standings__room--' . $width . ' is-text">Brown &amp; Sons</td>', $html );
		$this->assertStringContainsString( '<span>Ann<span class="gaffr-standings__detail gaffr-standings__detail--' . $width . '"><span class="gaffr-visually-hidden">, </span>Brown &amp; Sons</span></span>', $html );
		$this->assertStringContainsString( '<span>Bob</span>', $html );
		$this->assertStringNotContainsString( 'gaffr-standings__detail', $this->render( 'standings', array( 'hiddenColumns' => array( 'racing-team' ) ) + $table ) );
	}

	/**
	 * A lineup and a table for another sport, and without the plugin that adds it.
	 */
	public function test_lineup_and_table_of_a_sport() {
		$players = array(
			array( 'name' => 'Vale' ),
			array( 'name' => '' ),
			array(
				'name' => 'Morvy',
				'card' => 'yellow',
			),
		);
		$lineup  = array(
			'sport'   => 'rugby',
			'source'  => 'manual',
			'players' => $players,
		);
		$table   = array(
			'sport' => 'rugby',
			'rows'  => array(
				array(
					'team'        => 'Reds',
					'played'      => '3',
					'rugby-bonus' => '7',
					'points'      => '12',
				),
			),
		);

		$off = $this->render( 'lineup', $lineup );
		$this->assertStringContainsString( 'has-pitch-plain', $off );
		$this->assertStringContainsString( 'Morvy', $off );
		$this->assertStringNotContainsString( '<svg class="gaffr-lineup__markings', $off );
		$this->assertStringNotContainsString( '>7<', $this->render( 'standings', $table ) );

		$this->add_everything();
		$on = $this->render( 'lineup', $lineup );
		$this->assertStringContainsString( 'has-pitch-rugby', $on );
		$this->assertStringContainsString( 'focusable="false"><path d="M0 22h300" /></svg>', $on );
		$this->assertStringContainsString( '>Threes<', $on );
		$this->assertStringContainsString( '--gaffr-x:80.50%;--gaffr-y:60.00%', $on );
		$GLOBALS['wp_locale']->text_direction = 'rtl';

		$right_to_left = $this->render( 'lineup', $lineup );

		$GLOBALS['wp_locale']->text_direction = 'ltr';
		$this->assertStringContainsString( '--gaffr-x:19.50%;--gaffr-y:60.00%', $right_to_left );
		$this->assertMatchesRegularExpression( '#column--rugby-bonus gaffr-standings__room--13">.*BP.*Bonus points.*column--rugby-bonus gaffr-standings__room--13">7</td><td class="gaffr-standings__points">12<#s', $this->render( 'standings', $table ) );
	}

	/**
	 * What is wrong in a sport is left out, and the page still prints.
	 */
	public function test_wrong_values_in_a_sport() {
		add_filter(
			'gaffr_sports',
			static fn() => array(
				'soccer' => array( 'columns' => array( 'points' => array( 'label' => 'Never' ) ) ),
				'rugby'  => array(
					'columns'    => array(
						'zone'        => array( 'label' => 'Zone' ),
						'form'        => array( 'label' => 'Rating' ),
						'movement'    => array( 'label' => 'Metres gained' ),
						'was'         => array( 'label' => 'Was' ),
						'position'    => array( 'label' => 'Grid position' ),
						'old'         => array( 'O', 'Old shape' ),
						'rugby-bonus' => array(
							'label'    => 'Bonus points',
							'priority' => 'high',
						),
					),
					'formations' => array(
						'1-1' => array(
							'label'  => 'Pair',
							'places' => array( array( '26%', '10%' ), array( 'x' => 1 ) ),
						),
					),
					'field'      => 'none',
				),
			)
		);
		$lineup = $this->render(
			'lineup',
			array(
				'sport'   => 'rugby',
				'players' => array( array( 'name' => 'Vale' ), array( 'name' => 'Morvy' ) ),
			)
		);
		$this->assertSame( array( 'rugby-bonus' ), array_keys( gaffr_get_sports()['rugby']['columns'] ) );
		gaffr_editor_data();
		$data = (string) wp_scripts()->get_inline_script_data( 'gaffr-standings-editor-script', 'before' );
		$this->assertStringContainsString( '["rugby-bonus",', $data );
		foreach ( array( 'form', 'movement', 'was', 'position' ) as $key ) {
			$this->assertStringNotContainsString( '["' . $key . '",', $data );
		}
		$this->assertStringContainsString( '--gaffr-x:50.00%;--gaffr-y:90.00%', $lineup );
		$this->assertStringContainsString( 'has-pitch-plain', $lineup );

		$rows  = array(
			array(
				'team'        => 'Reds',
				'rugby-bonus' => '7',
				'points'      => '12',
			),
		);
		$table = $this->render(
			'standings',
			array(
				'sport' => 'rugby',
				'rows'  => $rows,
			)
		);
		$this->assertStringNotContainsString( 'Zone', $table );
		$this->assertStringNotContainsString( 'Old shape', $table );
		$this->assertStringContainsString( '<td class="gaffr-standings__column--rugby-bonus">7</td></tr>', $table );
		$this->assertStringNotContainsString( 'Never', $this->render( 'standings', array( 'rows' => $rows ) ) );
	}

	/**
	 * A half of a sport can end at another minute than one of soccer. Without a minute, its end
	 * goes after the stoppage time.
	 */
	public function test_ends_of_a_sport() {
		add_filter(
			'gaffr_sports',
			static fn( $sports ) => array( 'hockey' => array( 'ends' => array( 7, '14', 40, 80, 'x', -3 ) ) ) + $sports
		);
		add_filter(
			'gaffr_kinds',
			static fn( $kinds ) => $kinds + array(
				'hockey-hit' => array(
					'label' => 'Hit',
					'sport' => 'hockey',
				),
			)
		);
		$this->assertSame( array( 7, 14, 40, 80 ), gaffr_get_sports()['hockey']['ends'] );
		$play = static function ( ...$minutes ) {
			$entries = array();
			foreach ( $minutes as $index => $minute ) {
				$entries[] = array(
					'id'     => $index,
					'date'   => $index,
					'minute' => 'HT' === $minute ? '' : $minute,
					'kind'   => 'HT' === $minute ? 'half-time' : 'hockey-hit',
				);
			}
			return implode( ' ', array_map( static fn( $entry ) => '' === $entry['minute'] ? 'HT' : $entry['minute'], gaffr_order_by_play( $entries ) ) );
		};
		$this->assertSame( '38 40+2 HT 41', $play( '38', 'HT', '40+2', '41' ) );
		$this->assertSame( '5 7+1 HT 8', $play( '5', 'HT', '7+1', '8' ) );
		$this->assertSame( '20 HT 40+2', $play( '20', 'HT', '40+2' ), 'Too early for the end of a half.' );
	}

	/**
	 * A kind says that its entries are key events, and the editor knows.
	 */
	public function test_kind_that_is_a_key_event() {
		add_filter(
			'gaffr_kinds',
			static fn( $kinds ) => $kinds + array(
				'hockey-send-off' => array(
					'label'     => 'Sent off',
					'team'      => true,
					'key_event' => true,
				),
			)
		);
		gaffr_editor_data();
		$data = (string) wp_scripts()->get_inline_script_data( 'gaffr-standings-editor-script', 'before' );
		foreach ( array(
			'hockey-send-off' => 'true',
			'red-card'        => 'true',
			'yellow-card'     => 'false',
		) as $slug => $is_key ) {
			$this->assertMatchesRegularExpression( '/"slug":"' . $slug . '",(?:(?!"slug").)*"keyEvent":' . $is_key . '/s', $data );
		}
	}

	/**
	 * How points were scored on the scoreboard. A lineup shows none of them.
	 */
	public function test_ways_to_score() {
		$this->add_everything();
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => get_post( $this->post_id )->post_content . '<!-- wp:gaffr/lineup {"sport":"rugby","side":"home","players":[{"name":"Vale"},{"name":"Morvy"}]} /-->',
			)
		);
		foreach ( array(
			array( '12', 'rugby-try', 'Vale' ),
			array( '13', 'rugby-conversion', 'Morvy' ),
			array( '20', 'rugby-conversion', 'Morvy (left foot)' ),
			array( '30', 'rugby-penalty', '' ),
			array( '40', 'rugby-red', 'Vale' ),
		) as list( $minute, $kind, $player ) ) {
			$this->send(
				'POST',
				'/entries',
				array(
					'minute' => $minute,
					'kind'   => $kind,
					'team'   => 'home',
					'player' => $player,
				)
			);
		}
		$score = $this->send( 'GET', '/updates' )['score'];
		$this->assertSame( '12', $score['home'] );
		$this->assertSame( '<li>Vale 12&#8242;</li><li>Morvy 13&#8242; (con), 20&#8242; (left foot)</li><li>Penalty 30&#8242;</li>', $score['homeScorers'] );
		$this->assertStringContainsString( 'Vale Morvy', $this->read( 'lineup' ) );
	}

	/**
	 * Nothing that an extension adds changes a soccer post.
	 */
	public function test_soccer_stays_the_same() {
		remove_filter( 'gaffr_kinds', $this->add_sport );
		$content = '<!-- wp:gaffr/scoreboard {"homeName":"Reds","awayName":"Blues"} /--><!-- wp:gaffr/liveblog {"liveblogId":"rugby-match-1"} /--><!-- wp:gaffr/timeline /-->'
			. '<!-- wp:gaffr/lineup {"side":"home","teamName":"Reds","players":[{"name":"Vale","number":"9"},{"name":"Morvy"}],"bench":[{"name":"Finch"}]} /-->'
			. '<!-- wp:gaffr/lineup {"side":"away","source":"manual","formation":"4-4-2","players":[{"name":"Rook","goals":2,"card":"yellow"}]} /-->'
			. '<!-- wp:gaffr/standings {"rows":[{"team":"Reds","played":"3","for":"4","against":"2","points":"7"}]} /-->'
			. '<!-- wp:gaffr/timeline {"source":"manual"} --><!-- wp:gaffr/timeline-event {"minute":"3","kind":"goal","side":"home","text":"Vale"} /--><!-- /wp:gaffr/timeline -->';
		wp_update_post(
			array(
				'ID'           => $this->post_id,
				'post_content' => $content,
			)
		);
		$this->go_to( get_permalink( $this->post_id ) );
		foreach ( array(
			array( '', 'kick-off', '', '', '' ),
			array( '9', 'goal', 'home', 'Vale', '' ),
			array( '20', 'goal', 'home', '', '' ),
			array( '31', 'yellow-card', 'home', 'Morvy', '' ),
			array( '44', 'goal', 'away', 'Rook (pen)', '' ),
			array( '45', 'half-time', '', '', '' ),
			array( '60', 'substitution', 'home', 'Finch', 'Morvy' ),
			array( '61', 'review', '', '', '' ),
		) as list( $minute, $kind, $team, $player, $off ) ) {
			$this->send(
				'POST',
				'/entries',
				array(
					'minute'    => $minute,
					'kind'      => $kind,
					'team'      => $team,
					'player'    => $player,
					'playerOff' => $off,
					'pinned'    => true,
				)
			);
		}
		$read = function () use ( $content ) {
			setup_postdata( get_post( $this->post_id ) );
			$html = preg_replace( '/gaffr-(standings|key-events)-\d+|&quot;time&quot;:\d+/', '', do_blocks( $content ) );
			return array( $html, wp_json_encode( $this->send( 'GET', '/updates', array( 'timeline' => 1 ) ) ) );
		};

		$without = $read();
		$this->assertStringContainsString( 'Vale 9&#8242;', $without[0] );
		add_filter( 'gaffr_kinds', $this->add_sport );
		$this->add_everything();
		$this->assertSame( $without, $read() );
	}
}
