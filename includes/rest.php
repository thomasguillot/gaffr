<?php
/**
 * REST routes for live blogs, under gaffr/v1.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Register the routes.
 */
function gaffr_register_routes() {
	$base   = '/liveblogs/(?P<post>\d+)/(?P<liveblog>[a-z0-9-]{8,64})';
	$target = array_fill_keys( array( 'post', 'liveblog', 'entry' ), array( 'validate_callback' => 'gaffr_rest_matches_url' ) );
	$since  = array(
		'type'        => 'integer',
		'minimum'     => 0,
		'description' => __( 'Only return what changed since this cursor.', 'gaffr' ),
	);
	$entry  = $target + array(
		'minute'    => array( 'type' => 'string' ),
		'kind'      => array( 'type' => 'string' ),
		'content'   => array( 'type' => 'string' ),
		'image'     => array(
			'type'    => 'integer',
			'minimum' => 0,
		),
		'pinned'    => array( 'type' => 'boolean' ),
		'team'      => array(
			'type' => 'string',
			'enum' => array( '', 'home', 'away' ),
		),
		'player'    => array( 'type' => 'string' ),
		'playerOff' => array( 'type' => 'string' ),
		'value'     => array( 'type' => 'string' ),
		'date'      => array(
			'type'        => 'integer',
			'minimum'     => 1,
			'description' => __( 'When the entry was published, as a Unix timestamp. Sets its place.', 'gaffr' ),
		),
	);

	register_rest_route(
		'gaffr/v1',
		$base . '/updates',
		array(
			'methods'             => WP_REST_Server::READABLE,
			'callback'            => 'gaffr_rest_get_updates',
			'permission_callback' => 'gaffr_rest_can_read',
			'args'                => $target + array(
				'since'    => $since,
				'time'     => array(
					'type'    => 'string',
					'enum'    => array( 'label', 'clock' ),
					'default' => 'label',
				),
				'kinds'    => array(
					'type'    => 'boolean',
					'default' => true,
				),
				'timeline' => array(
					'type'        => 'boolean',
					'default'     => false,
					'description' => __( 'Whether to include the events of timelines that follow the live blog.', 'gaffr' ),
				),
			),
		)
	);

	register_rest_route(
		'gaffr/v1',
		$base,
		array(
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'gaffr_rest_get_liveblog',
				'permission_callback' => 'gaffr_rest_can_edit',
				'args'                => $target + array(
					'since'   => $since,
					'pinned'  => array(
						'type'        => 'boolean',
						'default'     => false,
						'description' => __( 'Only return pinned entries, in the order of play.', 'gaffr' ),
					),
					'counted' => array(
						'type'        => 'boolean',
						'default'     => false,
						'description' => __( 'Whether to include the minute, score and scorers counted from the entries, the goals and cards of players, and the blocks of other plugins that follow.', 'gaffr' ),
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => 'gaffr_rest_update_liveblog',
				'permission_callback' => 'gaffr_rest_can_edit',
				'args'                => $target + array(
					'status'   => array(
						'type' => 'string',
						'enum' => array_keys( gaffr_get_statuses() ),
					),
					'labels'   => array(
						'type'                 => 'object',
						'additionalProperties' => array( 'type' => 'string' ),
					),
					'score'    => gaffr_rest_score_schema(),
					'follower' => array(
						'type'        => 'object',
						'description' => __( 'What a block of another plugin that follows the live blog shows from now on.', 'gaffr' ),
						'properties'  => array(
							'name'       => array(
								'type'     => 'string',
								'required' => true,
							),
							'attributes' => array( 'type' => 'object' ),
							'version'    => array( 'type' => array( 'string', 'null' ) ),
							'asOf'       => array(
								'type'     => 'array',
								'items'    => array( 'type' => 'integer' ),
								'minItems' => 2,
								'maxItems' => 2,
							),
							'answer'     => array(
								'type'        => 'string',
								'enum'        => array( '', 'update', 'keep' ),
								'description' => __( 'In place of attributes: get what the block in the post needs after the end. "update" and "keep" say what to do with a corrected entry.', 'gaffr' ),
							),
						),
					),
					'count'    => array(
						'type'        => 'object',
						'description' => __( 'The lap, or what else the live blog counts, without an entry. With the number that it was counted from, it is left alone when somebody else has changed it.', 'gaffr' ),
						'properties'  => array(
							'number' => array(
								'type'     => 'integer',
								'minimum'  => 1,
								'maximum'  => 9999,
								'required' => true,
							),
							'from'   => array( 'type' => array( 'integer', 'null' ) ),
						),
					),
				),
			),
		)
	);

	register_rest_route(
		'gaffr/v1',
		$base . '/entries',
		array(
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'gaffr_rest_create_entry',
				'permission_callback' => 'gaffr_rest_can_edit',
				'args'                => $entry,
			),
			array(
				'methods'             => WP_REST_Server::READABLE,
				'callback'            => 'gaffr_rest_get_deleted_entries',
				'permission_callback' => 'gaffr_rest_can_edit',
				'args'                => $target + array(
					'deleted' => array(
						'type'        => 'boolean',
						'enum'        => array( true ),
						'required'    => true,
						'description' => __( 'Return the entries that were deleted last, which can be restored.', 'gaffr' ),
					),
				),
			),
		)
	);

	register_rest_route(
		'gaffr/v1',
		$base . '/entries/(?P<entry>\d+)',
		array(
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => 'gaffr_rest_update_entry',
				'permission_callback' => 'gaffr_rest_can_edit',
				'args'                => array_merge(
					$entry,
					array(
						'version' => array(
							'type'        => 'string',
							'description' => __( 'The version being edited. The request fails when someone else has changed the entry since.', 'gaffr' ),
						),
					)
				),
			),
			array(
				'methods'             => WP_REST_Server::DELETABLE,
				'callback'            => 'gaffr_rest_delete_entry',
				'permission_callback' => 'gaffr_rest_can_edit',
				'args'                => $target,
			),
		)
	);

	register_rest_route(
		'gaffr/v1',
		$base . '/entries/(?P<entry>\d+)/restore',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'gaffr_rest_restore_entry',
			'permission_callback' => 'gaffr_rest_can_edit',
			'args'                => $target,
		)
	);
}
add_action( 'rest_api_init', 'gaffr_register_routes' );

/**
 * Refuse a query or body parameter that replaces a part of the URL.
 *
 * WordPress gives those precedence, so a URL could answer with another live
 * blog, and an ID could skip the format the route asks for.
 *
 * @param mixed           $value   Value.
 * @param WP_REST_Request $request Request.
 * @param string          $key     Parameter name.
 * @return bool
 */
function gaffr_rest_matches_url( $value, $request, $key ) {
	$url = $request->get_url_params();
	return is_scalar( $value ) && isset( $url[ $key ] ) && (string) $value === $url[ $key ];
}

/**
 * Check that nothing but the URL can have shaped the answer to a request.
 *
 * Shared caches store an answer under its URL. WordPress also takes parameters
 * from the body of a GET, and the method from a header, so anyone could put an
 * answer of their own in front of every reader.
 *
 * @param WP_REST_Request $request Request.
 * @return bool
 */
function gaffr_rest_is_plain_get( $request ) {
	return isset( $_SERVER['REQUEST_METHOD'] )
		&& 'GET' === $_SERVER['REQUEST_METHOD']
		&& 'GET' === $request->get_method()
		&& null === $request->get_header( 'x_http_method_override' )
		&& '' === (string) $request->get_body();
}

/**
 * Keep errors out of caches, because a post that is not public now may be in a
 * minute, and answers to anything but a plain GET.
 *
 * @param WP_REST_Response $response Response.
 * @param WP_REST_Server   $server   Server.
 * @param WP_REST_Request  $request  Request.
 * @return WP_REST_Response
 */
function gaffr_rest_do_not_cache_errors( $response, $server, $request ) {
	// Routes match without regard to case.
	if ( 0 === stripos( $request->get_route(), '/gaffr/v1/' ) && ( $response->is_error() || ! gaffr_rest_is_plain_get( $request ) ) ) {
		$response->header( 'Cache-Control', 'no-store' );
	}
	return $response;
}
add_filter( 'rest_post_dispatch', 'gaffr_rest_do_not_cache_errors', 10, 3 );

/**
 * Allow every origin to read the updates route, instead of the one that asks.
 *
 * WordPress repeats the Origin header in its answer. A cache that ignores Vary
 * would give one site's answer to another, whose browsers then refuse it.
 *
 * @param bool             $served   Whether the request was served already.
 * @param WP_HTTP_Response $response Response.
 * @param WP_REST_Request  $request  Request.
 * @param WP_REST_Server   $server   Server.
 * @return bool
 */
function gaffr_rest_allow_every_origin( $served, $response, $request, $server ) {
	if ( preg_match( '#^/gaffr/v1/.+/updates/?$#i', $request->get_route() ) && ! is_user_logged_in() ) {
		$server->send_header( 'Access-Control-Allow-Origin', '*' );
		$server->remove_header( 'Access-Control-Allow-Credentials' );
	}
	return $served;
}
add_filter( 'rest_pre_serve_request', 'gaffr_rest_allow_every_origin', 20, 4 );

/**
 * Get the schema of a score.
 *
 * @return array
 */
function gaffr_rest_score_schema() {
	$text = array( 'type' => 'string' );
	$rows = array(
		'type'  => 'array',
		'items' => array(
			'type'       => 'object',
			'properties' => array( 'text' => $text ),
		),
	);
	return array(
		'type'                 => 'object',
		'additionalProperties' => false,
		'properties'           => array(
			'homeScore'   => $text,
			'awayScore'   => $text,
			'status'      => $text,
			'homeScorers' => $rows,
			'awayScorers' => $rows,
		),
	);
}

/**
 * Allow reading updates when the live blog is public. Drafts, private and
 * password-protected posts look the same as posts that do not exist.
 *
 * @param WP_REST_Request $request Request.
 * @return true|WP_Error
 */
function gaffr_rest_can_read( $request ) {
	if ( gaffr_is_liveblog_public( (int) $request['post'], $request['liveblog'] ) ) {
		return true;
	}
	return new WP_Error( 'gaffr_liveblog_not_found', __( 'This live blog does not exist.', 'gaffr' ), array( 'status' => 404 ) );
}

/**
 * Allow editing a live blog to people who can edit the post that contains it.
 *
 * @param WP_REST_Request $request Request.
 * @return true|WP_Error
 */
function gaffr_rest_can_edit( $request ) {
	$post = get_post( (int) $request['post'] );
	// Routes match without regard to case, and an ID in capitals is not a live blog's.
	if ( $post && gaffr_is_liveblog_id( $request['liveblog'] ) && ! in_array( $post->post_type, array( 'gaffr_entry', 'gaffr_match', 'gaffr_competition', 'revision', 'attachment' ), true ) && current_user_can( 'edit_post', $post->ID ) ) {
		return true;
	}
	return new WP_Error( 'gaffr_forbidden', __( 'You are not allowed to edit this live blog.', 'gaffr' ), array( 'status' => rest_authorization_required_code() ) );
}

/**
 * Answer a reader's page.
 *
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response
 */
function gaffr_rest_get_updates( $request ) {
	// Not $request['time'], which a body would win.
	$params = $request->get_query_params() + $request->get_default_params();
	$since  = isset( $params['since'] ) ? min( (int) $params['since'], time() ) : null;
	$answer = gaffr_get_updates(
		(int) $request['post'],
		$request['liveblog'],
		array(
			'time'     => $params['time'],
			'kinds'    => $params['kinds'],
			'timeline' => $params['timeline'],
		),
		$since
	);

	return gaffr_rest_answer_reader( gaffr_add_competitions( $answer, (string) get_post_field( 'post_content', (int) $request['post'] ) ), $request );
}

/**
 * Send an answer to a reader's page, or say that it already has it.
 *
 * @param array           $answer  See gaffr_get_updates().
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response
 */
function gaffr_rest_answer_reader( $answer, $request ) {
	// Servers that compress add a suffix or a prefix to the tag.
	$is_known = false !== strpos( (string) $request->get_header( 'if_none_match' ), $answer['etag'] );
	$response = new WP_REST_Response( $is_known ? null : $answer['data'], $is_known ? 304 : 200 );
	$response->header( 'ETag', '"' . $answer['etag'] . '"' );
	$response->header( 'Cache-Control', gaffr_updates_cache_control( $answer['is_stale'] ) );
	return $response;
}

/**
 * Get the Cache-Control header of an answer to a reader's page.
 *
 * @param bool $is_stale Whether a newer answer is being made.
 * @return string
 */
function gaffr_updates_cache_control( $is_stale ) {
	// Pages ask without cookies. A filter can answer someone who is logged in
	// differently, and that is not for everyone.
	if ( is_user_logged_in() ) {
		return 'private, no-store';
	}
	if ( $is_stale ) {
		return 'public, max-age=0, s-maxage=1';
	}

	/**
	 * Filters how many seconds a shared cache may keep an answer to readers'
	 * pages. New entries can take this much longer to arrive.
	 *
	 * @param int $seconds Seconds.
	 */
	$shared = max( 1, (int) apply_filters( 'gaffr_updates_max_age', 10 ) );

	/**
	 * Filters how many seconds longer a shared cache may use an answer while the
	 * site fails. A post that was unpublished just before stays readable as long.
	 *
	 * @param int $seconds Seconds.
	 */
	$on_error = max( 0, (int) apply_filters( 'gaffr_updates_stale_if_error', 60 ) );

	// Browsers always ask, and mostly get a 304. No stale-while-revalidate, which
	// they follow too: a reader who returns to the page would see an old answer.
	return 'public, max-age=0, s-maxage=' . $shared . ', stale-if-error=' . $on_error;
}

/**
 * Make an answer for readers' pages.
 *
 * Without a cursor it holds the latest changes, so that all readers can ask for
 * the same URL. A page whose cursor is below "from" has missed more than that,
 * and asks again with its cursor.
 *
 * @param int      $post_id     ID of the post that contains the block.
 * @param string   $liveblog_id Live blog ID.
 * @param int      $revision    See gaffr_get_revision().
 * @param array    $options {
 *     How to print it.
 *
 *     @type string $time     See gaffr_render_entry().
 *     @type bool   $kinds    See gaffr_render_entry().
 *     @type bool   $timeline Whether to include the events of timelines that follow.
 * }
 * @param int|null $since       Cursor, 0 for every entry, or null for the latest changes.
 * @return array
 */
function gaffr_build_updates( $post_id, $liveblog_id, $revision, $options, $since = null ) {
	$state              = gaffr_get_state( $post_id, $liveblog_id );
	$options['labels']  = $state['labels'];
	$content            = (string) get_post_field( 'post_content', $post_id );
	$options['teams']   = gaffr_get_team_names( $content, $liveblog_id );
	$options['content'] = $content;

	$changed = gaffr_get_entries(
		$post_id,
		$liveblog_id,
		array( 'order' => 'asc' ) + ( null === $since ? array( 'latest' => GAFFR_LATEST_CHANGES + 1 ) : array( 'since' => $since ) )
	);

	$from = 0;
	if ( null === $since && count( $changed ) > GAFFR_LATEST_CHANGES ) {
		// More may have changed in the same second as the first one left out.
		$oldest  = min( array_column( $changed, 'modified' ) );
		$from    = $oldest + 1 + GAFFR_CURSOR_OVERLAP;
		$changed = array_filter(
			$changed,
			static function ( $entry ) use ( $oldest ) {
				return $entry['modified'] > $oldest;
			}
		);
	}

	$cursor  = max( (int) $since, (int) $state['modified'] );
	$updated = 0;
	$entries = array();
	$deleted = array();
	$changed = gaffr_add_dependent_entries( $changed, $post_id, $liveblog_id );
	foreach ( gaffr_add_match_facts( $changed, $post_id, $liveblog_id, $content ) as $entry ) {
		$cursor = max( $cursor, $entry['modified'] );
		if ( $entry['deleted'] ) {
			$deleted[] = $entry['id'];
			continue;
		}
		$updated   = max( $updated, $entry['modified'] );
		$entries[] = array(
			'id'      => $entry['id'],
			'date'    => $entry['date'],
			'version' => gaffr_get_shown_version( $entry ),
			'html'    => gaffr_render_entry( $entry, $options ),
		);
	}

	$match = gaffr_get_match( $post_id, $liveblog_id );
	$data  = array(
		'revision'    => $revision,
		'status'      => $state['status'],
		'statusLabel' => gaffr_get_statuses()[ $state['status'] ],
		'from'        => $from,
		'cursor'      => $cursor,
		'updated'     => $updated,
		'entries'     => $entries,
		'deleted'     => $deleted,
		// Read after the latest changes: one published in between is then listed
		// here but missing above, and the page asks again instead of losing it.
		'ids'         => gaffr_get_entry_ids( $post_id, $liveblog_id ),
		'labels'      => (object) gaffr_kind_labels( $state['labels'], array_column( gaffr_get_entries( $post_id, $liveblog_id ), 'kind' ) ),
		'keyEvents'   => gaffr_render_key_events( $post_id, $liveblog_id, $options ),
		'state'       => $match['state'],
		'calledOff'   => $match['called_off'],
		'score'       => gaffr_prepare_score( $match['score'], $match['state'] ) + array(
			'edited' => gaffr_prepared_fields( $match['edited'] ),
			'until'  => $match['until'],
			'late'   => $match['late'],
		),
	);
	if ( $options['timeline'] ) {
		$data['timeline'] = gaffr_render_timeline_events( gaffr_get_timeline_events( $post_id, $liveblog_id, $content ), $state['labels'] );
	}
	// Decided by the post and not by the page, so that the URL stays the same.
	$lineups = gaffr_get_lineup_updates( $post_id, $liveblog_id );
	if ( null !== $lineups ) {
		$data['lineups'] = (object) $lineups;
	}
	$followers = gaffr_render_followers( $post_id, $liveblog_id, $content );
	if ( $followers ) {
		$data['blocks'] = $followers;
	}
	return $data;
}

/**
 * Return a live blog for the editor.
 *
 * @param WP_REST_Request $request Request.
 * @return array
 */
function gaffr_rest_get_liveblog( $request ) {
	$post_id     = (int) $request['post'];
	$liveblog_id = $request['liveblog'];
	$state       = gaffr_get_state( $post_id, $liveblog_id );
	$since       = min( (int) $request['since'], time() );
	$cursor      = max( $since, (int) $state['modified'] );
	$entries     = array();
	$deleted     = array();

	$changed = $request['pinned']
		? gaffr_get_key_entries( $post_id, $liveblog_id )
		: gaffr_get_entries( $post_id, $liveblog_id, array( 'since' => $since ) );
	if ( ! $request['pinned'] ) {
		$changed = gaffr_add_dependent_entries( $changed, $post_id, $liveblog_id );
	}
	foreach ( gaffr_add_match_facts( $changed, $post_id, $liveblog_id, (string) get_post_field( 'post_content', $post_id ) ) as $entry ) {
		$cursor = max( $cursor, $entry['modified'] );
		if ( $entry['deleted'] ) {
			$deleted[] = $entry['id'];
		} else {
			$entries[] = gaffr_rest_editor_entry( $entry, $state['labels'] );
		}
	}

	$data  = array(
		'status'  => $state['status'],
		'time'    => time(),
		'labels'  => (object) $state['labels'],
		'cursor'  => $cursor,
		'entries' => $entries,
		'deleted' => $deleted,
		'ids'     => gaffr_get_entry_ids( $post_id, $liveblog_id ),
		'score'   => gaffr_get_score( $post_id, $liveblog_id ),
	);
	$data += gaffr_rest_count( $post_id, $liveblog_id );
	if ( $request['counted'] ) {
		$data['counted']   = gaffr_call_off_match( gaffr_get_counted_match( $post_id, $liveblog_id ), $post_id, $liveblog_id );
		$data['players']   = gaffr_get_player_events( $post_id, $liveblog_id );
		$data['followers'] = (object) gaffr_get_follower_states( $post_id, $liveblog_id );
	}
	return $data;
}

/**
 * Get what a live blog counts, for the editor.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @return array "count", or nothing for a live blog with minutes.
 */
function gaffr_rest_count( $post_id, $liveblog_id ) {
	$count = gaffr_get_count( $post_id, $liveblog_id );
	return $count ? array( 'count' => array_intersect_key( $count, array_flip( array( 'number', 'since', 'until' ) ) ) ) : array();
}

/**
 * Add what the editor needs to an entry.
 *
 * @param array    $entry  Entry. See gaffr_prepare_entry().
 * @param string[] $labels Replacement kind labels.
 * @return array
 */
function gaffr_rest_editor_entry( $entry, $labels = array() ) {
	$entry['content']  = gaffr_kses_entry( $entry['content'] );
	$entry['label']    = gaffr_get_time_label( $entry );
	$entry['clock']    = gaffr_get_time_label( $entry, 'clock' );
	$entry['mark']     = gaffr_get_player_event( $entry );
	$entry['marks']    = gaffr_get_entry_player_events( $entry );
	$entry['who']      = gaffr_get_entry_who( $entry );
	$entry['shown']    = gaffr_get_shown_kind( $entry );
	$entry['short']    = gaffr_get_short_form( $entry, $labels );
	$entry['summary']  = '' === $entry['content'] ? gaffr_describe_players( $entry ) : '';
	$entry['player']   = gaffr_get_player_label( $entry );
	$entry['imageUrl'] = $entry['image'] ? (string) wp_get_attachment_image_url( $entry['image'], 'large' ) : '';
	$entry['imageAlt'] = $entry['image'] ? (string) get_post_meta( $entry['image'], '_wp_attachment_image_alt', true ) : '';
	return $entry;
}

/**
 * Prepare one published entry for the editor.
 *
 * @param array           $entry   Entry. See gaffr_prepare_entry().
 * @param WP_REST_Request $request Request.
 * @return array
 */
function gaffr_rest_saved_entry( $entry, $request ) {
	$post_id = (int) $request['post'];
	$content = (string) get_post_field( 'post_content', $post_id );
	$labels  = gaffr_get_state( $post_id, $request['liveblog'] )['labels'];
	return gaffr_rest_editor_entry( gaffr_add_match_facts( array( $entry ), $post_id, $request['liveblog'], $content )[0], $labels );
}

/**
 * Change a live blog's status or kind labels.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function gaffr_rest_update_liveblog( $request ) {
	$post_id     = (int) $request['post'];
	$liveblog_id = $request['liveblog'];
	if ( isset( $request['follower'] ) ) {
		$follower = $request['follower'];
		$saved    = isset( $follower['answer'] )
			? gaffr_remember_final( $post_id, $liveblog_id, $follower['name'], $follower['answer'] )
			: gaffr_update_follower( $post_id, $liveblog_id, $follower['name'], (array) ( $follower['attributes'] ?? array() ), $follower['version'] ?? null, $follower['asOf'] ?? null );
		if ( is_wp_error( $saved ) ) {
			return $saved;
		}
	}
	if ( isset( $request['count'] ) ) {
		$counted = gaffr_update_count( $post_id, $liveblog_id, (int) $request['count']['number'], $request['count']['from'] ?? null );
		if ( is_wp_error( $counted ) ) {
			return $counted;
		}
	}
	$changes = array_intersect_key( $request->get_params(), array_flip( array( 'status', 'labels' ) ) );
	$state   = $changes ? gaffr_update_state( $post_id, $liveblog_id, $changes ) : gaffr_get_state( $post_id, $liveblog_id );
	$score   = isset( $request['score'] ) ? gaffr_update_score( $post_id, $liveblog_id, $request['score'] ) : gaffr_get_score( $post_id, $liveblog_id );
	return array(
		'status' => $state['status'],
		'labels' => (object) $state['labels'],
		'score'  => $score,
	) + ( isset( $saved ) && is_array( $saved ) ? array( 'final' => $saved ) : array() ) + gaffr_rest_count( $post_id, $liveblog_id ) + ( isset( $follower ) ? array( 'followers' => (object) gaffr_get_follower_states( $post_id, $liveblog_id ) ) : array() );
}

/**
 * Read an entry's fields from a request.
 *
 * @param WP_REST_Request $request       Request.
 * @param int             $current_image Image the entry already has. Sending it again
 *                                       needs no access to it, or a deleted image
 *                                       would block every edit.
 * @return array|WP_Error
 */
function gaffr_rest_entry_data( $request, $current_image = 0 ) {
	$data = array_intersect_key( $request->get_params(), array_flip( array( 'minute', 'kind', 'content', 'image', 'pinned', 'team', 'player', 'playerOff', 'value', 'date' ) ) );
	if ( isset( $data['image'] ) && (int) $data['image'] === $current_image ) {
		unset( $data['image'] );
	}
	if ( ! empty( $data['image'] ) && ! current_user_can( 'read_post', $data['image'] ) ) {
		return new WP_Error( 'gaffr_forbidden_image', __( 'You are not allowed to use this image.', 'gaffr' ), array( 'status' => 403 ) );
	}
	return $data;
}

/**
 * Return the entries that were deleted last.
 *
 * @param WP_REST_Request $request Request.
 * @return array[] Latest first.
 */
function gaffr_rest_get_deleted_entries( $request ) {
	$entries = gaffr_query_entries( (int) $request['post'], $request['liveblog'], array( 'deleted' => 20 ) );
	usort( $entries, static fn( $a, $b ) => array( $b['modified'], $b['id'] ) <=> array( $a['modified'], $a['id'] ) );
	return array_map( static fn( $entry ) => gaffr_rest_editor_entry( $entry ), $entries );
}

/**
 * Publish an entry.
 *
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response|WP_Error
 */
function gaffr_rest_create_entry( $request ) {
	$data = gaffr_rest_entry_data( $request );
	if ( is_wp_error( $data ) ) {
		return $data;
	}
	$entry = gaffr_save_entry( (int) $request['post'], $request['liveblog'], $data );
	if ( is_wp_error( $entry ) ) {
		return $entry;
	}
	return new WP_REST_Response( gaffr_rest_saved_entry( $entry, $request ), 201 );
}

/**
 * Edit, pin or unpin an entry.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function gaffr_rest_update_entry( $request ) {
	$post_id  = (int) $request['post'];
	$entry_id = (int) $request['entry'];
	$post     = gaffr_get_entry_post( $post_id, $request['liveblog'], $entry_id );
	if ( ! $post || 'publish' !== $post->post_status ) {
		return new WP_Error( 'gaffr_entry_not_found', __( 'This entry does not exist.', 'gaffr' ), array( 'status' => 404 ) );
	}

	$current = gaffr_prepare_entry( $post );
	if ( isset( $request['version'] ) && $request['version'] !== $current['version'] ) {
		return new WP_Error(
			'gaffr_entry_changed',
			__( 'Someone else changed this entry while you were editing it.', 'gaffr' ),
			array(
				'status' => 409,
				'entry'  => gaffr_rest_saved_entry( $current, $request ),
			)
		);
	}

	$data = gaffr_rest_entry_data( $request, $current['image'] );
	if ( is_wp_error( $data ) ) {
		return $data;
	}
	$entry = gaffr_save_entry( $post_id, $request['liveblog'], $data, $entry_id );
	return is_wp_error( $entry ) ? $entry : gaffr_rest_saved_entry( $entry, $request );
}

/**
 * Delete an entry.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function gaffr_rest_delete_entry( $request ) {
	$entry = gaffr_set_entry_deleted( (int) $request['post'], $request['liveblog'], (int) $request['entry'], true );
	return is_wp_error( $entry ) ? $entry : gaffr_rest_editor_entry( $entry );
}

/**
 * Bring a deleted entry back.
 *
 * @param WP_REST_Request $request Request.
 * @return array|WP_Error
 */
function gaffr_rest_restore_entry( $request ) {
	$entry = gaffr_set_entry_deleted( (int) $request['post'], $request['liveblog'], (int) $request['entry'], false );
	return is_wp_error( $entry ) ? $entry : gaffr_rest_saved_entry( $entry, $request );
}
