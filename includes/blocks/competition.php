<?php
/**
 * Renders the block that holds a competition.
 *
 * It is only in the editor of a competition, which has no page. What this returns is the
 * table as it would be with changes that are not saved yet.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Render the table of a competition for its editor.
 *
 * @param array $attributes Block attributes.
 * @return string
 */
function gaffr_render_competition( $attributes ) {
	$post = get_post();
	if ( ! $post || 'gaffr_competition' !== $post->post_type || ! current_user_can( 'edit_post', $post->ID ) ) {
		return '';
	}
	$data = gaffr_build_competition_updates( $post->ID, 0, $attributes );
	if ( ! $data['table'] ) {
		return '';
	}
	$defaults = WP_Block_Type_Registry::get_instance()->get_registered( 'gaffr/standings' )->prepare_attributes_for_render( array() );
	return gaffr_render_standings(
		array(
			'sport'        => gaffr_clean_competition( $attributes )['sport'],
			'showMovement' => true,
			'showPlaying'  => true,
		) + $defaults,
		'',
		null,
		array( $data, gaffr_clean_competition( $attributes ), array() )
	);
}
