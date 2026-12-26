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
		'default'     => 0,
		'description' => __( 'Only return what changed since this cursor.', 'gaffr' ),
	);
	$entry  = $target + array(
		'minute'  => array( 'type' => 'string' ),
		'kind'    => array( 'type' => 'string' ),
		'content' => array( 'type' => 'string' ),
		'image'   => array(
			'type'    => 'integer',
			'minimum' => 0,
		),
		'pinned'  => array( 'type' => 'boolean' ),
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
					'since'  => $since,
					'pinned' => array(
						'type'        => 'boolean',
						'default'     => false,
						'description' => __( 'Only return pinned entries.', 'gaffr' ),
					),
				),
			),
			array(
				'methods'             => WP_REST_Server::EDITABLE,
				'callback'            => 'gaffr_rest_update_liveblog',
				'permission_callback' => 'gaffr_rest_can_edit',
				'args'                => $target + array(
					'status' => array(
						'type' => 'string',
						'enum' => array_keys( gaffr_get_statuses() ),
					),
					'labels' => array(
						'type'                 => 'object',
						'additionalProperties' => array( 'type' => 'string' ),
					),
					'score'  => gaffr_rest_score_schema(),
				),
			),
		)
	);

	register_rest_route(
		'gaffr/v1',
		$base . '/entries',
		array(
			'methods'             => WP_REST_Server::CREATABLE,
			'callback'            => 'gaffr_rest_create_entry',
			'permission_callback' => 'gaffr_rest_can_edit',
			'args'                => $entry,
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
 * Keep errors out of caches: a post that is not public now may be in a minute.
 *
 * @param WP_REST_Response $response Response.
 * @param WP_REST_Server   $server   Server.
 * @param WP_REST_Request  $request  Request.
 * @return WP_REST_Response
 */
function gaffr_rest_do_not_cache_errors( $response, $server, $request ) {
	if ( $response->is_error() && 0 === strpos( $request->get_route(), '/gaffr/v1/' ) ) {
		$response->header( 'Cache-Control', 'no-store' );
	}
	return $response;
}
add_filter( 'rest_post_dispatch', 'gaffr_rest_do_not_cache_errors', 10, 3 );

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
	if ( $post && gaffr_is_liveblog_id( $request['liveblog'] ) && ! in_array( $post->post_type, array( 'gaffr_entry', 'revision', 'attachment' ), true ) && current_user_can( 'edit_post', $post->ID ) ) {
		return true;
	}
	return new WP_Error( 'gaffr_forbidden', __( 'You are not allowed to edit this live blog.', 'gaffr' ), array( 'status' => rest_authorization_required_code() ) );
}

/**
 * Return what changed since a cursor, for readers' pages.
 *
 * @param WP_REST_Request $request Request.
 * @return WP_REST_Response
 */
function gaffr_rest_get_updates( $request ) {
	$post_id     = (int) $request['post'];
	$liveblog_id = $request['liveblog'];
	$time        = time();
	$state       = gaffr_get_state( $post_id, $liveblog_id );
	$since       = min( (int) $request['since'], $time );
	$options     = array(
		'time'   => $request['time'],
		'kinds'  => $request['kinds'],
		'labels' => $state['labels'],
	);

	$changed = gaffr_get_entries(
		$post_id,
		$liveblog_id,
		array(
			'order' => 'asc',
			'since' => $since,
		)
	);

	$cursor  = max( $since, (int) $state['modified'] );
	$updated = 0;
	$entries = array();
	$deleted = array();
	foreach ( $changed as $entry ) {
		$cursor = max( $cursor, $entry['modified'] );
		if ( $entry['deleted'] ) {
			$deleted[] = $entry['id'];
			continue;
		}
		$updated   = max( $updated, $entry['modified'] );
		$entries[] = array(
			'id'      => $entry['id'],
			'date'    => $entry['date'],
			'version' => $entry['version'],
			'html'    => gaffr_render_entry( $entry, $options ),
		);
	}

	$score = gaffr_get_score( $post_id, $liveblog_id );
	$data  = array(
		'status'      => $state['status'],
		'statusLabel' => gaffr_get_statuses()[ $state['status'] ],
		'cursor'      => $cursor,
		'updated'     => $updated,
		'entries'     => $entries,
		'deleted'     => $deleted,
		// Read after the entries: one published in between is then listed here
		// but missing above, and the page asks again instead of losing it.
		'ids'         => gaffr_get_entry_ids( $post_id, $liveblog_id ),
		'time'        => $time,
		'labels'      => (object) gaffr_kind_labels( $state['labels'] ),
		'keyEvents'   => gaffr_render_key_events( $post_id, $liveblog_id, $options ),
		'state'       => gaffr_scoreboard_state( $state['status'] ),
		'score'       => $score ? gaffr_prepare_score( $score, $state['status'] ) : null,
	);
	if ( $request['timeline'] ) {
		$data['timeline'] = gaffr_render_timeline_events( gaffr_get_timeline_events( $post_id, $liveblog_id ), $state['labels'] );
	}

	/**
	 * Filters how many seconds browsers and caches may keep a response to a
	 * reader's poll. Keep it well below the poll interval.
	 *
	 * @param int $seconds Seconds.
	 */
	$max_age  = max( 1, (int) apply_filters( 'gaffr_updates_max_age', 15 ) );
	$response = new WP_REST_Response( $data );
	$response->header( 'Cache-Control', 'public, max-age=' . $max_age . ', s-maxage=' . $max_age );
	return $response;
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

	$changed = gaffr_get_entries(
		$post_id,
		$liveblog_id,
		array(
			'since'  => $since,
			'pinned' => $request['pinned'],
		)
	);
	foreach ( $changed as $entry ) {
		$cursor = max( $cursor, $entry['modified'] );
		if ( $entry['deleted'] ) {
			$deleted[] = $entry['id'];
		} else {
			$entries[] = gaffr_rest_editor_entry( $entry );
		}
	}

	return array(
		'status'  => $state['status'],
		'labels'  => (object) $state['labels'],
		'cursor'  => $cursor,
		'entries' => $entries,
		'deleted' => $deleted,
		'ids'     => gaffr_get_entry_ids( $post_id, $liveblog_id ),
		'score'   => gaffr_get_score( $post_id, $liveblog_id ),
	);
}

/**
 * Add what the editor needs to an entry.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return array
 */
function gaffr_rest_editor_entry( $entry ) {
	$entry['content']  = gaffr_kses_entry( $entry['content'] );
	$entry['clock']    = wp_date( get_option( 'time_format' ), $entry['date'] );
	$entry['imageUrl'] = $entry['image'] ? (string) wp_get_attachment_image_url( $entry['image'], 'large' ) : '';
	$entry['imageAlt'] = $entry['image'] ? (string) get_post_meta( $entry['image'], '_wp_attachment_image_alt', true ) : '';
	return $entry;
}

/**
 * Change a live blog's status or kind labels.
 *
 * @param WP_REST_Request $request Request.
 * @return array
 */
function gaffr_rest_update_liveblog( $request ) {
	$post_id     = (int) $request['post'];
	$liveblog_id = $request['liveblog'];
	$changes     = array_intersect_key( $request->get_params(), array_flip( array( 'status', 'labels' ) ) );
	$state       = $changes ? gaffr_update_state( $post_id, $liveblog_id, $changes ) : gaffr_get_state( $post_id, $liveblog_id );
	$score       = isset( $request['score'] ) ? gaffr_update_score( $post_id, $liveblog_id, $request['score'] ) : gaffr_get_score( $post_id, $liveblog_id );
	return array(
		'status' => $state['status'],
		'labels' => (object) $state['labels'],
		'score'  => $score,
	);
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
	$data = array_intersect_key( $request->get_params(), array_flip( array( 'minute', 'kind', 'content', 'image', 'pinned' ) ) );
	if ( isset( $data['image'] ) && (int) $data['image'] === $current_image ) {
		unset( $data['image'] );
	}
	if ( ! empty( $data['image'] ) && ! current_user_can( 'read_post', $data['image'] ) ) {
		return new WP_Error( 'gaffr_forbidden_image', __( 'You are not allowed to use this image.', 'gaffr' ), array( 'status' => 403 ) );
	}
	return $data;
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
	return new WP_REST_Response( gaffr_rest_editor_entry( $entry ), 201 );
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
				'entry'  => gaffr_rest_editor_entry( $current ),
			)
		);
	}

	$data = gaffr_rest_entry_data( $request, $current['image'] );
	if ( is_wp_error( $data ) ) {
		return $data;
	}
	$entry = gaffr_save_entry( $post_id, $request['liveblog'], $data, $entry_id );
	return is_wp_error( $entry ) ? $entry : gaffr_rest_editor_entry( $entry );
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
	return is_wp_error( $entry ) ? $entry : gaffr_rest_editor_entry( $entry );
}
