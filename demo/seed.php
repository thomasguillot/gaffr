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

	// Before any page is written, because the pages have links to each other.
	global $wp_rewrite;
	$wp_rewrite->set_permalink_structure( '/%postname%/' );
	flush_rewrite_rules();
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
		array( '', 'update', 'Good afternoon from Mill Reach, where the river is higher than the visitors’ bench. The champions are three points clear. Lakemont Athletic would like that to stop.', false, 98 ),
		array( '', 'update', 'Team news: Mateus Quelm is back from suspension and goes straight in for Sandreck. <strong>Lakemont are unchanged.</strong>', false, 91 ),
		array( "1'", 'kick-off', 'We are off. Lakemont are playing toward the mill in the first half.', false, 83 ),
		array( "6'", '', 'Galmorrow shoots from so far out that Wexley has time to change his mind about how to catch it.', false, 78 ),
		array( "14'", '', 'A corner for Lakemont, and there it is: nobody on either post. Dembinski heads it clear.', false, 70 ),
		array( "19'", 'yellow-card', 'Osei-Hart, for a pull on Brandvold’s shirt that could be seen from the parking lot.', false, 65, 'home', 'Osei-Hart' ),
		array( "23'", 'goal', '<strong>Lakemont Athletic 0–1 Port Ellery.</strong> Venn passes right! Morvy has been making that run since August, and his low cross goes in off Molina-Tate.', true, 61, 'away', 'Molina-Tate (og)' ),
		array( "29'", '', 'Morvy is still pointing at Venn. Venn is still laughing. Molina-Tate is not.', false, 55 ),
		array( "35'", '', 'Lakemont’s best spell. Prindow hits the side netting, and half the ground celebrates before the other half can explain.', false, 49 ),
		array( "41'", 'goal', '<strong>1–1.</strong> Kerrowby, the captain, at the back post, from a corner. The question about the posts will be asked again.', true, 43, 'home', 'Kerrowby' ),
		array( "45+2'", 'half-time', 'Level. The line for soup is longer than the one for coffee, which tells you about the wind.', false, 38 ),
		array( '', 'update', 'Halftime numbers: Lakemont have had 58% of the ball and one more shot. Port Ellery have had the better ones.', false, 31 ),
		array( "46'", 'kick-off', 'Back under way, no changes.', false, 22 ),
		array( "51'", '', 'Wexley, low to his left. That was going in.', false, 17 ),
		array( "58'", 'goal', '<strong>Lakemont Athletic 1–2 Port Ellery.</strong> Osterman takes the throw quickly, Brandvold rolls the defender, and you have read this report before.', true, 10, 'away', 'Brandvold' ),
		array( "60'", 'substitution', 'A defender for a midfielder, and Lakemont go to three at the back.', false, 8, 'home', 'Solbrisk', 'Fenwold' ),
		array( "62'", 'yellow-card', 'Ahldane stops a break near halfway and does not argue.', false, 6, 'away', 'Ahldane' ),
		array( "64'", 'substitution', 'Morvy gets a hand from Venn and a look that says dinner.', false, 4, 'away', 'Hartmoss', 'Morvy' ),
		array( "65'", 'review', 'Kerrowby catches Venn late. The referee is asked to come and look at the screen. He looks for a long time.', false, 3 ),
		array( "66'", 'red-card', 'Kerrowby, studs up on Venn, and it is a straight red. The equalizer and the early shower, 25 minutes apart. <strong>Lakemont are down to ten.</strong>', true, 2, 'home', 'Kerrowby' ),
		array( "67'", '', 'Rosa Whitfield is rearranging her defense with a water bottle and two cones.', false, 1 ),
	);
}

/**
 * Put the entries of a match into its live blog, in place of those from the last time.
 *
 * @param int     $post_id     Post ID.
 * @param string  $liveblog_id Live blog ID.
 * @param array[] $entries     See gaffr_demo_entries().
 */
function gaffr_demo_publish( $post_id, $liveblog_id, $entries ) {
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
	foreach ( $entries as $row ) {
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
 * Create the league, with the table before matchday 18 and two of its four matches. The
 * live blogs add their own.
 *
 * @return int Post ID.
 */
function gaffr_demo_seed_competition() {
	$teams = array();
	foreach ( array(
		array( 'Port Ellery', 17, 11, 4, 2, 36, 18, 37 ),
		array( 'Lakemont Athletic', 17, 10, 4, 3, 30, 15, 34 ),
		array( 'Fort Adeline', 17, 10, 2, 5, 31, 20, 32 ),
		array( 'Bell River', 17, 7, 5, 5, 24, 18, 26 ),
		array( 'Quarry Town', 17, 6, 5, 6, 22, 20, 23 ),
		array( 'Three Pines', 17, 4, 6, 7, 17, 20, 18 ),
		array( 'Saltmarsh', 17, 3, 4, 10, 13, 27, 13 ),
		array( 'Ashgrove', 17, 1, 2, 14, 8, 43, 5 ),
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
			'label' => 'Champions',
			'from'  => 1,
			'to'    => 1,
		),
		array(
			'label' => 'Coast Cup',
			'from'  => 2,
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
			'post_name'    => 'seaboard-league',
			'post_title'   => 'Seaboard League',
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
		array( 'Fort Adeline', 'Bell River', 4 * HOUR_IN_SECONDS, 'full-time', 1, 0 ),
		array( 'Three Pines', 'Ashgrove', 82 * MINUTE_IN_SECONDS, 'postponed', 0, 0 ),
	) as list( $home, $away, $ago, $status, $home_score, $away_score ) ) {
		$added = gaffr_create_match(
			$id,
			array(
				'home'    => gaffr_demo_team( $home ),
				'away'    => gaffr_demo_team( $away ),
				'kickoff' => time() - $ago,
				'round'   => 18,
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
		'teamName'  => 'Lakemont Athletic',
		'formation' => '4-4-2',
		'players'   => gaffr_demo_players( array( '1 Strudwen', '2 Abvell', '4 Kerrowby', '5 Molina-Tate', '3 Whitsorrow', '7 Fenwold', '8 Galmorrow', '6 Osei-Hart', '11 Prindow', '9 Harvold', '10 Delacorn' ), 'Kerrowby' ),
		'bench'     => gaffr_demo_players( array( '12 Mabwick', '15 Solbrisk', '16 Trelk' ) ),
		'coach'     => 'Rosa Whitfield',
	);
	$away = array(
		'teamName'  => 'Port Ellery',
		'formation' => '4-3-3',
		'players'   => gaffr_demo_players( array( '1 Wexley', '2 Osterman', '5 Quelm', '6 Dembinski', '3 Lorvey', '8 Ahldane', '4 Castorley', '7 Morvy', '10 Venn', '11 Ito-Reyes', '9 Brandvold' ), 'Osterman' ),
		'bench'     => gaffr_demo_players( array( '13 Adlisk', '14 Obi-Lund', '15 Sandreck', '19 Hartmoss' ) ),
		'coach'     => 'Hal Dunmore',
	);

	$content = gaffr_demo_block(
		'scoreboard',
		array(
			'homeName'  => 'Lakemont Athletic',
			'awayName'  => 'Port Ellery',
			'homeCrest' => gaffr_demo_image( 'lakemont-athletic' ),
			'awayCrest' => gaffr_demo_image( 'port-ellery' ),
			'venue'     => 'Mill Reach, Lakemont',
		)
	)
	. gaffr_demo_text( 'First against second, three points apart. Follow it here.' )
	. gaffr_demo_league( $competition_id )
	. gaffr_demo_block(
		'liveblog',
		array(
			'liveblogId'  => $liveblog_id,
			'competition' => $competition_id,
			'homeTeam'    => gaffr_demo_team( 'Lakemont Athletic' ),
			'awayTeam'    => gaffr_demo_team( 'Port Ellery' ),
			'kickoff'     => time() - 82 * MINUTE_IN_SECONDS,
		)
	)
	. gaffr_demo_heading( 'The match so far' )
	. gaffr_demo_block( 'timeline', array() )
	. gaffr_demo_heading( 'By the numbers' )
	. gaffr_demo_block(
		'match-stats',
		array(
			'homeName' => 'Lakemont Athletic',
			'awayName' => 'Port Ellery',
		),
		array(
			array(
				'label' => 'Possession',
				'home'  => '55%',
				'away'  => '45%',
			),
			array(
				'label' => 'Shots',
				'home'  => '9',
				'away'  => '11',
			),
			array(
				'label' => 'On target',
				'home'  => '4',
				'away'  => '6',
			),
			array(
				'label' => 'Corners',
				'home'  => '6',
				'away'  => '3',
			),
			array(
				'label' => 'Fouls',
				'home'  => '8',
				'away'  => '10',
			),
		),
		'match-stat'
	)
	. gaffr_demo_heading( 'Lineups' )
	. gaffr_demo_columns( gaffr_demo_block( 'lineup', $home ), gaffr_demo_block( 'lineup', $away ) );

	$post_id = gaffr_demo_upsert(
		array(
			'post_type'    => 'post',
			'post_name'    => 'lakemont-athletic-port-ellery-live',
			'post_title'   => 'Live: Lakemont Athletic v Port Ellery',
			'post_excerpt' => 'First against second at Mill Reach. Follow it minute by minute.',
			'post_content' => $content,
			'post_date'    => wp_date( 'Y-m-d H:i:s', time() - 100 * MINUTE_IN_SECONDS ),
		)
	);

	gaffr_demo_publish( $post_id, $liveblog_id, gaffr_demo_entries() );
	return $post_id;
}

/**
 * Create a second match of the round from the pattern with tabs.
 *
 * @param int $competition_id ID of the league.
 * @return int Post ID.
 */
function gaffr_demo_seed_tabs_match( $competition_id ) {
	$liveblog_id = 'gaffr-demo-tabs-match';
	$teams       = array(
		array(
			'teamName'  => 'Saltmarsh',
			'formation' => '4-3-3',
			'players'   => gaffr_demo_players( array( '1 Tilmarsk', '2 Marrowick', '5 Vaskorn', '4 Haddrisk', '3 Pelvane', '8 Norvish', '6 Brisk', '10 Quornley', '7 Bramsett', '9 Sorvick', '11 Wick' ), 'Haddrisk' ),
			'bench'     => gaffr_demo_players( array( '12 Applevane', '14 Dornvay', '17 Kettlow' ) ),
			'coach'     => 'Ines Farrow',
		),
		array(
			'teamName'  => 'Quarry Town',
			'formation' => '4-4-2',
			'players'   => gaffr_demo_players( array( '1 Garnold', '2 Lindqvale', '5 Thorne-Abbot', '4 Masdown', '3 Ilves', '7 Dask', '8 Corvandle', '6 Stannick', '11 Hovask', '9 Fennarrow', '10 Yarrowby' ), 'Stannick' ),
			'bench'     => gaffr_demo_players( array( '13 Osterby', '15 Rusvane', '16 Penhale' ) ),
			'coach'     => 'Tobias Wrenfield',
		),
	);
	$numbers     = array( array( '47%', '53%' ), array( '8', '10' ), array( '3', '5' ), array( '4', '4' ), array( '11', '7' ) );

	$fill    = static function ( $blocks ) use ( &$fill, &$teams, &$numbers, $competition_id, $liveblog_id ) {
		foreach ( $blocks as $index => $block ) {
			$more = array();
			if ( 'gaffr/scoreboard' === $block['blockName'] ) {
				$more = array(
					'homeName'  => 'Saltmarsh',
					'awayName'  => 'Quarry Town',
					'homeCrest' => gaffr_demo_image( 'saltmarsh' ),
					'awayCrest' => gaffr_demo_image( 'quarry-town' ),
					'venue'     => 'Reed Lane, Saltmarsh',
				);
			} elseif ( 'gaffr/liveblog' === $block['blockName'] ) {
				$more = array(
					'liveblogId'  => $liveblog_id,
					'competition' => $competition_id,
					'homeTeam'    => gaffr_demo_team( 'Saltmarsh' ),
					'awayTeam'    => gaffr_demo_team( 'Quarry Town' ),
					'kickoff'     => time() - 82 * MINUTE_IN_SECONDS,
				);
			} elseif ( 'gaffr/match-stat' === $block['blockName'] ) {
				$more = array_combine( array( 'home', 'away' ), array_shift( $numbers ) );
			} elseif ( 'gaffr/lineup' === $block['blockName'] ) {
				$more = array_shift( $teams );
			}
			$blocks[ $index ]['attrs']      += $more;
			$blocks[ $index ]['innerBlocks'] = $fill( $block['innerBlocks'] );
		}
		return $blocks;
	};
	$pattern = WP_Block_Patterns_Registry::get_instance()->get_registered( 'gaffr/live-match-tabs' );
	$post_id = gaffr_demo_upsert(
		array(
			'post_type'    => 'post',
			'post_name'    => 'saltmarsh-quarry-town-live',
			'post_title'   => 'Live: Saltmarsh v Quarry Town',
			'post_excerpt' => 'Two teams that need the points, in the rain. The live blog, stats, lineups, table and scores are in tabs.',
			'post_content' => serialize_blocks( $fill( parse_blocks( $pattern['content'] ) ) ),
			'post_date'    => wp_date( 'Y-m-d H:i:s', time() - 105 * MINUTE_IN_SECONDS ),
		)
	);
	gaffr_demo_publish(
		$post_id,
		$liveblog_id,
		array(
			array( '', 'update', 'It is raining sideways at Reed Lane, and the field is where the river would like to be.', false, 90 ),
			array( "1'", 'kick-off', 'We are off. Quarry Town have the wind.', false, 81 ),
			array( "11'", '', 'Hovask hits a corner that the wind takes behind the goal. Nobody blames him.', false, 71 ),
			array( "24'", 'goal', '<strong>Saltmarsh 0–1 Quarry Town.</strong> Tilmarsk comes out, thinks again, and Fennarrow rolls it past him.', true, 58, 'away', 'Fennarrow' ),
			array( "36'", 'yellow-card', 'Brisk is late on Corvandle, and slides a long way after it.', false, 46, 'home', 'Brisk' ),
			array( "45'", 'half-time', 'Dry socks for everyone.', false, 36 ),
			array( "46'", 'kick-off', 'Saltmarsh have the wind now.', false, 21 ),
			array( "51'", 'goal', '<strong>1–1.</strong> Bramsett crosses, the wind does the rest, and Sorvick is there.', true, 16, 'home', 'Sorvick' ),
			array( "60'", 'substitution', 'Fresh legs in the middle.', false, 7, 'home', 'Dornvay', 'Brisk' ),
			array( "66'", '', 'Garnold holds on to one at the second attempt. The ball is like soap.', false, 1 ),
		)
	);
	return $post_id;
}

/**
 * Create a finished match report.
 */
function gaffr_demo_seed_report() {
	$event = static function ( $minute, $kind, $text = '', $side = '' ) {
		return array(
			'minute' => $minute,
			'kind'   => $kind,
			'side'   => $side,
			'text'   => $text,
		);
	};
	$stat  = static function ( $label, $home, $away ) {
		return array(
			'label' => $label,
			'home'  => $home,
			'away'  => $away,
		);
	};
	$teams = array(
		'homeName' => 'Port Ellery',
		'awayName' => 'Fort Adeline',
	);

	gaffr_demo_upsert(
		array(
			'post_type'    => 'post',
			'post_name'    => 'port-ellery-fort-adeline-report',
			'post_title'   => 'Brandvold wins it late for Port Ellery',
			'post_excerpt' => 'Two leads, two equalizers and a goal in the 88th minute.',
			'post_date'    => wp_date( 'Y-m-d H:i:s', time() - 6 * DAY_IN_SECONDS ),
			'post_content' => gaffr_demo_block(
				'scoreboard',
				$teams + array(
					'homeCrest'   => gaffr_demo_image( 'port-ellery' ),
					'awayCrest'   => gaffr_demo_image( 'fort-adeline' ),
					'homeScore'   => '3',
					'awayScore'   => '2',
					'status'      => 'FT',
					'competition' => 'Seaboard League, matchday 17',
					'venue'       => 'Lantern Yard',
					'homeScorers' => array( array( 'text' => "Brandvold 12', 88'" ), array( 'text' => "Venn 54'" ) ),
					'awayScorers' => array( array( 'text' => "Ruiz-Hale 31'" ), array( 'text' => "Okvander 76' (pen)" ) ),
				)
			)
			. gaffr_demo_text(
				'Port Ellery led twice and were caught twice. The second time it took a penalty, and nobody at Lantern Yard will tell you it was one.',
				'Then Brandvold found a yard of space in the 88th minute, which is a yard more than anybody should give him.'
			)
			. gaffr_demo_heading( 'How it unfolded' )
			. gaffr_demo_block(
				'timeline',
				$teams,
				array(
					$event( "12'", 'goal', 'Brandvold, 1–0', 'home' ),
					$event( "31'", 'goal', 'Ruiz-Hale, 1–1', 'away' ),
					$event( "45+1'", 'half-time' ),
					$event( "54'", 'goal', 'Venn, 2–1', 'home' ),
					$event( "63'", 'substitution', 'Crowfen for Lindwhist', 'away' ),
					$event( "76'", 'goal', 'Okvander, penalty, 2–2', 'away' ),
					$event( "88'", 'goal', 'Brandvold, 3–2', 'home' ),
					$event( "90+5'", 'full-time' ),
				),
				'timeline-event'
			)
			. gaffr_demo_heading( 'By the numbers' )
			. gaffr_demo_block(
				'match-stats',
				$teams,
				array(
					$stat( 'Possession', '58%', '42%' ),
					$stat( 'Shots', '17', '9' ),
					$stat( 'On target', '8', '5' ),
					$stat( 'Corners', '7', '4' ),
					$stat( 'Fouls', '9', '14' ),
				),
				'match-stat'
			)
			. gaffr_demo_text( 'Port Ellery go to Lakemont Athletic next, first against second. Fort Adeline host Bell River.' ),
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
 * @param int $tabs_id        ID of the match with tabs.
 * @param int $competition_id ID of the league.
 * @return int[] Page IDs keyed by slug.
 */
function gaffr_demo_seed_pages( $live_id, $tabs_id, $competition_id ) {
	$pages = array(
		'home'   => array(
			'Home',
			"<!-- wp:heading {\"level\":1} -->\n<h1 class=\"wp-block-heading\">Match day</h1>\n<!-- /wp:heading -->\n\n"
			. gaffr_demo_heading( 'Tonight' )
			. gaffr_demo_block(
				'scoreboard',
				array(
					'homeName'    => 'Lakemont Athletic',
					'awayName'    => 'Port Ellery',
					'homeCrest'   => gaffr_demo_image( 'lakemont-athletic' ),
					'awayCrest'   => gaffr_demo_image( 'port-ellery' ),
					'homeScore'   => '1',
					'awayScore'   => '2',
					'state'       => 'live',
					'status'      => "67'",
					'competition' => 'Seaboard League',
				)
			)
			. gaffr_demo_text( '<a href="' . esc_url( get_permalink( $live_id ) ) . '">Follow the match live</a>, or <a href="' . esc_url( get_permalink( $tabs_id ) ) . '">Saltmarsh v Quarry Town</a>, a match page with tabs.' )
			. gaffr_demo_heading( 'All scores, and the table' )
			. gaffr_demo_league( $competition_id ),
		),
		'table'  => array(
			'Table',
			gaffr_demo_table( $competition_id )
			. gaffr_demo_heading( 'Form' )
			. gaffr_demo_form( 'Port Ellery', array( array( 'draw', 'Three Pines', '1–1' ), array( 'win', 'Ashgrove', '4–0' ), array( 'draw', 'Saltmarsh', '0–0' ), array( 'win', 'Bell River', '1–0' ), array( 'win', 'Fort Adeline', '3–2' ) ) )
			. gaffr_demo_form( 'Lakemont Athletic', array( array( 'win', 'Ashgrove', '3–0' ), array( 'loss', 'Quarry Town', '0–1' ), array( 'win', 'Bell River', '1–0' ), array( 'win', 'Fort Adeline', '2–1' ), array( 'win', 'Saltmarsh', '2–0' ) ) ),
		),
		'player' => array(
			'Player to watch',
			gaffr_demo_block(
				'player-card',
				array(
					'photo'    => gaffr_demo_image( 'player', 'Drawing of a player in a blue number 2 shirt' ),
					'name'     => 'Cal Osterman',
					'number'   => '2',
					'position' => 'Right back',
					'team'     => 'Port Ellery',
				),
				array(
					array(
						'label' => 'Games',
						'value' => '17',
					),
					array(
						'label' => 'Goals',
						'value' => '1',
					),
					array(
						'label' => 'Assists',
						'value' => '6',
					),
				),
				'player-stat'
			)
			. gaffr_demo_text( 'Six assists from right back, and he has not missed a match. Cal Osterman takes his throws before the other team has turned around, and has the captain’s armband to stop anybody from telling him not to.' )
			. gaffr_demo_form( 'Last five', array( array( 'draw', 'Three Pines', '1–1' ), array( 'win', 'Ashgrove', '4–0' ), array( 'draw', 'Saltmarsh', '0–0' ), array( 'win', 'Bell River', '1–0' ), array( 'win', 'Fort Adeline', '3–2' ) ) ),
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
	update_option( 'blogdescription', 'Match day in the Seaboard League' );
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
		'hello-world'                   => 'post',
		'sample-page'                   => 'page',
		// From before the demo had the Seaboard League.
		'tarrow-bay-lantern-falls-live' => 'post',
		'port-sable-dunmarrow-report'   => 'post',
	) as $slug => $type ) {
		$sample = get_page_by_path( $slug, OBJECT, $type );
		if ( $sample ) {
			wp_trash_post( $sample->ID );
		}
	}
}

gaffr_demo_prepare_site();
if ( ! function_exists( 'gaffr_save_entry' ) ) {
	WP_CLI::error( 'Gaffr was just activated. Run this command again.' );
}
gaffr_demo_copy_images();
$gaffr_demo_league = gaffr_demo_seed_competition();
$gaffr_demo_live   = gaffr_demo_seed_live_match( $gaffr_demo_league );
$gaffr_demo_tabs   = gaffr_demo_seed_tabs_match( $gaffr_demo_league );
gaffr_demo_seed_report();
gaffr_demo_configure( gaffr_demo_seed_pages( $gaffr_demo_live, $gaffr_demo_tabs, $gaffr_demo_league ) );
WP_CLI::success( 'Seeded. The live match is at ' . get_permalink( $gaffr_demo_live ) );
