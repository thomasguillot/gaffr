<?php
/**
 * REST routes for competitions, under gaffr/v1.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Register the routes.
 */
function gaffr_register_competition_routes() {
	$base    = '/competitions/(?P<competition>\d+)';
	$target  = array_fill_keys( array( 'competition', 'match', 'round' ), array( 'validate_callback' => 'gaffr_rest_matches_url' ) );
	$numbers = array(
		'type'                 => 'object',
		'additionalProperties' => array(
			'type'    => 'integer',
			'minimum' => 0,
			'maximum' => 999,
		),
	);
	$steps   = array(
		'type'                 => 'object',
		'additionalProperties' => array(
			'type'    => 'integer',
			'minimum' => -99,
			'maximum' => 99,
		),
	);
	$status  = array(
		'type' => 'string',
		'enum' => array_merge( array( '' ), array_keys( gaffr_get_match_statuses() ) ),
	);
	$team    = array(
		'type'      => 'string',
		'pattern'   => '^[a-z0-9-]*$',
		'maxLength' => 40,
	);
	$kickoff = array(
		'type'        => 'integer',
		'minimum'     => 0,
		'maximum'     => 4102444800,
		'description' => __( 'Kickoff, as a Unix timestamp.', 'gaffr' ),
	);

	register_rest_route(
		'gaffr/v1',
		'/competitions',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'gaffr_rest_get_competitions',
			'permission_callback' => 'gaffr_rest_can_see_competitions',
		)
	);
	register_rest_route(
		'gaffr/v1',
		$base . '/updates',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'gaffr_rest_get_competition_updates',
			'permission_callback' => 'gaffr_rest_can_read_competition',
			'args'                => $target,
		)
	);
	register_rest_route(
		'gaffr/v1',
		$base,
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'gaffr_rest_get_competition',
			'permission_callback' => 'gaffr_rest_can_see_competition',
			'args'                => $target + array(
				'number'   => array(
					'type'        => 'integer',
					'minimum'     => 0,
					'default'     => 0,
					'description' => __( 'Number of the round to return. The current one by default.', 'gaffr' ),
				),
				'home'     => $team,
				'away'     => $team,
				'kickoff'  => $kickoff,
				'liveblog' => array(
					'type'        => 'string',
					'pattern'     => '^\d+/[a-z0-9-]{8,64}$',
					'description' => __( 'Post ID and live blog ID, to look for its match with the teams in "home" and "away".', 'gaffr' ),
				),
			),
		)
	);
	register_rest_route(
		'gaffr/v1',
		$base . '/matches',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'gaffr_rest_create_match',
			'permission_callback' => 'gaffr_rest_can_edit_competition',
			'args'                => $target + array(
				'home'    => $team + array( 'required' => true ),
				'away'    => $team + array( 'required' => true ),
				'kickoff' => $kickoff + array( 'required' => true ),
				'number'  => array(
					'type'        => 'integer',
					'minimum'     => 0,
					'maximum'     => 9999,
					'default'     => 0,
					'description' => __( 'Number of the round. By default it follows from the kickoff.', 'gaffr' ),
				),
			),
		)
	);
	register_rest_route(
		'gaffr/v1',
		$base . '/matches/(?P<match>\d+)',
		array(
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => 'gaffr_rest_update_match',
				'permission_callback' => 'gaffr_rest_can_edit_competition',
				'args'                => $target + array(
					'status'  => array( 'description' => __( 'New status. An empty one follows the live blog again.', 'gaffr' ) ) + $status,
					'kickoff' => $kickoff,
					'number'  => array(
						'type'        => 'integer',
						'minimum'     => 1,
						'maximum'     => 9999,
						'description' => __( 'Number of the round.', 'gaffr' ),
					),
					'counts'  => array(
						'type'        => 'boolean',
						'description' => __( 'Whether the score counts although the match was abandoned.', 'gaffr' ),
					),
					'note'    => array(
						'type'      => 'string',
						'maxLength' => 200,
					),
					'home'    => array( 'description' => __( 'New numbers of the home team, such as the "score".', 'gaffr' ) ) + $numbers,
					'away'    => array( 'description' => __( 'New numbers of the away team.', 'gaffr' ) ) + $numbers,
					'add'     => array(
						'type'                 => 'object',
						'additionalProperties' => false,
						'description'          => __( 'How many to add to the numbers of "home" and "away".', 'gaffr' ),
						'properties'           => array(
							'home' => $steps,
							'away' => $steps,
						),
					),
					'seen'    => array(
						'type'                 => 'object',
						'additionalProperties' => false,
						'description'          => __( 'What the change is based on. The request fails when somebody else has changed it since.', 'gaffr' ),
						'properties'           => array(
							'status' => $status,
							'home'   => $numbers,
							'away'   => $numbers,
						),
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => 'gaffr_rest_delete_match',
				'permission_callback' => 'gaffr_rest_can_edit_competition',
				'args'                => $target,
			),
		)
	);
	register_rest_route(
		'gaffr/v1',
		$base . '/matches/(?P<match>\d+)/restore',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'gaffr_rest_restore_match',
			'permission_callback' => 'gaffr_rest_can_edit_competition',
			'args'                => $target,
		)
	);
	register_rest_route(
		'gaffr/v1',
		$base . '/rounds/(?P<round>\d{1,4})',
		array(
			'methods'             => WP_REST_Server::EDITABLE,
			'callback'            => 'gaffr_rest_rename_round',
			'permission_callback' => 'gaffr_rest_can_edit_competition',
			'args'                => $target + array(
				'name' => array(
					'type'      => 'string',
					'required'  => true,
					'maxLength' => 60,
				),
			),
		)
	);
}
add_action( 'rest_api_init', 'gaffr_register_competition_routes' );

/**
 * Allow the list of competitions to people who can write posts.
 *
 * @return true|WP_Error
 */
function gaffr_rest_can_see_competitions() {
	return current_user_can( 'edit_posts' ) ? true : new WP_Error( 'gaffr_forbidden', __( 'You are not allowed to see competitions.', 'gaffr' ), array( 'status' => rest_authorization_required_code() ) );
}

/**
 * Allow a competition to people who can write posts, when it is published, and otherwise
 * only to those who may edit it.
 *
 * @param WP_REST_Request $request Request.
 * @return true|WP_Error
 */
function gaffr_rest_can_see_competition( $request ) {
	$id = (int) $request['competition'];
	if ( current_user_can( 'edit_posts' ) && gaffr_get_competition( $id ) && ( gaffr_is_competition_public( $id ) || current_user_can( 'edit_post', $id ) ) ) {
		return true;
	}
	return new WP_Error( 'gaffr_forbidden', __( 'You are not allowed to see this competition.', 'gaffr' ), array( 'status' => rest_authorization_required_code() ) );
}

/**
 * Allow a competition to everyone when it is public. Others look as if they did not exist.
 *
 * @param WP_REST_Request $request Request.
 * @return true|WP_Error
 */
function gaffr_rest_can_read_competition( $request ) {
	return gaffr_is_competition_public( (int) $request['competition'] ) ? true : new WP_Error( 'gaffr_competition_not_found', __( 'This competition does not exist.', 'gaffr' ), array( 'status' => 404 ) );
}

/**
 * Allow changes to people who may edit the competition: those who can edit the posts of
 * others.
 *
 * @param WP_REST_Request $request Request.
 * @return true|WP_Error
 */
function gaffr_rest_can_edit_competition( $request ) {
	$id = (int) $request['competition'];
	if ( 'gaffr_competition' === get_post_type( $id ) && current_user_can( 'edit_post', $id ) ) {
		return true;
	}
	return new WP_Error( 'gaffr_forbidden', __( 'You are not allowed to edit this competition.', 'gaffr' ), array( 'status' => rest_authorization_required_code() ) );
}

/**
 * List the competitions.
 *
 * @return array[] "id", "title", "sport", "teams" with an "id", a "name" and a "crest",
 *                 "isPublic" and "canEdit".
 */
function gaffr_rest_get_competitions() {
	$list = array();
	foreach ( get_posts(
		array(
			'post_type'   => 'gaffr_competition',
			'post_status' => array( 'publish', 'draft', 'private', 'pending', 'future' ),
			'numberposts' => 100,
			'orderby'     => 'modified',
		)
	) as $post ) {
		$is_public = gaffr_is_competition_public( $post->ID );
		$can_edit  = current_user_can( 'edit_post', $post->ID );
		if ( $is_public || $can_edit ) {
			$competition = gaffr_get_competition( $post->ID );
			$list[]      = array(
				'id'       => $post->ID,
				'title'    => $competition['title'],
				'sport'    => $competition['sport'],
				'teams'    => array_map( static fn( $team ) => array_intersect_key( $team, array_flip( array( 'id', 'name', 'crest' ) ) ), $competition['teams'] ),
				'isPublic' => $is_public,
				'canEdit'  => $can_edit,
			);
		}
	}
	return $list;
}

/**
 * Answer a reader's page.
 *
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response
 */
function gaffr_rest_get_competition_updates( $request ) {
	return gaffr_rest_answer_reader( gaffr_get_competition_updates( (int) $request['competition'] ), $request );
}

/**
 * Prepare a match for the editor.
 *
 * @param array $competition See gaffr_get_competition().
 * @param array $matchup     Match. See gaffr_prepare_match().
 * @return array
 */
function gaffr_rest_prepare_match( $competition, $matchup ) {
	$rules = gaffr_get_table_rules( $competition['sport'] ) ?? gaffr_get_table_rules( 'soccer' );
	$feed  = gaffr_get_feeding_liveblog( $matchup );
	$over  = in_array( $matchup['status'], array( 'live', 'half-time' ), true ) && ! gaffr_is_match_on( $matchup, $rules, time() );
	return array_intersect_key( $matchup, array_flip( array( 'id', 'home', 'away', 'round', 'kickoff', 'asked', 'status', 'counts', 'note', 'numbers' ) ) ) + array(
		'title'       => gaffr_get_match_title( $competition, $matchup ),
		'roundName'   => gaffr_get_round_name( $competition, $matchup['round'] ),
		'time'        => wp_date( get_option( 'time_format' ), $matchup['kickoff'] ),
		'date'        => wp_date( get_option( 'date_format' ), $matchup['kickoff'] ),
		// For a field, which has no time zone of its own.
		'local'       => wp_date( 'Y-m-d\TH:i', $matchup['kickoff'] ),
		'liveblog'    => $feed ? $feed[0] . '/' . $feed[1] : '',
		'editUrl'     => $feed ? (string) get_edit_post_link( $feed[0], 'raw' ) : '',
		'isForgotten' => $over,
		'isAdded'     => gaffr_is_match_added( $competition, $matchup ),
	);
}

/**
 * Get the post whose live blog has a match, or had it last.
 *
 * @param array  $matchup  Match. See gaffr_prepare_match().
 * @param string $liveblog Post ID and live blog ID of the one that asks.
 * @return array|null "title", "url" and "canEdit". Null when this person may not see it.
 */
function gaffr_rest_find_other_post( $matchup, $liveblog ) {
	$feed    = gaffr_get_feeding_liveblog( $matchup );
	$others  = array_diff( array_keys( $matchup['former'] ), array( $liveblog ) );
	$post_id = $feed ? $feed[0] : (int) end( $others );
	if ( ! $post_id || ! get_post( $post_id ) || ( ! $feed && ! current_user_can( 'edit_post', $post_id ) ) ) {
		return null;
	}
	$title    = html_entity_decode( wp_strip_all_tags( get_the_title( $post_id ) ), ENT_QUOTES );
	$can_edit = current_user_can( 'edit_post', $post_id );
	return array(
		'title'   => '' === $title ? __( '(no title)', 'gaffr' ) : $title,
		'url'     => $can_edit ? (string) get_edit_post_link( $post_id, 'raw' ) : (string) get_permalink( $post_id ),
		'canEdit' => $can_edit,
	);
}

/**
 * Return a round of a competition for the editor.
 *
 * @param WP_REST_Request $request Request.
 * @return array
 */
function gaffr_rest_get_competition( $request ) {
	$id          = (int) $request['competition'];
	$competition = gaffr_get_competition( $id );
	$rules       = gaffr_get_table_rules( $competition['sport'] ) ?? gaffr_get_table_rules( 'soccer' );
	$matches     = gaffr_get_matches( $id );
	$groups      = gaffr_group_matches( $matches );
	$current     = gaffr_get_current_group( $groups, $rules, time() );
	$rounds      = array();
	foreach ( $matches as $matchup ) {
		$round              = $matchup['round'];
		$rounds[ $round ] ??= array(
			'number' => $round,
			'name'   => gaffr_get_round_name( $competition, $round ),
			'start'  => $matchup['kickoff'],
			'isOver' => true,
			'isOn'   => false,
		);

		$is_closed = in_array( $matchup['status'], array( 'full-time', 'abandoned', 'postponed' ), true ) || gaffr_get_match_end( $matchup, $rules ) <= time();

		$rounds[ $round ]['isOver'] = $rounds[ $round ]['isOver'] && $is_closed;
		$rounds[ $round ]['isOn']   = $rounds[ $round ]['isOn'] || ( ! $is_closed && $matchup['kickoff'] <= time() );
	}
	// Without the matches that were moved far away from their round.
	foreach ( array_reverse( $groups ) as $group ) {
		if ( ! $group['alone'] ) {
			$own                                = array_filter( $group['matches'], static fn( $matchup ) => $matchup['round'] === $group['round'] );
			$rounds[ $group['round'] ]['start'] = min( array_column( $own, 'kickoff' ) );
		}
	}
	// What a table has that somebody pastes now, and that is from before the round.
	foreach ( $rounds as $number => $round ) {
		$rounds[ $number ]['tableUntil'] = min( time(), $round['start'] - 1 );
	}
	$now   = null === $current ? 0 : $groups[ $current ]['round'];
	$shown = $request['number'] ? $request['number'] : $now;
	// Those of the round, also when they were moved, and those that were moved into it.
	$listed = array_filter( $matches, static fn( $matchup ) => $matchup['round'] === $shown );
	foreach ( $groups as $index => $group ) {
		if ( $group['round'] === $shown && ( $shown !== $now || $index === $current ) ) {
			$listed = array_merge( $listed, $group['matches'] );
		}
	}
	$listed = array_column( $listed, null, 'id' );
	usort( $listed, static fn( $a, $b ) => array( $a['kickoff'], $a['id'] ) <=> array( $b['kickoff'], $b['id'] ) );

	$data = array(
		'time'     => time(),
		'title'    => $competition['title'],
		'sport'    => $competition['sport'],
		'teams'    => array_map( static fn( $team ) => array_intersect_key( $team, array_flip( array( 'id', 'name', 'crest' ) ) ), $competition['teams'] ),
		'canEdit'  => current_user_can( 'edit_post', $id ),
		'isPublic' => gaffr_is_competition_public( $id ),
		'current'  => $now,
		'number'   => $shown,
		'round'    => $shown ? gaffr_get_round_name( $competition, $shown ) : '',
		'rounds'   => array_values( $rounds ),
		'today'    => ( new DateTimeImmutable( 'today', wp_timezone() ) )->getTimestamp(),
		'busy'     => array_values( array_unique( array_merge( array_column( $matches, 'home' ), array_column( $matches, 'away' ) ) ) ),
		'matches'  => array_map( static fn( $matchup ) => gaffr_rest_prepare_match( $competition, $matchup ), $listed ),
	);
	if ( $request['liveblog'] && $request['home'] && $request['away'] && current_user_can( 'edit_post', (int) $request['liveblog'] ) ) {
		$found         = gaffr_look_up_match(
			array(
				'competition' => $id,
				'home'        => $request['home'],
				'away'        => $request['away'],
				'kickoff'     => (int) $request['kickoff'],
			),
			$request['liveblog']
		);
		$data['found'] = array(
			'state' => $found['state'],
			'other' => 'taken' === $found['state'] ? gaffr_rest_find_other_post( $found['match'], $request['liveblog'] ) : null,
			'had'   => isset( $found['match']['former'][ $request['liveblog'] ] ),
			'match' => $found['match'] ? gaffr_rest_prepare_match( $competition, $found['match'] ) : null,
			'round' => 'add' === $found['state'] ? gaffr_get_round_name( $competition, gaffr_find_round( $competition, $matches, $request['home'], $request['away'], $found['kickoff'] ? $found['kickoff'] : time() ) ) : '',
			'local' => $found['kickoff'] ? wp_date( 'Y-m-d\TH:i', $found['kickoff'] ) : '',
		);
	}
	return $data;
}

/**
 * Answer with a match, or with the error and the match as it is now.
 *
 * @param int            $competition_id ID of the competition.
 * @param array|WP_Error $saved          Match.
 * @param int            $match_id       Match ID, for an error.
 * @return array|WP_Error
 */
function gaffr_rest_answer_match( $competition_id, $saved, $match_id = 0 ) {
	$competition = gaffr_get_competition( $competition_id );
	if ( is_wp_error( $saved ) ) {
		$now = $match_id ? gaffr_get_competition_match( $competition_id, $match_id ) : null;
		if ( $now ) {
			$saved->add_data( (array) $saved->get_error_data() + array( 'match' => gaffr_rest_prepare_match( $competition, $now ) ) );
		}
		return $saved;
	}
	return gaffr_rest_prepare_match( $competition, $saved );
}

/**
 * Add a match.
 *
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response|WP_Error
 */
function gaffr_rest_create_match( $request ) {
	$id    = (int) $request['competition'];
	$saved = gaffr_create_match(
		$id,
		array(
			'home'    => $request['home'],
			'away'    => $request['away'],
			'kickoff' => $request['kickoff'],
			'round'   => $request['number'],
		)
	);
	return is_wp_error( $saved ) ? $saved : new WP_REST_Response( gaffr_rest_answer_match( $id, $saved ), 201 );
}

/**
 * Change a match.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function gaffr_rest_update_match( $request ) {
	$changes = array_intersect_key( $request->get_params(), array_flip( array( 'status', 'kickoff', 'counts', 'note', 'home', 'away', 'add', 'seen' ) ) );
	if ( isset( $request['number'] ) ) {
		$changes['round'] = $request['number'];
	}
	$id = (int) $request['competition'];
	return gaffr_rest_answer_match( $id, gaffr_update_match( $id, (int) $request['match'], $changes ), (int) $request['match'] );
}

/**
 * Delete a match.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function gaffr_rest_delete_match( $request ) {
	$id = (int) $request['competition'];
	return gaffr_rest_answer_match( $id, gaffr_set_match_deleted( $id, (int) $request['match'], true ), (int) $request['match'] );
}

/**
 * Bring a deleted match back.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function gaffr_rest_restore_match( $request ) {
	$id = (int) $request['competition'];
	return gaffr_rest_answer_match( $id, gaffr_set_match_deleted( $id, (int) $request['match'], false ) );
}

/**
 * Rename a round.
 *
 * @param WP_REST_Request $request Request.
 * @return array "number" and "name".
 */
function gaffr_rest_rename_round( $request ) {
	$id     = (int) $request['competition'];
	$number = (int) $request['round'];
	gaffr_rename_round( $id, $number, $request['name'] );
	return array(
		'number' => $number,
		'name'   => gaffr_get_round_name( gaffr_get_competition( $id ), $number ),
	);
}
