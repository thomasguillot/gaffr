<?php
/**
 * Renders the scoreboard.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get the state of a scoreboard that follows a live blog.
 *
 * @param string $status Status of the live blog.
 * @return string "scheduled", "live" or "ended".
 */
function gaffr_scoreboard_state( $status ) {
	$states = array(
		'not-started' => 'scheduled',
		'live'        => 'live',
		'paused'      => 'live',
		'ended'       => 'ended',
	);
	return $states[ $status ];
}

/**
 * Get the team names for a block that has none of its own: those of the scoreboard in
 * the post. With scoreboards of several matches, nobody can tell which it is.
 *
 * Mirrored by useScoreboardNames() in src/shared/follow.js.
 *
 * @param string   $home  Home team of the block.
 * @param string   $away  Away team of the block.
 * @param WP_Block $block Block instance.
 * @return string[] Unescaped names for home and away.
 */
function gaffr_fill_team_names( $home, $away, $block ) {
	$names = array();
	if ( '' === $home || '' === $away ) {
		$post_id = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
		$content = gaffr_get_rendered_content( $post_id );
		$ids     = gaffr_get_liveblog_ids( $content );
		foreach ( gaffr_find_match_blocks( $content ) as list( $name, $attributes ) ) {
			if ( 'scoreboard' === $name ) {
				$linked  = gaffr_get_linked_teams( $content, gaffr_get_followed_id( $attributes, $ids ) );
				$names[] = $linked ? array( $linked['home']['name'], $linked['away']['name'] ) : array( gaffr_field( $attributes, 'homeName' ), gaffr_field( $attributes, 'awayName' ) );
			}
		}
	}
	$names = 1 === count( array_unique( $names, SORT_REGULAR ) ) ? $names[0] : array( '', '' );
	return array(
		'' === $home ? ( '' === $names[0] ? __( 'Home', 'gaffr' ) : $names[0] ) : $home,
		'' === $away ? ( '' === $names[1] ? __( 'Away', 'gaffr' ) : $names[1] ) : $away,
	);
}

/**
 * Prepare the score of a scoreboard for printing.
 *
 * @param array  $score See gaffr_get_score().
 * @param string $state "scheduled", "live" or "ended".
 * @return array Text for home and away, escaped HTML for the rest.
 */
function gaffr_prepare_score( $score, $state ) {
	$prepared = array(
		'home'   => gaffr_field( $score, 'homeScore' ),
		'away'   => gaffr_field( $score, 'awayScore' ),
		'status' => gaffr_minute( gaffr_field( $score, 'status' ) ),
		'state'  => $state,
	);
	foreach ( array( 'home', 'away' ) as $side ) {
		$prepared[ $side . 'Scorers' ] = '';
		foreach ( gaffr_rows( $score, $side . 'Scorers' ) as $row ) {
			$text = gaffr_field( $row, 'text' );
			if ( '' !== $text ) {
				$prepared[ $side . 'Scorers' ] .= '<li>' . gaffr_minute( $text ) . '</li>';
			}
		}
	}
	return $prepared;
}

/**
 * Get the names that a prepared score has for the fields of a score.
 *
 * @param string[] $fields Some of GAFFR_SCORE_FIELDS.
 * @return string[]
 */
function gaffr_prepared_fields( $fields ) {
	return preg_replace( '/^(home|away)Score$/', '$1', $fields );
}

/**
 * Tell how wide a scoreboard has to be for the names next to its score. In a narrower
 * one, each team has a row of its own.
 *
 * Mirrored in src/shared/scoreboard-fit.js, which says more.
 *
 * @param string[] $names Names of the teams.
 * @param string   $score Both scores.
 * @param string   $text  Text before the match, when there is no score.
 * @return int From 0, for any width, to 4.
 */
function gaffr_get_scoreboard_fit( $names, $score, $text = '' ) {
	$size  = mb_strlen( $text ) > 10 ? 11 : 0;
	$extra = max( 0, mb_strlen( $score ) - 2 ) * 1.2;
	preg_match_all( '/[^\s\p{Pd}\/\p{Han}\p{Hiragana}\p{Katakana}\p{Hangul}\p{Thai}\p{Lao}\p{Khmer}\p{Myanmar}]+/u', implode( ' ', $names ), $words );
	foreach ( $words[0] as $word ) {
		$letters  = preg_replace( '/\p{M}/u', '', $word );
		$capitals = preg_match_all( '/\p{Lu}/u', $letters );
		$size     = max( $size, mb_strlen( $letters ) + max( 0, $capitals - 1 ) / 4 + $extra );
	}
	return count( array_filter( array( 10, 12.5, 14.5, 18 ), static fn( $limit ) => $size > $limit ) );
}

/**
 * Fill in a scoreboard from the competition of its live blog.
 *
 * The names are always those of the competition: home and away of the entries are its teams.
 *
 * @param array  $attributes Block attributes.
 * @param array  $linked     See gaffr_get_linked_teams().
 * @param string $liveblog   Post ID and live blog ID.
 * @return array
 */
function gaffr_fill_scoreboard( $attributes, $linked, $liveblog ) {
	foreach ( array( 'home', 'away' ) as $side ) {
		$attributes[ $side . 'Name' ] = esc_html( $linked[ $side ]['name'] );
		if ( empty( $attributes[ $side . 'Crest' ]['url'] ) && empty( $attributes[ $side . 'Crest' ]['id'] ) ) {
			$attributes[ $side . 'Crest' ] = $linked[ $side ]['crest'];
		}
	}
	if ( '' === gaffr_field( $attributes, 'competition' ) ) {
		$line = $linked['competition']['title'];
		foreach ( gaffr_get_matches( $linked['competition']['id'] ) as $matchup ) {
			if ( $matchup['liveblog'] === $liveblog ) {
				/* translators: 1: competition, 2: round, such as "Matchday 18". */
				$line = sprintf( __( '%1$s, %2$s', 'gaffr' ), $line, gaffr_get_round_name( $linked['competition'], $matchup['round'] ) );
			}
		}
		$attributes['competition'] = esc_html( $line );
	}
	return $attributes;
}

/**
 * Render the scoreboard block.
 *
 * One that follows a live blog prints every part, hidden when empty, so that
 * the live blog's script can fill it in. See updateScoreboard() in
 * src/liveblog/followers.js. Any other prints nothing until it has content.
 *
 * @param array    $attributes Block attributes.
 * @param string   $content    Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_scoreboard( $attributes, $content, $block ) {
	$post_id     = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
	$saved       = gaffr_get_rendered_content( $post_id );
	$ids         = gaffr_get_liveblog_ids( $saved );
	$liveblog_id = $post_id ? gaffr_get_followed_id( $attributes, $ids ) : '';
	$linked      = gaffr_get_linked_teams( $saved, $liveblog_id );
	if ( $linked ) {
		$attributes = gaffr_fill_scoreboard( $attributes, $linked, $post_id . '/' . $liveblog_id );
	}
	$home  = gaffr_field( $attributes, 'homeName', __( 'Home', 'gaffr' ) );
	$away  = gaffr_field( $attributes, 'awayName', __( 'Away', 'gaffr' ) );
	$score = gaffr_prepare_score( $attributes, $attributes['state'] );

	$is_linked = in_array( $liveblog_id, $ids, true ) && ! is_feed();
	if ( '' !== $liveblog_id ) {
		if ( post_password_required( $post_id ) ) {
			return '';
		}
		$match = gaffr_get_match( $post_id, $liveblog_id, $attributes );
		if ( in_array( $liveblog_id, $ids, true ) ) {
			$score = gaffr_prepare_score( $match['score'], $match['state'] );
		} elseif ( $match['edited'] || $match['has_started'] ) {
			// The live blog was removed. The scoreboard keeps what it had.
			$is_live = 'live' === $match['state'];
			if ( $is_live && $match['score']['status'] === $match['late'] ) {
				$match['score']['status'] = gaffr_get_statuses()['ended'];
			}
			$score = gaffr_prepare_score( $match['score'], $is_live ? 'ended' : $match['state'] );
		}
	}

	$crests       = array(
		'home' => gaffr_image( $attributes['homeCrest'], 'gaffr-scoreboard__crest', 'medium', true ),
		'away' => gaffr_image( $attributes['awayCrest'], 'gaffr-scoreboard__crest', 'medium', true ),
	);
	$competition  = $attributes['showCompetition'] ? gaffr_field( $attributes, 'competition' ) : '';
	$venue        = $attributes['showVenue'] ? gaffr_field( $attributes, 'venue' ) : '';
	$show_scorers = $attributes['showScorers'];
	if ( ! $show_scorers && ! $is_linked ) {
		$score['homeScorers'] = '';
		$score['awayScorers'] = '';
	}
	$filled = gaffr_field( $attributes, 'homeName' ) . gaffr_field( $attributes, 'awayName' )
		. $score['home'] . $score['away'] . $score['status'] . $score['homeScorers'] . $score['awayScorers']
		. $competition . $venue
		. $crests['home'] . $crests['away'];
	if ( ! $is_linked && '' === $filled ) {
		return '';
	}

	$part = static function ( $is_shown, $tag, $attrs, $html ) use ( $is_linked ) {
		if ( ! $is_shown && ! $is_linked ) {
			return '';
		}
		return '<' . $tag . ' ' . $attrs . ( $is_shown ? '' : ' hidden' ) . '>' . $html . '</' . $tag . '>';
	};
	$side = static function ( $key, $name ) use ( $crests ) {
		return sprintf(
			'<div class="gaffr-scoreboard__side gaffr-scoreboard__side--%1$s">%2$s%3$s</div>',
			$key,
			$crests[ $key ],
			gaffr_element( 'span', 'gaffr-scoreboard__name', $name )
		);
	};

	/* translators: 1: home team, 2: home score, 3: away team, 4: away score. */
	$sentence  = sprintf( __( '%1$s %2$s, %3$s %4$s', 'gaffr' ), $home, '{home}', $away, '{away}' );
	$has_score = '' !== $score['home'] || '' !== $score['away'];
	$is_live   = 'live' === $score['state'] && esc_html( gaffr_get_statuses()['paused'] ) !== $score['status'];
	$versus    = gaffr_field( $attributes, 'versus', __( 'v', 'gaffr' ) );

	$middle = $part( ! $has_score, 'span', 'class="gaffr-scoreboard__versus"', esc_html( $versus ) )
		. $part(
			$has_score,
			'span',
			'class="gaffr-scoreboard__sentence gaffr-visually-hidden"',
			esc_html(
				strtr(
					$sentence,
					array(
						'{home}' => $score['home'],
						'{away}' => $score['away'],
					)
				)
			)
		)
		. $part(
			$has_score,
			'span',
			'class="gaffr-scoreboard__score" aria-hidden="true"',
			sprintf(
				'<span class="gaffr-scoreboard__digits">%1$s</span><span class="gaffr-scoreboard__separator">–</span><span class="gaffr-scoreboard__digits">%2$s</span>',
				esc_html( $score['home'] ),
				esc_html( $score['away'] )
			)
		)
		. $part(
			'' !== $score['status'],
			'span',
			'class="gaffr-scoreboard__status"',
			$part( $is_live, 'span', 'class="gaffr-scoreboard__dot" aria-hidden="true"', '' )
			. $part( $is_live && esc_html__( 'Live', 'gaffr' ) !== $score['status'], 'span', 'class="gaffr-scoreboard__live gaffr-visually-hidden"', esc_html__( 'Live', 'gaffr' ) . ' ' )
			. '<span class="gaffr-scoreboard__status-text">' . $score['status'] . '</span>'
		);

	$scorers = '';
	foreach ( array(
		'home' => $home,
		'away' => $away,
	) as $key => $name ) {
		$items    = $score[ $key . 'Scorers' ];
		$scorers .= $part(
			'' !== $items,
			'ul',
			sprintf(
				'class="gaffr-scoreboard__scorers gaffr-scoreboard__scorers--%1$s" role="list" aria-label="%2$s"',
				$key,
				/* translators: %s: team name. */
				esc_attr( sprintf( __( 'Scorers for %s', 'gaffr' ), $name ) )
			),
			$items
		);
	}
	$has_scorers = '' !== $score['homeScorers'] . $score['awayScorers'];
	$details     = $part( $has_scorers, 'div', 'class="gaffr-scoreboard__details"', $scorers );
	if ( $is_linked && ! $show_scorers ) {
		// The live blog's script fills these in and shows them.
		$details = '<div hidden>' . $details . '</div>';
	}

	$extra = array( 'class' => 'is-' . sanitize_html_class( $score['state'] ) );
	if ( $is_linked && 'ended' !== $score['state'] ) {
		$extra['class'] .= $show_scorers ? ' has-room has-room-for-scorers' : ' has-room';
	}
	if ( $is_linked ) {
		$extra['data-gaffr-follows']  = $post_id . '/' . $liveblog_id;
		$extra['data-gaffr-sentence'] = $sentence;
		if ( $match['until'] ) {
			$extra['data-gaffr-until'] = $match['until'];
			$extra['data-gaffr-late']  = $match['late'];
		}
		if ( $match['typed'] ) {
			$extra['data-gaffr-typed'] = implode( ' ', gaffr_prepared_fields( $match['typed'] ) );
		}
	}

	$fit = gaffr_get_scoreboard_fit( array( $home, $away ), $score['home'] . $score['away'], $has_score ? '' : $versus );
	if ( $fit ) {
		$extra['data-gaffr-fit'] = $fit;
	}

	return sprintf(
		'<div %1$s>%2$s<div class="gaffr-scoreboard__board">%3$s<div class="gaffr-scoreboard__middle">%4$s</div>%5$s</div>%6$s%7$s</div>',
		get_block_wrapper_attributes( $extra ),
		gaffr_element( 'p', 'gaffr-scoreboard__competition', $competition ),
		$side( 'home', $home ),
		$middle,
		$side( 'away', $away ),
		$details,
		gaffr_element( 'p', 'gaffr-scoreboard__venue', $venue )
	);
}
