<?php
/**
 * What pages show of a competition: the scores of a round and the table.
 *
 * Pages print it, and open ones get the same from one answer that is stored for all readers.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get what pages show of a competition, stored or new.
 *
 * Check that the competition is public first.
 *
 * @param int $competition_id ID of the competition.
 * @return array|null See gaffr_get_updates(), with the data of
 *                    gaffr_build_competition_updates(). Null without a competition.
 */
function gaffr_get_competition_updates( $competition_id ) {
	if ( ! gaffr_get_competition( $competition_id ) ) {
		return null;
	}
	$revision = gaffr_get_revision( $competition_id );
	return gaffr_get_answer(
		$revision,
		array( 'competition', $competition_id, array_keys( gaffr_get_sports() ), get_option( 'date_format' ) ),
		static function () use ( $competition_id, $revision ) {
			$user_id = get_current_user_id();
			// Everyone gets this one, so it is made for somebody who is not signed in.
			wp_set_current_user( 0 );
			try {
				return gaffr_read_past_cache( $competition_id, 'gaffr_build_competition_updates', array( $competition_id, $revision ) );
			} finally {
				wp_set_current_user( $user_id );
			}
		}
	);
}

/**
 * Make what pages show of a competition.
 *
 * @param int        $competition_id ID of the competition.
 * @param int        $revision       See gaffr_get_revision().
 * @param array|null $attributes     Attributes that are not saved yet, for the editor.
 * @return array {
 *     @type int        $revision Revision.
 *     @type int        $from     When open pages have to start asking, as a Unix timestamp.
 *     @type int        $until    When they can stop, or 0 for not at all.
 *     @type string     $title    Name of the competition.
 *     @type string     $round    Name of the round, or an empty string.
 *     @type string     $scores   List items of its matches.
 *     @type array[]    $games    "sentence", "label", "status" and both scores of each match,
 *                                keyed by ID.
 *     @type array|null $table    "stand" and "notes" as HTML, "isLive", and "rows". Null for a
 *                                sport that is turned off, and without teams.
 * }
 */
function gaffr_build_competition_updates( $competition_id, $revision, $attributes = null ) {
	$competition = gaffr_get_competition( $competition_id );
	if ( null !== $attributes ) {
		$competition = gaffr_clean_competition( $attributes ) + $competition;
	}
	$matches = gaffr_get_matches( $competition_id );
	$rules   = gaffr_get_table_rules( $competition['sport'] );
	$clock   = $rules ?? gaffr_get_table_rules( 'soccer' );
	$now     = time();
	$groups  = gaffr_group_matches( $matches );
	$current = gaffr_get_current_group( $groups, $clock, $now );
	$group   = null === $current ? null : $groups[ $current ];
	$scores  = '';
	$games   = array();
	foreach ( $group['matches'] ?? array() as $matchup ) {
		$scores                 .= gaffr_render_live_score( $competition, $matchup, $clock, $now );
		$games[ $matchup['id'] ] = gaffr_describe_match( $competition, $matchup, $clock, $now );
	}
	list( $from, $until ) = gaffr_get_asking_time( $matches, $clock, $now );
	return array(
		'revision' => $revision,
		'from'     => $from,
		'until'    => $until,
		'title'    => $competition['title'],
		'round'    => $group ? gaffr_get_round_name( $competition, $group['round'] ) : '',
		'scores'   => $scores,
		'games'    => (object) $games,
		'table'    => $rules && $competition['teams'] ? gaffr_build_table( $competition, $matches, $rules, $now ) : null,
	);
}

/**
 * Get the texts of a match for people who hear that it has changed.
 *
 * @param array $competition See gaffr_get_competition().
 * @param array $matchup     Match. See gaffr_prepare_match().
 * @param array $rules       See gaffr_get_table_rules().
 * @param int   $now         Unix timestamp.
 * @return array
 */
function gaffr_describe_match( $competition, $matchup, $rules, $now ) {
	$teams = gaffr_get_teams( $competition );
	$score = gaffr_has_match_score( $matchup );
	$home  = $teams[ $matchup['home'] ]['name'] ?? '?';
	$away  = $teams[ $matchup['away'] ]['name'] ?? '?';
	return array(
		'sentence' => $score
			/* translators: 1: home team, 2: home score, 3: away team, 4: away score. */
			? sprintf( __( '%1$s %2$s, %3$s %4$s', 'gaffr' ), $home, $matchup['numbers']['home']['score'], $away, $matchup['numbers']['away']['score'] )
			: gaffr_get_match_title( $competition, $matchup ),
		'label'    => gaffr_get_match_status_text( $matchup, $rules, $now )['full'],
		'status'   => $matchup['status'],
		'home'     => $score ? $matchup['numbers']['home']['score'] : null,
		'away'     => $score ? $matchup['numbers']['away']['score'] : null,
	);
}

/**
 * Check whether a match has a score to show.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @return bool
 */
function gaffr_has_match_score( $matchup ) {
	return gaffr_is_match_counted( $matchup ) || ( 'abandoned' === $matchup['status'] && $matchup['started'] );
}

/**
 * Get what stands in the place of the minute of a match.
 *
 * @param array $matchup Match. See gaffr_prepare_match().
 * @param array $rules   See gaffr_get_table_rules().
 * @param int   $now     Unix timestamp.
 * @return array "text", "full" for people who hear it, and "class".
 */
function gaffr_get_match_status_text( $matchup, $rules, $now ) {
	$labels = gaffr_get_match_statuses();
	$full   = $labels[ $matchup['status'] ];
	$is_on  = gaffr_is_match_on( $matchup, $rules, $now );
	if ( ! $is_on && in_array( $matchup['status'], array( 'live', 'half-time' ), true ) ) {
		return array(
			/* translators: In place of the minute, for a score that nobody has confirmed. Short. */
			'text'  => _x( 'Latest', 'score', 'gaffr' ),
			'full'  => __( 'Latest score', 'gaffr' ),
			'class' => 'ended',
		);
	}
	switch ( $matchup['status'] ) {
		case 'scheduled':
			$time = wp_date( get_option( 'time_format' ), $matchup['kickoff'] );
			return array(
				'text'  => $time,
				/* translators: %s: time. */
				'full'  => sprintf( __( 'Kickoff at %s', 'gaffr' ), $time ),
				'class' => 'scheduled',
			);
		case 'live':
			$minute = $matchup['minute'][1] > $now ? $matchup['minute'][0] : '';
			return array(
				'text'  => '' === $minute ? $full : $minute,
				'full'  => $full,
				'class' => 'live',
			);
		case 'half-time':
			return array(
				/* translators: Halftime, as short as can be. */
				'text'  => _x( 'HT', 'halftime', 'gaffr' ),
				'full'  => $full,
				'class' => 'live is-half-time',
			);
		case 'full-time':
			return array(
				/* translators: Full time, as short as can be. */
				'text'  => _x( 'FT', 'full time', 'gaffr' ),
				'full'  => $full,
				'class' => 'ended',
			);
	}
	return array(
		'text'  => $full,
		'full'  => $full,
		'class' => $matchup['status'],
	);
}

/**
 * Render a match in the live scores.
 *
 * All blocks get the same markup. What one of them leaves out is hidden by a class of the
 * block, so that one answer is enough for all pages.
 *
 * @param array $competition See gaffr_get_competition().
 * @param array $matchup     Match. See gaffr_prepare_match().
 * @param array $rules       See gaffr_get_table_rules().
 * @param int   $now         Unix timestamp.
 * @return string List item.
 */
function gaffr_render_live_score( $competition, $matchup, $rules, $now ) {
	$teams   = gaffr_get_teams( $competition );
	$status  = gaffr_get_match_status_text( $matchup, $rules, $now );
	$score   = gaffr_has_match_score( $matchup );
	$is_live = 'live' === $status['class'];
	$sides   = array();
	foreach ( array( 'home', 'away' ) as $side ) {
		$sides[ $side ] = sprintf(
			'<span class="gaffr-live-scores__name gaffr-live-scores__name--%1$s">%2$s</span><span class="gaffr-live-scores__digits gaffr-live-scores__digits--%1$s">%3$s</span>',
			$side,
			esc_html( $teams[ $matchup[ $side ] ]['name'] ?? '?' ),
			$score ? esc_html( $matchup['numbers'][ $side ]['score'] ) : ''
		);
	}

	$text = $status['text'] === $status['full']
		? esc_html( $status['text'] )
		: '<span aria-hidden="true">' . gaffr_minute( $status['text'] ) . '</span><span class="gaffr-visually-hidden">' . esc_html( $is_live ? $status['full'] . ', ' . $status['text'] : $status['full'] ) . '</span>';
	$more = '<span class="gaffr-live-scores__more gaffr-live-scores__here">' . esc_html__( 'This match', 'gaffr' ) . '</span>';
	$feed = gaffr_get_feeding_liveblog( $matchup );
	if ( $feed ) {
		$more .= sprintf(
			'<span class="gaffr-live-scores__more gaffr-live-scores__blog"><a class="gaffr-live-scores__link" href="%1$s">%2$s<span class="gaffr-visually-hidden">: %3$s</span></a></span>',
			esc_url( get_permalink( $feed[0] ) ),
			esc_html__( 'Live blog', 'gaffr' ),
			esc_html( gaffr_get_match_title( $competition, $matchup ) )
		);
	}
	if ( '' !== $matchup['note'] && in_array( $matchup['status'], array( 'postponed', 'abandoned' ), true ) ) {
		$more .= '<span class="gaffr-live-scores__more">' . esc_html( $matchup['note'] ) . '</span>';
	}
	if ( 'scheduled' === $matchup['status'] && wp_date( 'Ymd', $matchup['kickoff'] ) !== wp_date( 'Ymd', $now ) ) {
		$more .= sprintf(
			'<span class="gaffr-live-scores__more"><time datetime="%1$s">%2$s</time></span>',
			esc_attr( gmdate( 'c', $matchup['kickoff'] ) ),
			/* translators: Date of a match, short, in the format of the PHP function date(). */
			esc_html( wp_date( _x( 'D, M j', 'date of a match', 'gaffr' ), $matchup['kickoff'] ) )
		);
	}
	return sprintf(
		'<li class="gaffr-live-scores__game is-%1$s" data-gaffr-key="%2$d"><span class="gaffr-live-scores__status">%3$s%4$s</span><span class="gaffr-live-scores__teams">%5$s<span class="gaffr-live-scores__between" aria-hidden="true">%6$s</span>%7$s</span>%8$s</li>',
		esc_attr( $status['class'] ),
		$matchup['id'],
		$is_live ? '<span class="gaffr-live-scores__dot" aria-hidden="true"></span>' : '',
		'<span>' . $text . '</span>',
		$sides['home'],
		$score ? '–' : esc_html__( 'v', 'gaffr' ),
		$sides['away'],
		$more
	);
}

/**
 * Write a number of a table.
 *
 * @param string $key     Column.
 * @param int[]  $numbers Numbers of the team.
 * @return string Text, empty for a column that nobody counts.
 */
function gaffr_get_table_cell( $key, $numbers ) {
	if ( 'goals' === $key ) {
		return $numbers['for'] . ':' . $numbers['against'];
	}
	if ( ! isset( $numbers[ $key ] ) ) {
		return '';
	}
	$number = $numbers[ $key ];
	return $number < 0 ? '−' . -$number : ( 'difference' === $key && $number ? '+' : '' ) . $number;
}

/**
 * Make the table of a competition for pages.
 *
 * @param array   $competition See gaffr_get_competition().
 * @param array[] $matches     Matches. See gaffr_prepare_match().
 * @param array   $rules       See gaffr_get_table_rules().
 * @param int     $now         Unix timestamp.
 * @return array See gaffr_build_competition_updates().
 */
function gaffr_build_table( $competition, $matches, $rules, $now ) {
	$live    = gaffr_get_live_table( $competition, $matches, $rules, $now );
	$teams   = gaffr_get_teams( $competition );
	$sports  = gaffr_get_sports();
	$columns = array_keys( gaffr_get_standings_columns( $sports[ $competition['sport'] ] ?? null ) );
	$rows    = array();
	$notes   = '';
	foreach ( $live['rows'] as $id => $row ) {
		$place = count( $rows ) + 1;
		$zone  = null;
		foreach ( $competition['zones'] as $index => $candidate ) {
			if ( ! $zone && $place >= $candidate['from'] && $place <= $candidate['to'] ) {
				$zone = array( $index + 1, $candidate['label'] );
			}
		}
		$cells = array();
		foreach ( $columns as $key ) {
			$cells[ $key ] = gaffr_get_table_cell( $key, $row['numbers'] );
		}
		$rows[] = array(
			'id'       => (string) $id,
			'name'     => $teams[ $id ]['name'],
			'cells'    => $cells,
			'moved'    => $row['moved'],
			'movement' => gaffr_get_movement_label( $row['moved'] ),
			'playing'  => $row['playing'],
			'level'    => $row['level'],
			'zone'     => $zone,
		);
		if ( $teams[ $id ]['deducted'] ) {
			$notes .= sprintf(
				'<li>%s</li>',
				esc_html(
					trim(
						sprintf(
							/* translators: 1: team, 2: number of points. */
							_n( '%1$s: %2$s point taken away.', '%1$s: %2$s points taken away.', $teams[ $id ]['deducted'], 'gaffr' ),
							$teams[ $id ]['name'],
							number_format_i18n( $teams[ $id ]['deducted'] )
						) . ' ' . $teams[ $id ]['note']
					)
				)
			);
		}
	}
	return array(
		'stand'  => gaffr_render_stand( $competition, $live ),
		'isLive' => 'live' === $live['state'],
		'rows'   => $rows,
		'notes'  => $notes,
	);
}

/**
 * Render the line that says from when a table is.
 *
 * @param array $competition See gaffr_get_competition().
 * @param array $live        See gaffr_get_live_table().
 * @return string HTML.
 */
function gaffr_render_stand( $competition, $live ) {
	if ( null === $live['round'] ) {
		return '';
	}
	$round = esc_html( gaffr_get_round_name( $competition, $live['round'] ) );
	if ( 'live' === $live['state'] ) {
		/* translators: 1: opening tag, 2: closing tag, 3: name of a round, such as "Matchday 18". */
		return sprintf( esc_html__( '%1$sAs it stands%2$s, %3$s', 'gaffr' ), '<strong>', '</strong>', $round );
	}
	if ( 'before' === $live['state'] ) {
		/* translators: %s: name of a round, such as "Matchday 18". */
		return sprintf( esc_html__( 'Before %s', 'gaffr' ), $round );
	}
	if ( ! $live['open'] ) {
		/* translators: %s: name of a round, such as "Matchday 18". */
		return sprintf( esc_html__( 'After %s', 'gaffr' ), $round );
	}
	/* translators: 1: name of a round, such as "Matchday 18", 2: number of matches. */
	return sprintf( esc_html( _n( 'After %1$s, %2$s match to play', 'After %1$s, %2$s matches to play', $live['open'], 'gaffr' ) ), $round, number_format_i18n( $live['open'] ) );
}

/**
 * Get the competition that a block shows: the one that was chosen, or else that of the first
 * live blog in the post that has one.
 *
 * Mirrored by useLiveblogCompetition() in src/shared/follow.js.
 *
 * @param array  $attributes Block attributes.
 * @param string $content    Content of the post.
 * @return int ID, or 0.
 */
function gaffr_get_block_competition( $attributes, $content ) {
	$chosen = (int) ( $attributes['competition'] ?? 0 );
	if ( $chosen || ! str_contains( $content, '"competition"' ) ) {
		return $chosen;
	}
	foreach ( gaffr_find_match_blocks( $content ) as list( $name, $found ) ) {
		if ( 'liveblog' === $name && ! empty( $found['competition'] ) ) {
			return (int) $found['competition'];
		}
	}
	return 0;
}

/**
 * Get the competitions that blocks in a post show.
 *
 * @param string $content Content of the post.
 * @return int[] IDs of those that are public.
 */
function gaffr_get_shown_competitions( $content ) {
	$ids = array();
	foreach ( gaffr_find_match_blocks( $content ) as list( $name, $attributes ) ) {
		if ( 'live-scores' === $name || ( 'standings' === $name && 'competition' === gaffr_field( $attributes, 'source' ) ) ) {
			$ids[] = gaffr_get_block_competition( $attributes, $content );
		}
	}
	return array_values( array_filter( array_unique( $ids ), 'gaffr_is_competition_public' ) );
}

/**
 * Add the competitions that a post shows to the answer for its live blog, so that its pages
 * have nothing more to ask.
 *
 * They are stored on their own: a goal in another match makes no live blog old.
 *
 * @param array  $answer  See gaffr_get_updates().
 * @param string $content Content of the post.
 * @return array
 */
function gaffr_add_competitions( $answer, $content ) {
	$tags = array( $answer['etag'] );
	$all  = array();
	foreach ( gaffr_get_shown_competitions( $content ) as $id ) {
		$updates    = gaffr_get_competition_updates( $id );
		$all[ $id ] = $updates['data'];
		$tags[]     = $updates['etag'];

		$answer['is_stale'] = $answer['is_stale'] || $updates['is_stale'];
	}
	if ( $all ) {
		$answer['data']['competitions'] = (object) $all;
		$answer['etag']                 = md5( implode( $tags ) );
	}
	return $answer;
}

/**
 * Get the attributes of a block that shows a competition, for the script that keeps it up to
 * date.
 *
 * @param int   $competition_id ID of the competition.
 * @param array $data           See gaffr_build_competition_updates().
 * @param int[] $here           Matches that the post is about.
 * @return string[]
 */
function gaffr_follow_competition( $competition_id, $data, $here = array() ) {
	if ( is_feed() || ! gaffr_is_competition_public( $competition_id ) ) {
		return array();
	}
	wp_enqueue_script_module( 'gaffr-live-scores-view-script-module' );

	/**
	 * Filters how often open pages ask for the scores of a competition, while matches are on.
	 *
	 * @param int $seconds        Seconds between requests.
	 * @param int $competition_id ID of the competition.
	 */
	$interval = max( 15, (int) apply_filters( 'gaffr_competition_interval', 60, $competition_id ) );
	return array(
		'data-gaffr-competition' => wp_json_encode(
			array(
				'id'       => $competition_id,
				'revision' => $data['revision'],
				'from'     => $data['from'],
				'until'    => $data['until'],
				'interval' => $interval,
				'time'     => time(),
				'here'     => $here,
			)
		),
	);
}

/**
 * Get what is heard after the name of a tab when scores in it are new, for the front-end script.
 *
 * @return string[] For 1, 2 and so on. The last one is for any larger number.
 */
function gaffr_get_new_scores_labels() {
	$labels = array();
	for ( $count = 1; $count <= 20; $count++ ) {
		/* translators: Heard after the name of a tab. %s: number of new scores. */
		$labels[] = sprintf( _nx( ', %s new', ', %s new', $count, 'scores', 'gaffr' ), number_format_i18n( $count ) );
	}
	/* translators: Heard after the name of a tab. %s: number of new scores. */
	$labels[] = sprintf( _x( ', more than %s new', 'scores', 'gaffr' ), number_format_i18n( 20 ) );
	return $labels;
}

/**
 * Tell the script that keeps scores up to date where to ask, and what to say.
 *
 * This is not in the markup of a block, because authors can write such markup themselves.
 *
 * @param array $data Data for the script.
 * @return array
 */
function gaffr_competition_script_data( $data ) {
	$data['root']      = rest_url( 'gaffr/v1/competitions/' );
	$data['movements'] = array_map( 'gaffr_icon', gaffr_get_movement_icons() );
	$data['strings']   = array(
		'corrected' => __( 'Score corrected.', 'gaffr' ),
		'many'      => __( 'The scores of several matches have changed.', 'gaffr' ),
		/* translators: %s: team. */
		'leader'    => __( 'Now first in the table: %s.', 'gaffr' ),
		'tabNew'    => gaffr_get_new_scores_labels(),
	);
	return $data;
}
add_filter( 'script_module_data_gaffr-live-scores-view-script-module', 'gaffr_competition_script_data' );

/**
 * Get the teams that a live blog is about, from its competition.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @return array|null "competition", and "home" and "away" as teams. Null when the live blog
 *                    says nothing, or not everyone may see the competition.
 */
function gaffr_get_linked_teams( $content, $liveblog_id ) {
	$link = '' === $liveblog_id || ! str_contains( $content, '"homeTeam"' ) ? null : gaffr_get_liveblog_link( $content, $liveblog_id );
	if ( ! $link || ! gaffr_is_competition_public( $link['competition'] ) ) {
		return null;
	}
	$competition = gaffr_get_competition( $link['competition'] );
	$teams       = gaffr_get_teams( $competition );
	return isset( $teams[ $link['home'] ], $teams[ $link['away'] ] ) ? array(
		'competition' => $competition,
		'home'        => $teams[ $link['home'] ],
		'away'        => $teams[ $link['away'] ],
	) : null;
}

/**
 * Get the matches of a competition that the live blogs in a post are about.
 *
 * @param int $competition_id ID of the competition.
 * @param int $post_id        Post ID.
 * @return array[] See gaffr_prepare_match().
 */
function gaffr_get_matches_here( $competition_id, $post_id ) {
	$here = array();
	if ( ! $post_id ) {
		return $here;
	}
	foreach ( gaffr_get_liveblog_ids( gaffr_get_rendered_content( $post_id ) ) as $liveblog_id ) {
		foreach ( gaffr_get_matches( $competition_id ) as $matchup ) {
			if ( $matchup['liveblog'] === $post_id . '/' . $liveblog_id ) {
				$here[] = $matchup;
			}
		}
	}
	return $here;
}
