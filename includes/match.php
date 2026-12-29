<?php
/**
 * Works out a match from the entries of its live blog: the order of play, the
 * minute, the score and the scorers.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Values of a scoreboard that a live blog provides.
 */
define( 'GAFFR_SCORE_FIELDS', array( 'homeScore', 'awayScore', 'status', 'homeScorers', 'awayScorers' ) );

/**
 * Seconds that a scoreboard shows the minute of the newest entry. Readers take it for a
 * clock, and it does not run.
 */
define( 'GAFFR_MINUTE_LIFETIME', 4 * MINUTE_IN_SECONDS );

/**
 * A minute and its stoppage time.
 */
define( 'GAFFR_MINUTE_PATTERN', '/^(\d{1,3})\s*[\'’′]?(?:\s*[+＋]\s*(\d{1,2})\s*[\'’′]?)?(?:\s*(?:min\.?|分))?$/iu' );

/**
 * Read a match minute.
 *
 * @param string $minute Text such as "67", "67'", "45+2" or "45'+2'".
 * @return int[]|null The minute and the stoppage time, or null for any other text.
 */
function gaffr_parse_minute( $minute ) {
	if ( ! preg_match( GAFFR_MINUTE_PATTERN, gaffr_ascii_digits( trim( $minute ) ), $match ) ) {
		return null;
	}
	return array( (int) $match[1], isset( $match[2] ) ? (int) $match[2] : 0 );
}

/**
 * Get the points that an entry adds to the score of its team.
 *
 * They are saved with the entry, so that a result stays when the plugin that added the
 * kind is turned off or changes its points.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return int
 */
function gaffr_get_entry_points( $entry ) {
	if ( isset( $entry['points'] ) ) {
		return $entry['points'];
	}
	$kind = gaffr_find_kind( $entry['kind'] );
	return $kind ? $kind['points'] : 0;
}

/**
 * Get what an entry's minute says about where the match is.
 *
 * @param string $minute Minute or time label.
 * @return string A minute in one notation, in the digits it was typed in, other text
 *                as typed, or an empty string for a time of day, which says nothing
 *                about the match.
 */
function gaffr_match_minute( $minute ) {
	$minute = trim( $minute );
	$parsed = gaffr_parse_minute( $minute );
	if ( ! $parsed ) {
		return preg_match( '/^\d{1,2}(?:[:：.h]\d{2})?\s*(?:h|uhr|[ap]\.?m\.?)?$/iu', gaffr_ascii_digits( $minute ) ) ? '' : $minute;
	}
	if ( gaffr_ascii_digits( $minute ) !== $minute ) {
		preg_match( GAFFR_MINUTE_PATTERN, $minute, $match );
		return $match[1] . ( $parsed[1] ? '+' . $match[2] : '' ) . "'";
	}
	return $parsed[0] . ( $parsed[1] ? '+' . $parsed[1] : '' ) . "'";
}

/**
 * Get the minute of an entry to show, or the time it was published.
 *
 * @param array  $entry Entry. See gaffr_prepare_entry().
 * @param string $time  "label" for the minute, "clock" for the time.
 * @return string Unescaped text.
 */
function gaffr_get_time_label( $entry, $time = 'label' ) {
	if ( 'clock' === $time || '' === $entry['minute'] ) {
		return wp_date( get_option( 'time_format' ), $entry['date'] );
	}
	// In some sports a number alone is something else than a minute.
	if ( isset( $entry['numberText'] ) && preg_match( '/^\p{Nd}+$/u', $entry['minute'] ) ) {
		return str_replace( '%s', $entry['minute'], $entry['numberText'] );
	}
	return gaffr_parse_minute( $entry['minute'] ) ? gaffr_match_minute( $entry['minute'] ) : $entry['minute'];
}

/**
 * Get the minutes at which the periods of a match end.
 *
 * The entries say which sport it is. Those that every sport has are taken for soccer.
 *
 * @param array[] $entries Entries. See gaffr_prepare_entry().
 * @param array[] $kinds   See gaffr_get_known_kinds().
 * @return int[] The minute from which the last one before the whistle can be, keyed by the end.
 */
function gaffr_get_period_ends( $entries, $kinds ) {
	foreach ( $entries as $entry ) {
		$sport = $kinds[ $entry['kind'] ]['sport'] ?? '';
		if ( ! in_array( $sport, array( '', 'soccer' ), true ) ) {
			$ends = gaffr_get_sports()[ $sport ]['ends'] ?? array();
			if ( $ends ) {
				return array_combine( $ends, array_map( static fn( $end ) => $end - max( 2, intdiv( $end, 10 ) ), $ends ) );
			}
			break;
		}
	}
	return array(
		45  => 41,
		90  => 81,
		105 => 101,
		120 => 111,
	);
}

/**
 * Put entries in the order of play, which is not always the order they were
 * published in.
 *
 * An entry without a minute belongs right after the latest minute published
 * before it. The end of a period comes after all of its stoppage time.
 *
 * @param array[] $entries Entries. See gaffr_prepare_entry().
 * @return array[]
 */
function gaffr_order_by_play( $entries ) {
	usort(
		$entries,
		static function ( $a, $b ) {
			return array( $a['date'], $a['id'] ) <=> array( $b['date'], $b['id'] );
		}
	);

	$kinds     = gaffr_get_known_kinds();
	$ends      = gaffr_get_period_ends( $entries, $kinds );
	$positions = array();
	$latest    = array( 0, 0, 0, 0 );
	foreach ( $entries as $index => $entry ) {
		$period = isset( $kinds[ $entry['kind'] ] ) ? $kinds[ $entry['kind'] ]['period'] : '';
		$minute = gaffr_parse_minute( $entry['minute'] );
		if ( $minute && ( 'start' !== $period || $minute[0] !== $latest[0] ) ) {
			$position = array( $minute[0], $minute[1], 'start' === $period ? 0 : 1, $index );
		} else {
			$position = array( $latest[0], $latest[1], 2, $index );
		}
		if ( 'end' === $period ) {
			if ( ! $minute ) {
				// Entries often stop a little before the whistle, and one from
				// stoppage time may still follow.
				foreach ( $ends as $end => $from ) {
					if ( $position[0] >= $from && $position[0] <= $end ) {
						$position[0] = $end;
						break;
					}
				}
			}
			$position[1] = 100;
		}
		$positions[ $index ] = $position;
		$latest              = max( $latest, $position );
	}

	asort( $positions );
	return array_values( array_replace( $positions, $entries ) );
}

/**
 * Work out the minute, the score and the scorers from a live blog's entries.
 *
 * @param array[]  $entries Entries. See gaffr_prepare_entry().
 * @param string   $status  Status of the live blog.
 * @param string[] $labels  Replacement kind labels.
 * @return array The fields of gaffr_get_score(), a "state" for the scoreboard, and
 *               "since": when the entry with the minute was published, or 0 when the
 *               status is true for longer, and "period": "start" or "end" when the entry
 *               with the minute starts or ends one. The scores are empty until the match has
 *               started.
 */
function gaffr_count_match( $entries, $status, $labels = array() ) {
	$kinds   = gaffr_get_known_kinds();
	$clock   = '';
	$since   = 0;
	$is_over = false;
	$phase   = '';
	$score   = array(
		'home' => 0,
		'away' => 0,
	);
	$goals   = array(
		'home' => array(),
		'away' => array(),
	);

	foreach ( gaffr_order_by_play( $entries ) as $entry ) {
		$period = isset( $kinds[ $entry['kind'] ] ) ? $kinds[ $entry['kind'] ]['period'] : '';
		$minute = gaffr_match_minute( $entry['minute'] );
		$label  = '' === $period ? $minute : gaffr_kind_label( $entry['kind'], $labels );
		if ( 'not-started' === $status && '' === $period && ! gaffr_parse_minute( $entry['minute'] ) ) {
			// Text such as "Team news", which can only be a clock once play is on.
			$label = '';
		}
		if ( '' !== $label ) {
			$clock   = $label;
			$phase   = $period;
			$since   = 'end' === $period ? 0 : $entry['date'];
			$is_over = isset( $kinds[ $entry['kind'] ] ) && $kinds[ $entry['kind'] ]['ends_match'];
		}
		$points = gaffr_get_entry_points( $entry );
		if ( $points && isset( $goals[ $entry['team'] ] ) ) {
			$score[ $entry['team'] ]  += $points;
			$goals[ $entry['team'] ][] = array( gaffr_get_scorer( $entry, $labels ), $minute );
		}
	}

	$has_started = '' !== $clock || $goals['home'] || $goals['away'];
	if ( '' === $clock || ( 'ended' === $status && ! $is_over ) ) {
		$clock = gaffr_get_statuses()[ $status ];
		$since = 0;
	}
	$state = $is_over ? 'ended' : gaffr_scoreboard_state( $status );
	return array(
		'homeScore'   => $has_started ? (string) $score['home'] : '',
		'awayScore'   => $has_started ? (string) $score['away'] : '',
		'status'      => esc_html( $clock ),
		'homeScorers' => gaffr_join_scorers( $goals['home'] ),
		'awayScorers' => gaffr_join_scorers( $goals['away'] ),
		'state'       => $state,
		'since'       => 'live' === $state ? $since : 0,
		'period'      => $phase,
	);
}

/**
 * Get who scored in an entry, and how for a kind that says so.
 *
 * @param array    $entry  Entry. See gaffr_prepare_entry().
 * @param string[] $labels Replacement kind labels.
 * @return string Player, with a note in parentheses.
 */
function gaffr_get_scorer( $entry, $labels ) {
	$player = gaffr_get_player_label( $entry );
	$kind   = 'goal' === $entry['kind'] ? null : gaffr_find_kind( $entry['kind'] );
	if ( ! $kind ) {
		return $player;
	}
	if ( '' === $player ) {
		return gaffr_kind_label( $entry['kind'], $labels );
	}
	$has_note = '' === $kind['short'] || '' !== gaffr_split_player( $player )[1];
	return $has_note ? $player : $player . ' (' . $kind['short'] . ')';
}

/**
 * List the scorers of a team, each once with all of their minutes.
 *
 * What a player's name has in parentheses at the end, such as "(pen)", goes
 * after the minute.
 *
 * @param array[] $goals Player and minute of each goal, in the order of play.
 * @return array[] Rows with a text.
 */
function gaffr_join_scorers( $goals ) {
	$scorers = array();
	foreach ( $goals as list( $player, $minute ) ) {
		list( $name, $note ) = gaffr_split_player( $player );
		$key                 = mb_strtolower( $name );

		$scorers[ $key ]['name']    = isset( $scorers[ $key ] ) ? $scorers[ $key ]['name'] : $name;
		$scorers[ $key ]['goals'][] = trim( $minute . ' ' . $note );
	}

	$rows = array();
	foreach ( $scorers as $scorer ) {
		$text = trim( $scorer['name'] . ' ' . implode( ', ', array_filter( $scorer['goals'], 'strlen' ) ) );
		if ( '' !== $text ) {
			$rows[] = array( 'text' => esc_html( $text ) );
		}
	}
	return $rows;
}

/**
 * Check whether a score has a value for a field.
 *
 * @param array|null $score See gaffr_get_score().
 * @param string     $field One of GAFFR_SCORE_FIELDS.
 * @return bool
 */
function gaffr_has_score_field( $score, $field ) {
	if ( 'homeScorers' !== $field && 'awayScorers' !== $field ) {
		return '' !== gaffr_field( $score, $field );
	}
	foreach ( gaffr_rows( (array) $score, $field ) as $row ) {
		if ( '' !== gaffr_field( $row, 'text' ) ) {
			return true;
		}
	}
	return false;
}

/**
 * Get a match as its live blog has it, with the values that were set by hand.
 *
 * A value set through the live blog comes first, also an empty one, which stands
 * for the counted value. Then what was typed into the scoreboard, then the count.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $typed       Attributes of a scoreboard.
 * @return array {
 *     @type array    $score       The values. See gaffr_get_score().
 *     @type string   $state       "scheduled", "live" or "ended".
 *     @type int      $until       When the minute has to go, as a Unix timestamp, or 0.
 *     @type string   $late        What to show from then on.
 *     @type string   $called_off  "Abandoned" or "Postponed" when an editor has called the match
 *                                 off in its competition, or else an empty string.
 *     @type bool     $has_started Whether the entries have a minute, a period or a goal.
 *     @type string[] $edited      Fields that were set through the live blog.
 *     @type string[] $typed       Fields that come from the scoreboard's attributes.
 * }
 */
function gaffr_get_match( $post_id, $liveblog_id, $typed = array() ) {
	$counted = gaffr_call_off_match( gaffr_get_counted_match( $post_id, $liveblog_id ), $post_id, $liveblog_id );
	$stored  = (array) gaffr_get_score( $post_id, $liveblog_id );
	$match   = array(
		'score'       => array_intersect_key( $counted, array_flip( GAFFR_SCORE_FIELDS ) ),
		'state'       => $counted['state'],
		'until'       => $counted['until'],
		'late'        => $counted['late'],
		'called_off'  => $counted['called_off'],
		'has_started' => '' !== $counted['homeScore'],
		'edited'      => array_values( array_intersect( GAFFR_SCORE_FIELDS, array_keys( $stored ) ) ),
		'typed'       => array(),
	);
	foreach ( GAFFR_SCORE_FIELDS as $field ) {
		$is_edited = in_array( $field, $match['edited'], true );
		$source    = $is_edited ? $stored : $typed;
		if ( gaffr_has_score_field( $source, $field ) ) {
			$match['score'][ $field ] = $source[ $field ];
			if ( 'status' === $field ) {
				$match['until'] = 0;
			}
			if ( ! $is_edited ) {
				$match['typed'][] = $field;
			}
		}
	}
	return $match;
}

/**
 * Get a match as counted from the published entries of its live blog.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array See gaffr_count_match(). "until" and "late" as in gaffr_get_match()
 *               stand in for "since".
 */
function gaffr_get_counted_match( $post_id, $liveblog_id ) {
	$state = gaffr_get_state( $post_id, $liveblog_id );
	$match = gaffr_count_match( gaffr_get_entries( $post_id, $liveblog_id ), $state['status'], $state['labels'] );
	$until = $match['since'] ? $match['since'] + GAFFR_MINUTE_LIFETIME : 0;

	$match['late']  = gaffr_get_statuses()[ $state['status'] ];
	$match['until'] = $until > time() ? $until : 0;
	if ( $until && ! $match['until'] ) {
		$match['status'] = esc_html( $match['late'] );
	}
	unset( $match['since'] );
	return $match;
}

/**
 * Let a match follow the editor who has called it off in its competition.
 *
 * The live blog can go on, and does not know.
 *
 * @param array  $counted     See gaffr_get_counted_match().
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array The match, with "called_off". See gaffr_get_match().
 */
function gaffr_call_off_match( $counted, $post_id, $liveblog_id ) {
	$counted['called_off'] = '';

	$linked = gaffr_get_linked_teams( (string) get_post_field( 'post_content', $post_id ), $liveblog_id );
	foreach ( $linked ? gaffr_get_matches( $linked['competition']['id'] ) : array() as $matchup ) {
		$status = $matchup['status'];
		if ( $matchup['liveblog'] !== $post_id . '/' . $liveblog_id ) {
			// Another live blog has gone on with the match on its new date.
			$status = '' === $counted['homeScore'] ? $matchup['former'][ $post_id . '/' . $liveblog_id ]['off'] ?? '' : '';
		}
		if ( in_array( $status, array( 'postponed', 'abandoned' ), true ) ) {
			$counted['called_off'] = gaffr_get_match_statuses()[ $status ];
			$counted['status']     = esc_html( $counted['called_off'] );
			$counted['state']      = 'abandoned' === $status ? 'ended' : 'scheduled';
			$counted['until']      = 0;
		}
	}
	return $counted;
}

/**
 * Get a live blog's key events, in the order of play.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array[] Entries. See gaffr_prepare_entry().
 */
function gaffr_get_key_entries( $post_id, $liveblog_id ) {
	return array_values(
		array_filter(
			gaffr_order_by_play( gaffr_get_entries( $post_id, $liveblog_id ) ),
			static function ( $entry ) {
				return $entry['pinned'];
			}
		)
	);
}

/**
 * Find the live blogs, and the blocks that can follow one, in post content, also
 * in synced patterns.
 *
 * @param string $content Post content.
 * @param int[]  $seen    Patterns that were already searched.
 * @return array[] Name, without the namespace for those of Gaffr, attributes, and whether
 *                 there are blocks inside, in the order of the content.
 */
function gaffr_find_match_blocks( $content, &$seen = array() ) {
	$blocks = array();
	$others = implode( '|', array_map( 'preg_quote', array_keys( gaffr_get_followers() ) ) );
	$others = '' === $others ? '(?!)' : $others;
	preg_match_all( '~<!--\s+wp:(?:gaffr/(liveblog|scoreboard|timeline|lineup|standings|live-scores)|(' . $others . ')|(?:core/)?block)(?:\s+(\{.*?\}))?\s+(/?)-->~s', $content, $matches, PREG_SET_ORDER );
	foreach ( $matches as list( , $name, $other, $json, $slash ) ) {
		$attributes = (array) json_decode( $json, true );
		$name       = '' === $name ? $other : $name;
		if ( '' !== $name ) {
			$blocks[] = array( $name, $attributes, '' === $slash );
			continue;
		}
		$pattern_id = isset( $attributes['ref'] ) ? (int) $attributes['ref'] : 0;
		if ( ! $pattern_id || in_array( $pattern_id, $seen, true ) ) {
			continue;
		}
		$seen[]  = $pattern_id;
		$pattern = get_post( $pattern_id );
		if ( $pattern && 'wp_block' === $pattern->post_type && 'publish' === $pattern->post_status && '' === $pattern->post_password ) {
			$blocks = array_merge( $blocks, gaffr_find_match_blocks( $pattern->post_content, $seen ) );
		}
	}
	return $blocks;
}

/**
 * Get the IDs of the live blogs in post content, in order.
 *
 * @param string $content Post content.
 * @return string[]
 */
function gaffr_get_liveblog_ids( $content ) {
	$ids = array();
	foreach ( gaffr_find_match_blocks( $content ) as list( $name, $attributes ) ) {
		if ( 'liveblog' === $name && isset( $attributes['liveblogId'] ) && gaffr_is_liveblog_id( $attributes['liveblogId'] ) ) {
			$ids[] = $attributes['liveblogId'];
		}
	}
	return array_values( array_unique( $ids ) );
}

/**
 * Get the content that a post's blocks are being rendered from.
 *
 * @param int $post_id Post ID.
 * @return string
 */
function gaffr_get_rendered_content( $post_id ) {
	// In a preview, the global post has the content that is not saved yet.
	$post = get_post();
	if ( ! $post || (int) $post->ID !== $post_id ) {
		$post = get_post( $post_id );
	}
	return $post ? $post->post_content : '';
}

/**
 * Get the live blog that a scoreboard, timeline or lineup follows.
 *
 * Without a choice that is the first one in the post. Nothing is saved for that,
 * so it is worked out here and, for the editor, in src/shared/follow.js.
 *
 * @param array    $attributes Block attributes.
 * @param string[] $ids        Live blogs in the post. See gaffr_get_liveblog_ids().
 * @return string Live blog ID, or an empty string.
 */
function gaffr_get_followed_id( $attributes, $ids ) {
	if ( isset( $attributes['source'] ) && 'manual' === $attributes['source'] ) {
		return '';
	}
	if ( ! empty( $attributes['liveblogId'] ) ) {
		return gaffr_is_liveblog_id( $attributes['liveblogId'] ) ? $attributes['liveblogId'] : '';
	}
	return $ids ? $ids[0] : '';
}

/**
 * Check whether every reader sees a timeline that follows a live blog.
 *
 * WordPress can hide a block, or one around it, everywhere or on some screens.
 *
 * Mirrored by useHasTimeline() in src/shared/follow.js.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @return bool
 */
function gaffr_has_timeline( $content, $liveblog_id ) {
	if ( str_contains( $content, 'blockVisibility' ) ) {
		$liveblogs = '';
		// A timeline follows the first live blog also when that one is hidden.
		foreach ( gaffr_get_liveblog_ids( $content ) as $id ) {
			$liveblogs .= get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => $id ), '' );
		}
		$content = $liveblogs . gaffr_get_visible_comments( parse_blocks( $content ) );
	}
	return null !== gaffr_find_follower( $content, $liveblog_id, 'timeline' );
}

/**
 * Write only the comments of the blocks that all readers see.
 *
 * @param array[] $blocks Parsed blocks.
 * @return string
 */
function gaffr_get_visible_comments( $blocks ) {
	$comments = '';
	foreach ( $blocks as $block ) {
		$visibility = $block['attrs']['metadata']['blockVisibility'] ?? true;
		$viewports  = is_array( $visibility ) && isset( $visibility['viewport'] ) ? (array) $visibility['viewport'] : array();
		if ( null !== $block['blockName'] && false !== $visibility && ! in_array( false, $viewports, true ) ) {
			$comments .= get_comment_delimited_block_content( $block['blockName'], $block['attrs'], gaffr_get_visible_comments( $block['innerBlocks'] ) );
		}
	}
	return $comments;
}

/**
 * Get the first scoreboard or timeline in a post that follows a live blog.
 *
 * Mirrored by findFollower() in src/shared/follow.js.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @param string $block       "scoreboard" or "timeline".
 * @return array|null Its attributes, or null without one.
 */
function gaffr_find_follower( $content, $liveblog_id, $block ) {
	$ids = gaffr_get_liveblog_ids( $content );
	foreach ( gaffr_find_match_blocks( $content ) as list( $name, $attributes, $has_blocks ) ) {
		// Events typed by hand stay until the live blog is chosen over them.
		$is_typed = 'timeline' === $name && $has_blocks && 'liveblog' !== gaffr_field( $attributes, 'source' );
		if ( $block === $name && ! $is_typed && gaffr_get_followed_id( $attributes, $ids ) === $liveblog_id ) {
			return $attributes;
		}
	}
	return null;
}

/**
 * Get the team names of the competition that a live blog is about, or else of the first
 * scoreboard that follows it, or else of the first timeline.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @return string[] Unescaped names for home and away, empty when not set.
 */
function gaffr_get_board_names( $content, $liveblog_id ) {
	$linked = gaffr_get_linked_teams( $content, $liveblog_id );
	if ( $linked ) {
		return array( $linked['home']['name'], $linked['away']['name'] );
	}
	$board = gaffr_find_follower( $content, $liveblog_id, 'scoreboard' ) ?? gaffr_find_follower( $content, $liveblog_id, 'timeline' );
	return array( gaffr_field( $board, 'homeName' ), gaffr_field( $board, 'awayName' ) );
}

/**
 * Get the team names for a live blog, from the scoreboard or timeline that follows
 * it, and what they leave empty from the lineups.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @return string[] Unescaped names for home and away, empty when not set.
 */
function gaffr_get_team_names( $content, $liveblog_id ) {
	$names = array_combine( array( 'home', 'away' ), gaffr_get_board_names( $content, $liveblog_id ) );
	foreach ( gaffr_get_lineups( $content, $liveblog_id ) as $lineup ) {
		if ( $lineup['is_following'] && isset( $names[ $lineup['side'] ] ) && '' === $names[ $lineup['side'] ] ) {
			$names[ $lineup['side'] ] = gaffr_field( $lineup['attributes'], 'teamName' );
		}
	}
	return array_values( $names );
}
