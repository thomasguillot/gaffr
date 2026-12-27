<?php
/**
 * Runs when the plugin is deleted.
 *
 * Live blog entries and competitions are published content, so they are kept unless
 * GAFFR_REMOVE_DATA is set to true in wp-config.php.
 *
 * @package gaffr
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

if ( ! defined( 'GAFFR_REMOVE_DATA' ) || ! GAFFR_REMOVE_DATA ) {
	return;
}

global $wpdb;

$gaffr_sites = is_multisite() ? get_sites(
	array(
		'fields' => 'ids',
		'number' => 0,
	)
) : array( get_current_blog_id() );

foreach ( $gaffr_sites as $gaffr_site ) {
	if ( is_multisite() ) {
		switch_to_blog( $gaffr_site );
	}

	// The post types are not registered here, so WP_Query cannot find its posts.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$gaffr_entries = $wpdb->get_col( "SELECT ID FROM {$wpdb->posts} WHERE post_type IN ( 'gaffr_entry', 'gaffr_match', 'gaffr_competition' )" );
	foreach ( $gaffr_entries as $gaffr_entry ) {
		wp_delete_post( (int) $gaffr_entry, true );
	}

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$gaffr_keys = $wpdb->get_col( $wpdb->prepare( "SELECT DISTINCT meta_key FROM {$wpdb->postmeta} WHERE meta_key LIKE %s", $wpdb->esc_like( '_gaffr_liveblog_' ) . '%' ) );
	foreach ( $gaffr_keys as $gaffr_key ) {
		delete_post_meta_by_key( $gaffr_key );
	}

	// Answers for open pages, on a site without an object cache.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$gaffr_answers = $wpdb->get_col( $wpdb->prepare( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s", $wpdb->esc_like( '_transient_gaffr_updates_' ) . '%' ) );
	foreach ( $gaffr_answers as $gaffr_answer ) {
		delete_transient( substr( $gaffr_answer, strlen( '_transient_' ) ) );
	}

	// Left behind by a request that was stopped while it added a match.
	// phpcs:ignore WordPress.DB.DirectDatabaseQuery
	$wpdb->query( $wpdb->prepare( "DELETE FROM {$wpdb->options} WHERE option_name LIKE %s", $wpdb->esc_like( 'gaffr_adding_' ) . '%' ) );

	if ( is_multisite() ) {
		restore_current_blog();
	}
}
