<?php
/**
 * Works out which players of a lineup scored or got a card, from the entries of
 * a live blog.
 *
 * Mirrored in src/shared/lineups.js, for the editor. Both are tested with
 * tests/fixtures/lineups.json.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * How many players of a lineup are looked at.
 */
define( 'GAFFR_LINEUP_LIMIT', 100 );

/**
 * Split what was typed as the player of an entry, such as "Pellwick (pen)".
 *
 * @param string $player Player.
 * @return string[] Name, and what is in parentheses at the end, with them.
 */
function gaffr_split_player( $player ) {
	if ( ! preg_match( '/^(.*?)\s*(\([^()]*\))?$/su', trim( $player ), $match ) ) {
		return array( trim( $player ), '' );
	}
	return array( $match[1], isset( $match[2] ) ? $match[2] : '' );
}

/**
 * Get what an entry says about a player.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string[]|null The player's own "side" ("home" or "away"), a "type" ("goal",
 *                       "own-goal", "yellow-card" or "red-card") and the "name", or
 *                       null when it says nothing for a lineup.
 */
function gaffr_get_player_event( $entry ) {
	list( $name, $note ) = gaffr_split_player( $entry['player'] );
	if ( '' === $name || ! in_array( $entry['team'], array( 'home', 'away' ), true ) || ! in_array( $entry['kind'], array( 'goal', 'yellow-card', 'red-card' ), true ) ) {
		return null;
	}

	$side = $entry['team'];
	$type = $entry['kind'];
	if ( 'goal' === $type && gaffr_is_own_goal_note( $note ) ) {
		// The entry has the team that gets the goal.
		$side = 'home' === $side ? 'away' : 'home';
		$type = 'own-goal';
	}
	return array(
		'side' => $side,
		'type' => $type,
		'name' => $name,
	);
}

/**
 * Get what marks an own goal, after a player's name and in a lineup.
 *
 * @return string
 */
function gaffr_own_goal_abbreviation() {
	return _x( 'OG', 'own goal, abbreviated', 'gaffr' );
}

/**
 * Get all that an entry says about players: a goal or a card, or who comes on and who
 * goes off.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return array[] Events as in gaffr_get_player_event(), with the "minute". Those of
 *                 a substitution have the type "sub-on" and "sub-off". A kind that a
 *                 site added with points has "score", with its "kind" and "points".
 */
function gaffr_get_entry_player_events( $entry ) {
	$events = array_filter( array( gaffr_get_player_event( $entry ) ) );
	if ( 'substitution' === $entry['kind'] && in_array( $entry['team'], array( 'home', 'away' ), true ) ) {
		foreach ( array(
			'sub-on'  => $entry['player'],
			'sub-off' => $entry['playerOff'],
		) as $type => $player ) {
			$name = gaffr_split_player( $player )[0];
			if ( '' !== $name ) {
				$events[] = array(
					'side' => $entry['team'],
					'type' => $type,
					'name' => $name,
				);
			}
		}
	}
	$points = gaffr_get_entry_points( $entry );
	$name   = gaffr_split_player( $entry['player'] )[0];
	if ( ! $events && $points && '' !== $name && in_array( $entry['team'], array( 'home', 'away' ), true ) ) {
		$events[] = array(
			'side'   => $entry['team'],
			'type'   => 'score',
			'name'   => $name,
			'kind'   => $entry['kind'],
			'points' => $points,
		);
	}
	$minute = array( 'minute' => gaffr_match_minute( $entry['minute'] ) );
	return array_map( static fn( $event ) => $event + $minute, $events );
}

/**
 * Check whether what follows a scorer's name marks an own goal, in English or in the
 * current language.
 *
 * @param string $note Note, with its parentheses.
 * @return bool
 */
function gaffr_is_own_goal_note( $note ) {
	$plain = static function ( $text ) {
		return mb_strtolower( str_replace( '.', '', trim( $text, '() ' ) ) );
	};
	return '' !== $note && in_array( $plain( $note ), array( 'og', 'own goal', $plain( gaffr_own_goal_abbreviation() ) ), true );
}

/**
 * Write the own goal mark of a scorer in one way that does not depend on a language.
 *
 * Whoever edits the entry can have another language than the site, and that of the
 * site can change.
 *
 * @param string $player Player of a goal, as typed.
 * @return string
 */
function gaffr_store_own_goal( $player ) {
	list( $name, $note ) = gaffr_split_player( $player );
	return gaffr_is_own_goal_note( $note ) ? trim( $name . ' (og)' ) : $player;
}

/**
 * Get the player of an entry to show, with an own goal marked in the current language.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string
 */
function gaffr_get_player_label( $entry ) {
	list( $name, $note ) = gaffr_split_player( $entry['player'] );
	if ( 'goal' !== $entry['kind'] || '(og)' !== $note ) {
		return $entry['player'];
	}
	return trim( $name . ' (' . mb_strtolower( gaffr_own_goal_abbreviation() ) . ')' );
}

/**
 * Say who an entry is about: the player of a goal or card, or the substitution, or the
 * subject of a kind from another plugin with its value.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string Unescaped text.
 */
function gaffr_describe_players( $entry ) {
	$player = gaffr_get_player_label( $entry );
	if ( '' !== $entry['value'] ) {
		$kind  = gaffr_find_kind( $entry['kind'] );
		$value = str_replace( '%s', $entry['value'], $kind ? $kind['value_text'] : '%s' );
		return '' === $player ? $value : $player . ' · ' . $value;
	}
	if ( '' === $entry['playerOff'] ) {
		return $player;
	}
	if ( '' === $player ) {
		/* translators: %s: player who is substituted. */
		return sprintf( __( '%s goes off', 'gaffr' ), $entry['playerOff'] );
	}
	/* translators: 1: player who comes on, 2: player who goes off. */
	return sprintf( __( '%1$s for %2$s', 'gaffr' ), $player, $entry['playerOff'] );
}

/**
 * Get the players and team of an entry to print next to its kind, or the score at the
 * end of a period.
 *
 * Mirrored in src/liveblog/who.js.
 *
 * @param array    $entry Entry. See gaffr_prepare_entry().
 * @param string[] $names Names for home and away. An empty one is left out.
 * @return string Unescaped text.
 */
function gaffr_get_entry_who( $entry, $names = array( '', '' ) ) {
	$team = '' === $entry['team'] ? '' : $names[ 'away' === $entry['team'] ? 1 : 0 ];
	return implode( ' · ', array_filter( array( gaffr_describe_players( $entry ), $entry['score'] ?? '', $team ), 'strlen' ) );
}

/**
 * Get the kind that an entry is shown as, which can say more than its own.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string Slug of a kind, or of one of gaffr_get_special_kinds().
 */
function gaffr_get_shown_kind( $entry ) {
	return ! empty( $entry['isSecondYellow'] ) ? 'second-yellow-card' : $entry['kind'];
}

/**
 * Get the first words of an entry.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string Unescaped text.
 */
function gaffr_cut_text( $entry ) {
	$text = trim( wp_strip_all_tags( str_replace( '<br', ' <br', gaffr_kses_entry( $entry['content'] ) ) ) );
	return wp_trim_words( html_entity_decode( $text, ENT_QUOTES, 'UTF-8' ), 10, '…' );
}

/**
 * Get the facts of an entry in a few words, for the key events and the timeline. The
 * live blog has the sentence.
 *
 * @param array    $entry  Entry. See gaffr_prepare_entry().
 * @param string[] $labels Replacement kind labels.
 * @return string[] {
 *     @type string $kind Slug of the kind to show, or an empty string.
 *     @type string $text Players, a score, or the first words of an entry without either.
 *                        Unescaped, and can be empty.
 *     @type string $note What is in parentheses after the player, without them.
 *     @type string $side "home" or "away": the team of the player, or that of the entry.
 * }
 */
function gaffr_get_short_form( $entry, $labels = array() ) {
	$kind = gaffr_get_shown_kind( $entry );
	$side = $entry['team'];
	$note = '';
	$mark = gaffr_get_player_event( $entry );
	if ( $mark && 'own-goal' === $mark['type'] ) {
		$kind = 'own-goal';
		$text = $mark['name'];
		$side = $mark['side'];
	} else {
		list( $text, $note ) = gaffr_split_player( gaffr_describe_players( $entry ) );
	}
	$known = gaffr_find_kind( $kind );
	// The plugin that added the kind can be off. "Update" says nothing, unless renamed.
	if ( ! $known || ( 'update' === $kind && gaffr_kind_label( $kind ) === gaffr_kind_label( $kind, $labels ) ) ) {
		$kind  = '';
		$known = null;
	}
	if ( '' === $text ) {
		$is_enough = $known && ( '' !== $side || '' !== $known['period'] );
		$text      = $is_enough ? $entry['score'] ?? '' : gaffr_cut_text( $entry );
	}
	return array(
		'kind' => $kind,
		'text' => '' === $kind && '' === $text ? gaffr_get_neutral_label( $entry ) : $text,
		'note' => trim( $note, '()' ),
		'side' => $side,
	);
}

/**
 * Write an entry on one line: "Goal · Pellwick (Tarrow Bay)".
 *
 * Mirrored in src/liveblog/who.js.
 *
 * @param array    $entry  Entry. See gaffr_prepare_entry().
 * @param string[] $labels Replacement kind labels.
 * @param string[] $names  Names for home and away. An empty one is left out.
 * @return string Unescaped text.
 */
function gaffr_get_entry_line( $entry, $labels, $names = array( '', '' ) ) {
	$short = gaffr_get_short_form( $entry, $labels );
	$text  = $short['text'];
	$team  = '' === $short['side'] ? '' : $names[ 'away' === $short['side'] ? 1 : 0 ];
	$extra = implode( ', ', array_filter( array( $short['note'], $team ), 'strlen' ) );
	if ( '' === $text ) {
		$text = $extra;
	} elseif ( '' !== $extra ) {
		$text .= ' (' . $extra . ')';
	}
	return implode( ' · ', array_filter( array( gaffr_kind_label( $short['kind'], $labels ), $text ), 'strlen' ) );
}

/**
 * Check whether what an entry shows also depends on the others.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return bool
 */
function gaffr_depends_on_others( $entry ) {
	$kind = gaffr_find_kind( $entry['kind'] );
	return ( $kind && 'end' === $kind['period'] ) || ( 'yellow-card' === $entry['kind'] && '' !== $entry['player'] );
}

/**
 * Add the entries that a change to another one can change, though they stay the same.
 *
 * @param array[] $changed     Entries that changed. See gaffr_prepare_entry().
 * @param int     $post_id     ID of the post that contains the block.
 * @param string  $liveblog_id Live blog ID.
 * @return array[]
 */
function gaffr_add_dependent_entries( $changed, $post_id, $liveblog_id ) {
	$sent = array_column( $changed, 'id' );
	foreach ( gaffr_get_entries( $post_id, $liveblog_id, array( 'order' => 'asc' ) ) as $entry ) {
		if ( gaffr_depends_on_others( $entry ) && ! in_array( $entry['id'], $sent, true ) ) {
			$changed[] = $entry;
		}
	}
	return $changed;
}

/**
 * Add to entries what only the whole match can tell: which yellow card is the second
 * of a player, and the score at the end of a period.
 *
 * @param array[] $entries     Entries. See gaffr_prepare_entry().
 * @param int     $post_id     ID of the post that contains the block.
 * @param string  $liveblog_id Live blog ID.
 * @param string  $content     Content of the post.
 * @return array[] The entries, those that depend on others with "isSecondYellow" and
 *                 "score".
 */
function gaffr_add_match_facts( $entries, $post_id, $liveblog_id, $content ) {
	if ( ! array_filter( $entries, 'gaffr_depends_on_others' ) ) {
		return $entries;
	}
	$board   = gaffr_find_follower( $content, $liveblog_id, 'scoreboard' );
	$players = array(
		'home' => array(),
		'away' => array(),
	);
	foreach ( gaffr_get_lineups( $content, $liveblog_id ) as $lineup ) {
		if ( $lineup['is_following'] && isset( $players[ $lineup['side'] ] ) ) {
			$names = gaffr_get_player_names( gaffr_get_lineup_players( $lineup['attributes'] ) );

			$players[ $lineup['side'] ] = array_map( 'gaffr_get_name_words', array_slice( $names, 0, GAFFR_LINEUP_LIMIT ) );
		}
	}

	$points = array(
		'home' => 0,
		'away' => 0,
	);
	$booked = array();
	$second = array();
	$scores = array();
	$ending = 0;
	foreach ( gaffr_order_by_play( gaffr_get_entries( $post_id, $liveblog_id ) ) as $entry ) {
		$kind = gaffr_find_kind( $entry['kind'] );
		$mark = gaffr_get_player_event( $entry );
		if ( isset( $points[ $entry['team'] ] ) ) {
			$points[ $entry['team'] ] += gaffr_get_entry_points( $entry );
		}
		if ( $mark && 'yellow-card' === $mark['type'] ) {
			// "Marsh" and "J. Marsh" are one player only when the lineup says so.
			$places = gaffr_find_player( $mark['name'], $players[ $mark['side'] ] );
			$player = $mark['side'] . ' ' . ( 1 === count( $places ) ? $places[0] : implode( ' ', gaffr_get_name_words( $mark['name'] ) ) );

			$second[ $entry['id'] ] = isset( $booked[ $player ] );
			$booked[ $player ]      = true;
		}
		if ( $kind && 'end' === $kind['period'] ) {
			$scores[ $entry['id'] ] = array( (string) $points['home'], (string) $points['away'] );
			$ending                 = $kind['ends_match'] ? $entry['id'] : 0;
		} elseif ( ( $kind && 'start' === $kind['period'] ) || '' !== gaffr_match_minute( $entry['minute'] ) ) {
			// Play goes on, as in gaffr_count_match().
			$ending = 0;
		}
	}

	$match = gaffr_get_match( $post_id, $liveblog_id, (array) $board )['score'];
	$shown = array( gaffr_field( $match, 'homeScore' ), gaffr_field( $match, 'awayScore' ) );
	if ( null === $board && ! array_filter( $points ) ) {
		$scores = array();
	} elseif ( array( (string) $points['home'], (string) $points['away'] ) !== $shown ) {
		// Someone corrected the count, and only the final score is known.
		$scores = $ending ? array( $ending => $shown ) : array();
	}

	foreach ( $entries as $index => $entry ) {
		$entries[ $index ]['isSecondYellow'] = ! empty( $second[ $entry['id'] ] );
		$entries[ $index ]['score']          = isset( $scores[ $entry['id'] ] ) ? implode( '–', $scores[ $entry['id'] ] ) : '';
	}
	return $entries;
}

/**
 * Get what the published entries of a live blog say about players.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array[] See gaffr_get_entry_player_events(). In the order of play.
 */
function gaffr_get_player_events( $post_id, $liveblog_id ) {
	return array_merge( ...array_map( 'gaffr_get_entry_player_events', gaffr_order_by_play( gaffr_get_entries( $post_id, $liveblog_id ) ) ) );
}

/**
 * Get the words of a name in a form that can be compared: without case, accents
 * and punctuation.
 *
 * @param string $name Name of a player or a team.
 * @return string[]
 */
function gaffr_get_name_words( $name ) {
	// With a fixed locale, because the editor does not know the one of the site.
	$plain = remove_accents( mb_strtolower( gaffr_split_player( $name )[0] ), 'en_US' );
	$plain = preg_replace( array( '/(?<=[a-z])\p{Mn}+/u', '/[\'‘’ʼ\x{60}´]/u' ), '', $plain );
	return preg_split( '/[^\p{L}\p{N}\p{M}]+/u', (string) $plain, -1, PREG_SPLIT_NO_EMPTY );
}

/**
 * Check whether two names can be of the same player, when both end in the same
 * word: one can leave out first names, or have only their initials.
 *
 * @param string[] $a Words of a name.
 * @param string[] $b Words of another.
 * @return bool
 */
function gaffr_is_same_player( $a, $b ) {
	if ( count( $a ) > count( $b ) ) {
		list( $a, $b ) = array( $b, $a );
	}
	array_pop( $a );
	array_pop( $b );
	foreach ( $a as $word ) {
		do {
			if ( ! $b ) {
				return false;
			}
			$other      = array_shift( $b );
			$is_initial = 1 === min( mb_strlen( $word ), mb_strlen( $other ) );
		} while ( $word !== $other && ! ( $is_initial && mb_substr( $word, 0, 1 ) === mb_substr( $other, 0, 1 ) ) );
	}
	return true;
}

/**
 * Find a player by name.
 *
 * @param string  $name  Name in an entry.
 * @param array[] $words Words of each name in the lineup. See gaffr_get_name_words().
 * @return int[] Places of the players it can be. Only one place is an answer: with
 *               more, nobody can tell who is meant.
 */
function gaffr_find_player( $name, $words ) {
	$wanted = gaffr_get_name_words( $name );
	if ( ! $wanted ) {
		return array();
	}
	$exact = array_keys( $words, $wanted, true );
	if ( $exact ) {
		return $exact;
	}
	return array_keys(
		array_filter(
			$words,
			static function ( $other ) use ( $wanted ) {
				return end( $other ) === end( $wanted ) && gaffr_is_same_player( $wanted, $other );
			}
		)
	);
}

/**
 * Count the goals and cards of the players in a lineup.
 *
 * @param array[]  $events See gaffr_get_player_event().
 * @param string   $side   Side of the lineup, or an empty string when nobody can tell.
 * @param string[] $names  Names of the players, substitutes last.
 * @return array[] Marks keyed by place. See gaffr_get_typed_marks().
 */
function gaffr_count_marks( $events, $side, $names ) {
	$words  = array_map( 'gaffr_get_name_words', array_slice( $names, 0, GAFFR_LINEUP_LIMIT ) );
	$found  = array();
	$counts = array();
	foreach ( $events as $event ) {
		if ( $event['side'] !== $side || 'score' === $event['type'] ) {
			continue;
		}
		$name = $event['name'];
		if ( ! isset( $found[ $name ] ) ) {
			$found[ $name ] = gaffr_find_player( $name, $words );
		}
		if ( 1 === count( $found[ $name ] ) ) {
			$place = $found[ $name ][0];
			if ( ! isset( $counts[ $place ] ) ) {
				$counts[ $place ] = array_fill_keys( array( 'goal', 'own-goal', 'yellow-card', 'red-card' ), 0 ) + array_fill_keys( array( 'sub-on', 'sub-off' ), null );
			}
			if ( in_array( $event['type'], array( 'sub-on', 'sub-off' ), true ) ) {
				$counts[ $place ][ $event['type'] ] = $event['minute'];
			} else {
				++$counts[ $place ][ $event['type'] ];
			}
		}
	}
	return array_map(
		static function ( $count ) {
			$card = '';
			if ( $count['yellow-card'] > 1 ) {
				$card = 'second-yellow';
			} elseif ( $count['yellow-card'] && $count['red-card'] ) {
				$card = 'yellow-red';
			} elseif ( $count['yellow-card'] ) {
				$card = 'yellow';
			} elseif ( $count['red-card'] ) {
				$card = 'red';
			}
			return array(
				'goals'    => $count['goal'],
				'ownGoals' => $count['own-goal'],
				'card'     => $card,
				'on'       => $count['sub-on'],
				'off'      => $count['sub-off'],
			);
		},
		$counts
	);
}

/**
 * Get what was entered for a player by hand: goals, a card, and when the player came
 * on or went off.
 *
 * @param array $player Player.
 * @return array {
 *     @type int    $goals    Goals.
 *     @type int    $ownGoals Own goals.
 *     @type string $card     "yellow", "second-yellow", "red", "yellow-red" or empty.
 *     @type string|null $on  Minute in which the player came on, empty when it is not
 *                            known. Null for a player who did not.
 *     @type string|null $off The same for going off.
 * }
 */
function gaffr_get_typed_marks( $player ) {
	$count  = static function ( $key ) use ( $player ) {
		return isset( $player[ $key ] ) && is_numeric( $player[ $key ] ) ? (int) min( 99, max( 0, $player[ $key ] ) ) : 0;
	};
	$minute = static function ( $key ) use ( $player ) {
		return isset( $player[ $key ] ) && is_string( $player[ $key ] ) ? gaffr_match_minute( mb_substr( gaffr_field( $player, $key ), 0, 20 ) ) : null;
	};
	$card   = isset( $player['card'] ) ? $player['card'] : '';
	return array(
		'goals'    => $count( 'goals' ),
		'ownGoals' => $count( 'ownGoals' ),
		'card'     => in_array( $card, array( 'yellow', 'second-yellow', 'red', 'yellow-red' ), true ) ? $card : '',
		'on'       => $minute( 'on' ),
		'off'      => $minute( 'off' ),
	);
}

/**
 * Get the players and substitutes of a lineup.
 *
 * @param array $attributes Block attributes.
 * @return array[]
 */
function gaffr_get_lineup_players( $attributes ) {
	return array_merge( gaffr_rows( $attributes, 'players' ), gaffr_rows( $attributes, 'bench' ) );
}

/**
 * Get the live blog that a lineup follows.
 *
 * What was entered by hand stays until the live blog is chosen over it.
 *
 * @param array    $attributes Block attributes.
 * @param string[] $ids        Live blogs in the post. See gaffr_get_liveblog_ids().
 * @return string Live blog ID, or an empty string.
 */
function gaffr_get_lineup_followed_id( $attributes, $ids ) {
	foreach ( gaffr_get_lineup_players( $attributes ) as $player ) {
		$marks = gaffr_get_typed_marks( $player );
		if ( array_filter( $marks ) || isset( $marks['on'] ) || isset( $marks['off'] ) ) {
			return '';
		}
	}
	return gaffr_get_followed_id( $attributes, $ids );
}

/**
 * Find the side of a team by its name.
 *
 * @param string   $team  Team name.
 * @param string[] $names Names for home and away.
 * @return string "home", "away", or an empty string when it is neither or can be both.
 */
function gaffr_find_side( $team, $names ) {
	$wanted = gaffr_get_name_words( $team );
	$teams  = array_combine( array( 'home', 'away' ), array_map( 'gaffr_get_name_words', $names ) );
	$exact  = array_keys( $teams, $wanted, true );
	if ( ! $wanted || $exact ) {
		return $wanted && 1 === count( $exact ) ? $exact[0] : '';
	}
	$found = array_keys(
		array_filter(
			$teams,
			static function ( $words ) use ( $wanted ) {
				return $words && ( ! array_diff( $words, $wanted ) || ! array_diff( $wanted, $words ) );
			}
		)
	);
	return 1 === count( $found ) ? $found[0] : '';
}

/**
 * Get the side of a lineup that was chosen, or that of its team name.
 *
 * @param array    $attributes Attributes of the lineup.
 * @param string[] $names      Names for home and away.
 * @return string "home", "away", or an empty string.
 */
function gaffr_get_own_side( $attributes, $names ) {
	$side = isset( $attributes['side'] ) ? $attributes['side'] : '';
	return in_array( $side, array( 'home', 'away' ), true ) ? $side : gaffr_find_side( gaffr_field( $attributes, 'teamName' ), $names );
}

/**
 * Get the side of each lineup in a post: its own, or else the first is home and
 * the second away.
 *
 * A single lineup does not take the side of a team with another name.
 *
 * @param array[]  $lineups Attributes of the lineups, in the order of the post.
 * @param string[] $names   Names for home and away.
 * @return string[] "home", "away", or an empty string when nobody can tell.
 */
function gaffr_get_lineup_sides( $lineups, $names ) {
	$sides = array();
	foreach ( $lineups as $attributes ) {
		$sides[] = gaffr_get_own_side( $attributes, $names );
	}
	$left = array( 'home', 'away' );
	if ( 1 === count( $lineups ) && '' !== gaffr_field( $lineups[0], 'teamName' ) ) {
		$left = array_keys( array_combine( $left, $names ), '', true );
	}
	$left = array_values( array_diff( $left, $sides ) );
	foreach ( $sides as $index => $side ) {
		if ( '' === $side && $left ) {
			$sides[ $index ] = array_shift( $left );
		}
	}
	return $sides;
}

/**
 * Get the lineups in a post, without those that follow another live blog.
 *
 * @param string $content     Content of the post.
 * @param string $liveblog_id Live blog ID.
 * @return array[] {
 *     @type array  $attributes  Block attributes.
 *     @type string $side        See gaffr_get_lineup_sides().
 *     @type bool   $is_following Whether it follows the live blog.
 * }
 */
function gaffr_get_lineups( $content, $liveblog_id ) {
	$ids     = gaffr_get_liveblog_ids( $content );
	$lineups = array();
	foreach ( gaffr_find_match_blocks( $content ) as list( $name, $attributes ) ) {
		$followed_id = 'lineup' === $name ? gaffr_get_lineup_followed_id( $attributes, $ids ) : '';
		if ( 'lineup' === $name && in_array( $followed_id, array( '', $liveblog_id ), true ) ) {
			$lineups[] = array(
				'attributes'   => $attributes,
				'is_following' => '' !== $followed_id,
			);
		}
	}
	$sides = gaffr_get_lineup_sides( array_column( $lineups, 'attributes' ), gaffr_get_board_names( $content, $liveblog_id ) );
	foreach ( $sides as $index => $side ) {
		$lineups[ $index ]['side'] = $side;
	}
	return $lineups;
}

/**
 * Get a key for a player that stays the same when others in the lineup change,
 * so that an open page finds the player in an answer.
 *
 * @param array $attributes Attributes of the lineup.
 * @param int   $index      Place of the lineup in the post.
 * @param array $player     Player.
 * @return string
 */
function gaffr_get_player_key( $attributes, $index, $player ) {
	$team = gaffr_field( $attributes, 'teamName' );
	return substr( md5( wp_json_encode( array( '' === $team ? $index : $team, gaffr_field( $player, 'number' ), gaffr_field( $player, 'name' ) ) ) ), 0, 10 );
}

/**
 * Get the goals and cards for the lineups that follow a live blog.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return string[]|null HTML keyed by player, for those who have any. Null when no
 *                       lineup follows. See gaffr_get_player_key().
 */
function gaffr_get_lineup_updates( $post_id, $liveblog_id ) {
	$post    = get_post( $post_id );
	$lineups = array_filter(
		gaffr_get_lineups( $post ? $post->post_content : '', $liveblog_id ),
		static function ( $lineup ) {
			return $lineup['is_following'];
		}
	);
	if ( ! $lineups ) {
		return null;
	}

	$events = gaffr_get_player_events( $post_id, $liveblog_id );
	$marks  = array();
	foreach ( $lineups as $index => $lineup ) {
		$players = gaffr_get_lineup_players( $lineup['attributes'] );
		foreach ( gaffr_count_marks( $events, $lineup['side'], gaffr_get_player_names( $players ) ) as $place => $player_marks ) {
			$marks[ gaffr_get_player_key( $lineup['attributes'], $index, $players[ $place ] ) ] = gaffr_render_marks( $player_marks );
		}
	}
	return $marks;
}

/**
 * Get the names of players.
 *
 * @param array[] $players Players.
 * @return string[]
 */
function gaffr_get_player_names( $players ) {
	return array_map(
		static function ( $player ) {
			return gaffr_field( $player, 'name' );
		},
		$players
	);
}

/**
 * Get the icons for goals and cards in a lineup. They are those of the kinds.
 *
 * @return string[] SVG markup.
 */
function gaffr_get_mark_icons() {
	$kinds = gaffr_get_known_kinds();
	$icons = array( 'second-yellow-card' => gaffr_icon( 'second-yellow-card' ) );
	foreach ( array( 'goal', 'yellow-card', 'red-card' ) as $kind ) {
		$icons[ $kind ] = gaffr_icon( isset( $kinds[ $kind ] ) ? $kinds[ $kind ]['icon'] : $kind );
	}
	$icons['own-goal'] = $icons['goal'];
	$icons['sub-on']   = gaffr_icon( 'sub-on' );
	$icons['sub-off']  = gaffr_icon( 'sub-off' );
	return $icons;
}

/**
 * Render the goals, cards and substitutions of a player.
 *
 * The same markup is printed with the page and sent to open pages.
 *
 * @param array $marks See gaffr_get_typed_marks().
 * @return string HTML, or an empty string without any.
 */
function gaffr_render_marks( $marks ) {
	$cards = array(
		'yellow'        => array( 'yellow-card' => __( 'yellow card', 'gaffr' ) ),
		'second-yellow' => array( 'second-yellow-card' => __( 'second yellow card', 'gaffr' ) ),
		'red'           => array( 'red-card' => __( 'red card', 'gaffr' ) ),
		'yellow-red'    => array(
			'yellow-card' => __( 'yellow card', 'gaffr' ),
			'red-card'    => __( 'red card', 'gaffr' ),
		),
	);
	$texts = isset( $cards[ $marks['card'] ] ) ? $cards[ $marks['card'] ] : array();
	if ( $marks['ownGoals'] ) {
		/* translators: %s: number of own goals. */
		$texts = array( 'own-goal' => sprintf( _n( '%s own goal', '%s own goals', $marks['ownGoals'], 'gaffr' ), number_format_i18n( $marks['ownGoals'] ) ) ) + $texts;
	}
	if ( $marks['goals'] ) {
		/* translators: %s: number of goals. */
		$texts = array( 'goal' => sprintf( _n( '%s goal', '%s goals', $marks['goals'], 'gaffr' ), number_format_i18n( $marks['goals'] ) ) ) + $texts;
	}
	$labels = array(
		'goal'     => array( '', $marks['goals'] ),
		'own-goal' => array( gaffr_own_goal_abbreviation(), $marks['ownGoals'] ),
	);
	foreach ( array(
		/* translators: %s: minute, such as 64'. */
		'on'  => array( __( 'came on', 'gaffr' ), __( 'came on %s', 'gaffr' ) ),
		/* translators: %s: minute, such as 64'. */
		'off' => array( __( 'went off', 'gaffr' ), __( 'went off %s', 'gaffr' ) ),
	) as $key => list( $text, $with_minute ) ) {
		if ( null !== $marks[ $key ] ) {
			$texts[ 'sub-' . $key ]  = '' === $marks[ $key ] ? $text : sprintf( $with_minute, $marks[ $key ] );
			$labels[ 'sub-' . $key ] = array( $marks[ $key ], 1 );
		}
	}
	if ( ! $texts ) {
		return '';
	}

	$types = array_keys( $texts );
	$icons = gaffr_get_mark_icons();
	$heard = array_shift( $texts );
	foreach ( $texts as $text ) {
		/* translators: 1: such as "2 goals", 2: such as "yellow card". */
		$heard = sprintf( __( '%1$s, %2$s', 'gaffr' ), $heard, $text );
	}
	$html = '<span class="gaffr-visually-hidden">' . gaffr_minute( $heard ) . '</span>';
	foreach ( $types as $type ) {
		list( $label, $count ) = isset( $labels[ $type ] ) ? $labels[ $type ] : array( '', 1 );
		$label                .= $count > 1 ? ' ×' . number_format_i18n( $count ) : '';

		$html .= '<span class="gaffr-lineup__mark gaffr-lineup__mark--' . $type . '" aria-hidden="true">' . $icons[ $type ] . gaffr_minute( trim( $label ) ) . '</span>';
	}
	return $html;
}
