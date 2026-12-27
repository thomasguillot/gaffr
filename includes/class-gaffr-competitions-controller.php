<?php
/**
 * REST routes of WordPress for competitions.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Shows competitions only to people who may edit them.
 *
 * The editor needs these routes, and WordPress would let everyone read what is published.
 */
class Gaffr_Competitions_Controller extends WP_REST_Posts_Controller {

	/**
	 * Check whether somebody may read a competition here.
	 *
	 * @param WP_Post $post Competition.
	 * @return bool
	 */
	public function check_read_permission( $post ) {
		return current_user_can( 'edit_post', $post->ID );
	}

	/**
	 * Check whether somebody may list competitions here.
	 *
	 * @param WP_REST_Request $request Request.
	 * @return true|WP_Error
	 */
	public function get_items_permissions_check( $request ) {
		if ( ! current_user_can( get_post_type_object( $this->post_type )->cap->edit_posts ) ) {
			return new WP_Error( 'rest_forbidden', __( 'You are not allowed to see competitions.', 'gaffr' ), array( 'status' => rest_authorization_required_code() ) );
		}
		return parent::get_items_permissions_check( $request );
	}
}
