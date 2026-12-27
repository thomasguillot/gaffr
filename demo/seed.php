<?php
/**
 * Seeds the Gaffr demo site: a match day in a made-up soccer league.
 *
 * Run with "wp eval-file demo/seed.php" on a throwaway site: it activates the
 * plugin and the Ipsum theme and deactivates every other plugin. Running it
 * again updates the same content instead of adding more.
 *
 * @package gaffr
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit;
}

/**
 * Activate the plugin and the theme, and deactivate everything else.
 */
function gaffr_demo_prepare_site() {
	require_once ABSPATH . 'wp-admin/includes/plugin.php';

	$plugin = 'gaffr/gaffr.php';
	$others = array_diff( (array) get_option( 'active_plugins', array() ), array( $plugin ) );
	if ( $others ) {
		deactivate_plugins( $others );
	}
	$activated = activate_plugin( $plugin );
	if ( is_wp_error( $activated ) ) {
		WP_CLI::error( $activated );
	}

	if ( ! wp_get_theme( 'ipsum' )->exists() ) {
		WP_CLI::error( 'The Ipsum theme is missing. Run "wp theme install ipsum" first.' );
	}
	if ( 'ipsum' !== get_stylesheet() ) {
		switch_theme( 'ipsum' );
	}
}

/**
 * Copy the drawings into the uploads folder, since WordPress does not accept
 * SVG uploads.
 */
function gaffr_demo_copy_images() {
	$target = wp_upload_dir()['basedir'] . '/gaffr-demo';
	wp_mkdir_p( $target );
	foreach ( array_merge( glob( __DIR__ . '/crests/*.svg' ), array( __DIR__ . '/player.svg' ) ) as $image ) {
		if ( ! copy( $image, $target . '/' . basename( $image ) ) ) {
			WP_CLI::error( 'Could not copy ' . basename( $image ) );
		}
	}
}

/**
 * Get an image attribute for a drawing.
 *
 * @param string $name File name without the extension.
 * @param string $alt  Alt text.
 * @return array
 */
function gaffr_demo_image( $name, $alt = '' ) {
	return array(
		'url' => wp_upload_dir()['baseurl'] . '/gaffr-demo/' . $name . '.svg',
		'alt' => $alt,
	);
}

/**
 * Get the markup of a Gaffr block.
 *
 * @param string  $name       Block name without the namespace.
 * @param array   $attributes Block attributes.
 * @param array[] $children   Attributes of each child block.
 * @param string  $child      Name of the child blocks without the namespace.
 * @return string
 */
function gaffr_demo_block( $name, $attributes, $children = array(), $child = '' ) {
	$inner = array();
	foreach ( $children as $child_attributes ) {
		$inner[] = get_comment_delimited_block_content( 'gaffr/' . $child, array_filter( $child_attributes, 'strlen' ), '' );
	}
	$content = $inner ? "\n" . implode( "\n\n", $inner ) . "\n" : '';
	return get_comment_delimited_block_content( 'gaffr/' . $name, $attributes, $content ) . "\n\n";
}

/**
 * Get the markup of paragraphs.
 *
 * @param string ...$texts Paragraphs.
 * @return string
 */
function gaffr_demo_text( ...$texts ) {
	return implode(
		'',
		array_map(
			static function ( $text ) {
				return "<!-- wp:paragraph -->\n<p>" . $text . "</p>\n<!-- /wp:paragraph -->\n\n";
			},
			$texts
		)
	);
}

/**
 * Get the markup of a heading.
 *
 * @param string $text Heading.
 * @return string
 */
function gaffr_demo_heading( $text ) {
	return "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">" . $text . "</h2>\n<!-- /wp:heading -->\n\n";
}

/**
 * Put blocks side by side.
 *
 * @param string ...$columns Block markup, one per column.
 * @return string
 */
function gaffr_demo_columns( ...$columns ) {
	$markup = "<!-- wp:columns {\"align\":\"wide\"} -->\n<div class=\"wp-block-columns alignwide\">";
	foreach ( $columns as $column ) {
		$markup .= "<!-- wp:column -->\n<div class=\"wp-block-column\">" . trim( $column ) . "</div>\n<!-- /wp:column -->";
	}
	return $markup . "</div>\n<!-- /wp:columns -->\n\n";
}

/**
 * Create a post, or update the one with the same slug and type.
 *
 * @param array $data Post data for wp_insert_post(), with post_name and post_type.
 * @return int Post ID.
 */
function gaffr_demo_upsert( $data ) {
	$existing = get_posts(
		array(
			'name'        => $data['post_name'],
			'post_type'   => $data['post_type'],
			'post_status' => array( 'publish', 'draft' ),
			'numberposts' => 1,
		)
	);
	if ( $existing ) {
		$data['ID'] = $existing[0]->ID;
	}

	$admins                 = get_users(
		array(
			'role'   => 'administrator',
			'number' => 1,
			'fields' => 'ID',
		)
	);
	$data['post_author']    = $admins ? (int) $admins[0] : 0;
	$data['post_status']    = 'publish';
	$data['comment_status'] = 'closed';
	$data['ping_status']    = 'closed';

	$id = wp_insert_post( wp_slash( $data ), true );
	if ( is_wp_error( $id ) ) {
		WP_CLI::error( $id );
	}
	if ( 'post' === $data['post_type'] ) {
		wp_set_object_terms( $id, 'Match day', 'category' );
	}
	return $id;
}

/**
 * Turn "number name" lines into players.
 *
 * @param string[] $lines   Lines. A note can follow a "|".
 * @param string   $captain Name of the captain, if any.
 * @return array[]
 */
function gaffr_demo_players( $lines, $captain = '' ) {
	return array_map(
		static function ( $line ) use ( $captain ) {
			list( $player, $note ) = array_pad( explode( '|', $line ), 2, '' );
			list( $number, $name ) = explode( ' ', $player, 2 );
			return array(
				'number' => $number,
				'name'   => $name,
				'note'   => $note,
			) + ( $name === $captain ? array( 'captain' => true ) : array() );
		},
		$lines
	);
}

/**
 * Get the entries of the live match.
 *
 * @return array[] Minute, kind, text, whether it is pinned, minutes before now, team, player and the player who goes off.
 */
function gaffr_demo_entries() {
	return array(
		array( '', 'update', 'Good evening from Saltlight Field. A dry night, a light wind off the water and a full house for first against second.', false, 98 ),
		array( '', 'update', 'Team news: <strong>Tarrow Bay are unchanged</strong>. Lantern Falls bring in Quenby on the left.', false, 92 ),
		array( '', 'update', 'The teams are out. Lantern Falls won the toss and will play toward the harbor end.', false, 84 ),
		array( "1'", 'kick-off', 'We are under way.', false, 82 ),
		array( "4'", '', 'Early pressure from the home side. Two corners already, both headed clear by Thornquay.', false, 78 ),
		array( "9'", '', 'Sorrelund tries his luck from 25 yards. Always rising.', false, 73 ),
		array( "13'", 'goal', '<strong>Tarrow Bay 1–0 Lantern Falls.</strong> Pellwick peels off at the back post and heads in the third corner of the night.', true, 69, 'home', 'Pellwick' ),
		array( "17'", '', 'Lantern Falls have not had a touch in the box yet. Their coach is asking for calm.', false, 65 ),
		array( "22'", 'yellow-card', 'Underhay, late on Duskwell near the halfway line.', false, 60, 'home', 'Underhay' ),
		array( "26'", '', 'Better from the visitors. Hollowmere finds space between the lines and wins a free kick.', false, 56 ),
		array( "31'", '', 'Off the bar! Quenby curls it over the wall and the whole stand holds its breath.', false, 51 ),
		array( "38'", 'goal', '<strong>1–1.</strong> It was coming. Hollowmere slides a pass through and Vintner finishes low to the left.', true, 44, 'away', 'Vintner' ),
		array( "44'", '', 'Fairlark gets a boot to the ball just before Vintner can. That is as good as a goal.', false, 38 ),
		array( "45+2'", 'half-time', 'Level at the break, and nobody could argue with that.', false, 35 ),
		array( '', 'update', 'Halftime numbers: 54% of the ball for Tarrow Bay, seven shots to five.', false, 28 ),
		array( "46'", 'kick-off', 'Back under way. No changes.', false, 21 ),
		array( "49'", '', 'Marrowby drives forward from the back and draws a foul. The home crowd wakes up.', false, 18 ),
		array( "52'", 'substitution', 'Tarrow Bay change first, and she goes straight up front.', false, 15, 'home', 'Kestrelby', 'Sorrelund' ),
		array( "55'", '', 'Kestrelby is straight into it, crossing low for Pellwick. Inches away.', false, 12 ),
		array( "58'", 'goal', '<strong>Tarrow Bay 2–1 Lantern Falls.</strong> Kestrelby, six minutes after coming on. She picks up a loose ball, takes one touch and buries it.', true, 9, 'home', 'Kestrelby' ),
		array( "60'", '', 'Lantern Falls push both fullbacks up. This is wide open now.', false, 7 ),
		array( "62'", 'yellow-card', 'Thornquay stops a break and knows it.', false, 5, 'away', 'Thornquay' ),
		array( "64'", 'substitution', 'The first of a double change for the visitors.', false, 4, 'away', 'Wrenfield', 'Duskwell' ),
		array( "64'", 'substitution', '', false, 3, 'away', 'Osterby', 'Quenby' ),
		array( "65'", '', 'Brisgrove saves with his legs. Wrenfield had a clear sight of goal.', false, 2 ),
		array( "67'", '', 'Tarrow Bay slow it down and take the ball to the corner. Early for that, but the crowd approves.', false, 1 ),
	);
}

/**
 * Get the ID of a team in the league.
 *
 * @param string $team Name of the team.
 * @return string
 */
function gaffr_demo_team( $team ) {
	return sanitize_title( $team );
}

/**
 * Create the league, with the table before matchday 19 and three of its four matches. The
 * live blog adds its own.
 *
 * @return int Post ID.
 */
function gaffr_demo_seed_competition() {
	$teams = array();
	foreach ( array(
		array( 'Tarrow Bay', 18, 12, 3, 3, 34, 15, 39 ),
		array( 'Lantern Falls', 18, 11, 4, 3, 31, 16, 37 ),
		array( 'Port Sable', 18, 9, 5, 4, 26, 19, 32 ),
		array( 'Vellum Heights', 18, 8, 5, 5, 26, 20, 29 ),
		array( 'Dunmarrow', 18, 7, 5, 6, 25, 23, 26 ),
		array( 'Quillport', 18, 5, 6, 7, 19, 25, 21 ),
		array( 'Copperwick', 18, 3, 5, 10, 15, 33, 14 ),
		array( 'Ashmere Vale', 18, 1, 5, 12, 11, 36, 8 ),
	) as $row ) {
		$name    = array_shift( $row );
		$teams[] = array(
			'id'    => gaffr_demo_team( $name ),
			'name'  => $name,
			'crest' => gaffr_demo_image( sanitize_title( $name ) ),
			'start' => array_combine( array( 'played', 'won', 'drawn', 'lost', 'for', 'against', 'points' ), $row ),
		);
	}
	$zones = array(
		array(
			'label' => 'Promotion',
			'from'  => 1,
			'to'    => 2,
		),
		array(
			'label' => 'Promotion playoff',
			'from'  => 3,
			'to'    => 3,
		),
		array(
			'label' => 'Relegation',
			'from'  => 7,
			'to'    => 8,
		),
	);
	$id    = gaffr_demo_upsert(
		array(
			'post_type'    => 'gaffr_competition',
			'post_name'    => 'meridian-coast-league',
			'post_title'   => 'Meridian Coast League',
			'post_content' => trim( gaffr_demo_block( 'competition', compact( 'teams', 'zones' ) ) ),
		)
	);

	$old = get_posts(
		array(
			'post_type'   => 'gaffr_match',
			'post_parent' => $id,
			'post_status' => array( 'publish', 'trash' ),
			'fields'      => 'ids',
			'numberposts' => -1,
		)
	);
	foreach ( $old as $match_id ) {
		wp_delete_post( $match_id, true );
	}
	foreach ( array(
		array( 'Port Sable', 'Dunmarrow', 28 * HOUR_IN_SECONDS, 'full-time', 3, 2 ),
		array( 'Vellum Heights', 'Quillport', 82 * MINUTE_IN_SECONDS, 'live', 1, 1 ),
		array( 'Copperwick', 'Ashmere Vale', 82 * MINUTE_IN_SECONDS, 'postponed', 0, 0 ),
	) as list( $home, $away, $ago, $status, $home_score, $away_score ) ) {
		$added = gaffr_create_match(
			$id,
			array(
				'home'    => gaffr_demo_team( $home ),
				'away'    => gaffr_demo_team( $away ),
				'kickoff' => time() - $ago,
				'round'   => 19,
			)
		);
		if ( is_wp_error( $added ) ) {
			WP_CLI::error( $added );
		}
		gaffr_update_match(
			$id,
			$added['id'],
			'postponed' === $status ? array(
				'status' => $status,
				'note'   => 'Flooded field. New date to come.',
			) : array(
				'status' => $status,
				'home'   => array( 'score' => $home_score ),
				'away'   => array( 'score' => $away_score ),
			)
		);
	}
	return $id;
}

/**
 * Get the live scores and the table of the league, next to each other.
 *
 * @param int $competition_id ID of the league.
 * @return string
 */
function gaffr_demo_league( $competition_id ) {
	return gaffr_demo_columns(
		gaffr_demo_block( 'live-scores', array( 'competition' => $competition_id ) ),
		gaffr_demo_table( $competition_id )
	);
}

/**
 * Get the table of the league.
 *
 * @param int $competition_id ID of the league.
 * @return string
 */
function gaffr_demo_table( $competition_id ) {
	return gaffr_demo_block(
		'standings',
		array(
			'source'       => 'competition',
			'competition'  => $competition_id,
			'showMovement' => true,
		)
	);
}

/**
 * Create the live match, with its live blog.
 *
 * @param int $competition_id ID of the league.
 * @return int Post ID.
 */
function gaffr_demo_seed_live_match( $competition_id ) {
	$liveblog_id = 'gaffr-demo-live-match';

	$home = array(
		'teamName'  => 'Tarrow Bay',
		'formation' => '4-3-3',
		'players'   => gaffr_demo_players( array( '1 Brisgrove', '2 Marrowby', '5 Fairlark', '4 Underhay', '3 Ambleside', '8 Sorrelund', '6 Castellow', '10 Ferndale', '7 Pellwick', '9 Rushmere', '11 Lindqvale' ), 'Fairlark' ),
		'bench'     => gaffr_demo_players( array( '13 Holloway-Reed', '14 Kestrelby', '16 Stannick', '18 Appledown' ) ),
		'coach'     => 'Marta Greyling',
	);
	$away = array(
		'teamName'  => 'Lantern Falls',
		'formation' => '4-4-2',
		'players'   => gaffr_demo_players( array( '1 Tidewell', '2 Corrander', '4 Thornquay', '5 Maplesden', '3 Ironbrook', '7 Duskwell', '8 Hollowmere', '6 Pennywhistle', '11 Quenby', '9 Vintner', '10 Sable-Hart' ), 'Thornquay' ),
		'bench'     => gaffr_demo_players( array( '12 Oakensley', '15 Wrenfield', '17 Osterby' ) ),
		'coach'     => 'Ellis Vandermoor',
	);

	$content = gaffr_demo_block(
		'scoreboard',
		array(
			'homeName'  => 'Tarrow Bay',
			'awayName'  => 'Lantern Falls',
			'homeCrest' => gaffr_demo_image( 'tarrow-bay' ),
			'awayCrest' => gaffr_demo_image( 'lantern-falls' ),
			'venue'     => 'Saltlight Field',
		)
	)
	. gaffr_demo_text( 'First against second, two points apart, with the season past its halfway mark. Follow it here.' )
	. gaffr_demo_league( $competition_id )
	. gaffr_demo_block(
		'liveblog',
		array(
			'liveblogId'  => $liveblog_id,
			'competition' => $competition_id,
			'homeTeam'    => gaffr_demo_team( 'Tarrow Bay' ),
			'awayTeam'    => gaffr_demo_team( 'Lantern Falls' ),
			'kickoff'     => time() - 82 * MINUTE_IN_SECONDS,
		)
	)
	. gaffr_demo_heading( 'The match so far' )
	. gaffr_demo_block( 'timeline', array() )
	. gaffr_demo_heading( 'By the numbers' )
	. gaffr_demo_block(
		'match-stats',
		array(
			'homeName' => 'Tarrow Bay',
			'awayName' => 'Lantern Falls',
		),
		array(
			array(
				'label' => 'Possession',
				'home'  => '54%',
				'away'  => '46%',
			),
			array(
				'label' => 'Shots',
				'home'  => '11',
				'away'  => '8',
			),
			array(
				'label' => 'On target',
				'home'  => '5',
				'away'  => '4',
			),
			array(
				'label' => 'Corners',
				'home'  => '6',
				'away'  => '2',
			),
			array(
				'label' => 'Fouls',
				'home'  => '7',
				'away'  => '9',
			),
		),
		'match-stat'
	)
	. gaffr_demo_heading( 'Lineups' )
	. gaffr_demo_columns( gaffr_demo_block( 'lineup', $home ), gaffr_demo_block( 'lineup', $away ) );

	$post_id = gaffr_demo_upsert(
		array(
			'post_type'    => 'post',
			'post_name'    => 'tarrow-bay-lantern-falls-live',
			'post_title'   => 'Live: Tarrow Bay v Lantern Falls',
			'post_excerpt' => 'First against second at Saltlight Field. Follow it minute by minute.',
			'post_content' => $content,
			'post_date'    => wp_date( 'Y-m-d H:i:s', time() - 100 * MINUTE_IN_SECONDS ),
		)
	);

	$old = get_posts(
		array(
			'post_type'   => 'gaffr_entry',
			'post_parent' => $post_id,
			'post_status' => array( 'publish', 'trash' ),
			'fields'      => 'ids',
			'numberposts' => -1,
		)
	);
	foreach ( $old as $entry_id ) {
		wp_delete_post( $entry_id, true );
	}

	$now = time();
	foreach ( gaffr_demo_entries() as $row ) {
		list( $minute, $kind, $text, $pinned, $ago, $team, $player, $off ) = array_pad( $row, 8, '' );

		$entry = gaffr_save_entry(
			$post_id,
			$liveblog_id,
			array(
				'minute'    => $minute,
				'kind'      => $kind,
				'content'   => $text,
				'pinned'    => $pinned,
				'team'      => $team,
				'player'    => $player,
				'playerOff' => $off,
				'date'      => $now - $ago * MINUTE_IN_SECONDS,
			)
		);
		if ( is_wp_error( $entry ) ) {
			WP_CLI::error( $entry );
		}
	}

	update_post_meta(
		$post_id,
		'_gaffr_liveblog_' . $liveblog_id,
		array(
			'status'   => 'live',
			'started'  => $now - 98 * MINUTE_IN_SECONDS,
			'modified' => $now,
		)
	);
	delete_post_meta( $post_id, '_gaffr_liveblog_score_' . $liveblog_id );
	gaffr_sync_match( $post_id, $liveblog_id );

	return $post_id;
}

/**
 * Create a finished match report.
 */
function gaffr_demo_seed_report() {
	$goal = static function ( $minute, $text, $side, $kind = 'goal' ) {
		return array(
			'minute' => $minute,
			'kind'   => $kind,
			'side'   => $side,
			'text'   => $text,
		);
	};

	gaffr_demo_upsert(
		array(
			'post_type'    => 'post',
			'post_name'    => 'port-sable-dunmarrow-report',
			'post_title'   => 'Port Sable hold on after a wild finish',
			'post_excerpt' => 'Three goals in nine minutes, one red card and a very relieved coach.',
			'post_date'    => wp_date( 'Y-m-d H:i:s', time() - 26 * HOUR_IN_SECONDS ),
			'post_content' => gaffr_demo_block(
				'scoreboard',
				array(
					'homeName'    => 'Port Sable',
					'awayName'    => 'Dunmarrow',
					'homeCrest'   => gaffr_demo_image( 'port-sable' ),
					'awayCrest'   => gaffr_demo_image( 'dunmarrow' ),
					'homeScore'   => '3',
					'awayScore'   => '2',
					'status'      => 'FT',
					'competition' => 'Meridian Coast League, matchday 19',
					'venue'       => 'Ropewalk Ground',
					'homeScorers' => array( array( 'text' => "Calloway-Finch 24', 81'" ), array( 'text' => "Yarrowby 74'" ) ),
					'awayScorers' => array( array( 'text' => "Grenshaw 77'" ), array( 'text' => "Ottoline 83'" ) ),
				)
			)
			. gaffr_demo_text(
				'For an hour this was a match about not making mistakes. Port Sable led through an early strike, Dunmarrow kept the ball without hurting anyone, and the loudest cheer was for a dog on the field.',
				'Then came nine minutes that will be argued about all week.'
			)
			. gaffr_demo_heading( 'How it unfolded' )
			. gaffr_demo_block(
				'timeline',
				array(
					'homeName' => 'Port Sable',
					'awayName' => 'Dunmarrow',
				),
				array(
					$goal( "24'", 'Calloway-Finch, 1–0', 'home' ),
					$goal( '45+1\'', '', '', 'half-time' ),
					$goal( "61'", 'Grenshaw for Pell', 'away', 'substitution' ),
					$goal( "74'", 'Yarrowby, 2–0', 'home' ),
					$goal( "77'", 'Grenshaw, 2–1', 'away' ),
					$goal( "81'", 'Calloway-Finch, 3–1', 'home' ),
					$goal( "83'", 'Ottoline, 3–2', 'away' ),
					$goal( "88'", 'Harrowgate-Lyle', 'home', 'red-card' ),
					$goal( '90+5\'', '', '', 'full-time' ),
				),
				'timeline-event'
			)
			. gaffr_demo_heading( 'By the numbers' )
			. gaffr_demo_block(
				'match-stats',
				array(
					'homeName' => 'Port Sable',
					'awayName' => 'Dunmarrow',
				),
				array(
					array(
						'label' => 'Possession',
						'home'  => '41%',
						'away'  => '59%',
					),
					array(
						'label' => 'Shots',
						'home'  => '9',
						'away'  => '15',
					),
					array(
						'label' => 'On target',
						'home'  => '6',
						'away'  => '5',
					),
					array(
						'label' => 'Passes',
						'home'  => '312',
						'away'  => '468',
					),
					array(
						'label' => 'Saves',
						'home'  => '3',
						'away'  => '3',
					),
				),
				'match-stat'
			)
			. gaffr_demo_text( 'The win keeps Port Sable in the promotion places. Dunmarrow stay fifth, and will wonder how.' ),
		)
	);
}

/**
 * Get a form guide block.
 *
 * @param string  $team    Team name.
 * @param array[] $results Result, opponent and score.
 * @return string
 */
function gaffr_demo_form( $team, $results ) {
	return gaffr_demo_block(
		'form-guide',
		array( 'teamName' => $team ),
		array_map(
			static function ( $result ) {
				return array_combine( array( 'result', 'opponent', 'score' ), $result );
			},
			$results
		),
		'form-result'
	);
}

/**
 * Create the pages.
 *
 * @param int $live_id        ID of the live match.
 * @param int $competition_id ID of the league.
 * @return int[] Page IDs keyed by slug.
 */
function gaffr_demo_seed_pages( $live_id, $competition_id ) {
	$pages = array(
		'home'   => array(
			'Home',
			"<!-- wp:heading {\"level\":1} -->\n<h1 class=\"wp-block-heading\">Match day</h1>\n<!-- /wp:heading -->\n\n"
			. gaffr_demo_heading( 'Tonight' )
			. gaffr_demo_block(
				'scoreboard',
				array(
					'homeName'    => 'Tarrow Bay',
					'awayName'    => 'Lantern Falls',
					'homeCrest'   => gaffr_demo_image( 'tarrow-bay' ),
					'awayCrest'   => gaffr_demo_image( 'lantern-falls' ),
					'homeScore'   => '2',
					'awayScore'   => '1',
					'state'       => 'live',
					'status'      => "67'",
					'competition' => 'Meridian Coast League',
				)
			)
			. gaffr_demo_text( '<a href="' . esc_url( get_permalink( $live_id ) ) . '">Follow the match live</a>' )
			. gaffr_demo_heading( 'All scores, and the table' )
			. gaffr_demo_league( $competition_id ),
		),
		'table'  => array(
			'Table',
			gaffr_demo_table( $competition_id )
			. gaffr_demo_heading( 'Form' )
			. gaffr_demo_form( 'Tarrow Bay', array( array( 'win', 'Quillport', '2–0' ), array( 'draw', 'Port Sable', '1–1' ), array( 'win', 'Copperwick', '3–1' ), array( 'win', 'Ashmere Vale', '4–0' ), array( 'loss', 'Dunmarrow', '0–1' ) ) )
			. gaffr_demo_form( 'Lantern Falls', array( array( 'win', 'Dunmarrow', '2–1' ), array( 'win', 'Vellum Heights', '1–0' ), array( 'loss', 'Port Sable', '1–2' ), array( 'draw', 'Quillport', '0–0' ), array( 'win', 'Copperwick', '3–0' ) ) ),
		),
		'player' => array(
			'Player to watch',
			gaffr_demo_block(
				'player-card',
				array(
					'photo'    => gaffr_demo_image( 'player', 'Drawing of a player in a blue number 14 shirt' ),
					'name'     => 'Romy Kestrelby',
					'number'   => '14',
					'position' => 'Forward',
					'team'     => 'Tarrow Bay',
				),
				array(
					array(
						'label' => 'Games',
						'value' => '17',
					),
					array(
						'label' => 'Goals',
						'value' => '9',
					),
					array(
						'label' => 'Assists',
						'value' => '4',
					),
				),
				'player-stat'
			)
			. gaffr_demo_text( 'Nine goals, seven of them after coming off the bench. Nobody in the league changes a match faster than Romy Kestrelby, and nobody seems less bothered about starting one.' )
			. gaffr_demo_form( 'Last five', array( array( 'win', 'Quillport', '2–0' ), array( 'draw', 'Port Sable', '1–1' ), array( 'win', 'Copperwick', '3–1' ), array( 'win', 'Ashmere Vale', '4–0' ), array( 'loss', 'Dunmarrow', '0–1' ) ) ),
		),
		'news'   => array( 'Matches', '' ),
	);

	$ids = array();
	foreach ( $pages as $slug => list( $title, $content ) ) {
		$ids[ $slug ] = gaffr_demo_upsert(
			array(
				'post_type'    => 'page',
				'post_name'    => $slug,
				'post_title'   => $title,
				'post_content' => $content,
			)
		);
	}
	update_post_meta( $ids['home'], '_wp_page_template', 'page-no-title' );
	return $ids;
}

/**
 * Set the site title, the front page and the menu, and clear the samples.
 *
 * @param int[] $pages Page IDs keyed by slug.
 */
function gaffr_demo_configure( $pages ) {
	update_option( 'blogname', 'Gaffr' );
	update_option( 'blogdescription', 'Match day on the Meridian Coast' );
	update_option( 'show_on_front', 'page' );
	update_option( 'page_on_front', $pages['home'] );
	update_option( 'page_for_posts', $pages['news'] );

	$links = '';
	foreach ( array( 'news', 'table', 'player' ) as $slug ) {
		$links .= get_comment_delimited_block_content(
			'core/navigation-link',
			array(
				'label' => get_the_title( $pages[ $slug ] ),
				'type'  => 'page',
				'id'    => $pages[ $slug ],
				'url'   => get_permalink( $pages[ $slug ] ),
				'kind'  => 'post-type',
			),
			''
		);
	}
	$menu  = gaffr_demo_upsert(
		array(
			'post_type'    => 'wp_navigation',
			'post_name'    => 'gaffr-demo-menu',
			'post_title'   => 'Gaffr demo menu',
			'post_content' => $links,
		)
	);
	$menus = get_posts(
		array(
			'post_type'   => 'wp_navigation',
			'numberposts' => -1,
			'exclude'     => array( $menu ),
		)
	);
	foreach ( $menus as $other ) {
		wp_update_post(
			array(
				'ID'          => $other->ID,
				'post_status' => 'draft',
			)
		);
	}

	foreach ( array(
		'hello-world' => 'post',
		'sample-page' => 'page',
	) as $slug => $type ) {
		$sample = get_page_by_path( $slug, OBJECT, $type );
		if ( $sample ) {
			wp_trash_post( $sample->ID );
		}
	}

	global $wp_rewrite;
	$wp_rewrite->set_permalink_structure( '/%postname%/' );
	flush_rewrite_rules();
}

gaffr_demo_prepare_site();
if ( ! function_exists( 'gaffr_save_entry' ) ) {
	WP_CLI::error( 'Gaffr was just activated. Run this command again.' );
}
gaffr_demo_copy_images();
$gaffr_demo_league = gaffr_demo_seed_competition();
$gaffr_demo_live   = gaffr_demo_seed_live_match( $gaffr_demo_league );
gaffr_demo_seed_report();
gaffr_demo_configure( gaffr_demo_seed_pages( $gaffr_demo_live, $gaffr_demo_league ) );
WP_CLI::success( 'Seeded. The live match is at ' . get_permalink( $gaffr_demo_live ) );
