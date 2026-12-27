<?php
/**
 * Competitions: teams, a starting table and the rules that count matches into it.
 *
 * A competition is a "gaffr_competition" post. All that an editor saves is in the attributes
 * of the one block in its content, so that undo, revisions and exports work as for any post.
 * Its matches are posts of their own. See includes/matches.php.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * How many teams a competition can have.
 */
define( 'GAFFR_MAX_TEAMS', 60 );

/**
 * Post meta key for the names of rounds that were renamed, keyed by number.
 */
define( 'GAFFR_ROUNDS_KEY', '_gaffr_competition_rounds' );

/**
 * Register the post type of competitions.
 *
 * It has a screen in the block editor, and no page. The REST routes of WordPress are only
 * for people who may edit it.
 */
function gaffr_register_competitions() {
	require_once __DIR__ . '/class-gaffr-competitions-controller.php';

	// Whoever can edit the posts of others.
	$capabilities = array_fill_keys(
		array( 'edit_posts', 'edit_others_posts', 'edit_private_posts', 'edit_published_posts', 'publish_posts', 'read_private_posts', 'delete_posts', 'delete_others_posts', 'delete_private_posts', 'delete_published_posts', 'create_posts' ),
		'edit_others_posts'
	);
	register_post_type(
		'gaffr_competition',
		array(
			'labels'                => array(
				'name'                     => __( 'Competitions', 'gaffr' ),
				'singular_name'            => __( 'Competition', 'gaffr' ),
				'add_new'                  => __( 'Add Competition', 'gaffr' ),
				'add_new_item'             => __( 'Add Competition', 'gaffr' ),
				'edit_item'                => __( 'Edit Competition', 'gaffr' ),
				'new_item'                 => __( 'New Competition', 'gaffr' ),
				'search_items'             => __( 'Search Competitions', 'gaffr' ),
				'not_found'                => __( 'No competitions found.', 'gaffr' ),
				'not_found_in_trash'       => __( 'No competitions found in Trash.', 'gaffr' ),
				'all_items'                => __( 'All Competitions', 'gaffr' ),
				'item_published'           => __( 'Competition published.', 'gaffr' ),
				'item_published_privately' => __( 'Competition published privately.', 'gaffr' ),
				'item_reverted_to_draft'   => __( 'Competition reverted to draft.', 'gaffr' ),
				'item_trashed'             => __( 'Competition trashed.', 'gaffr' ),
				'item_scheduled'           => __( 'Competition scheduled.', 'gaffr' ),
				'item_updated'             => __( 'Competition updated.', 'gaffr' ),
			),
			'public'                => false,
			'show_ui'               => true,
			'show_in_menu'          => true,
			'show_in_nav_menus'     => false,
			'show_in_admin_bar'     => false,
			'show_in_rest'          => true,
			'rest_controller_class' => 'Gaffr_Competitions_Controller',
			'menu_icon'             => 'dashicons-awards',
			'menu_position'         => 21,
			'rewrite'               => false,
			'query_var'             => false,
			'can_export'            => true,
			'delete_with_user'      => false,
			'capabilities'          => $capabilities,
			'map_meta_cap'          => true,
			'supports'              => array( 'title', 'editor', 'revisions' ),
			'template'              => array( array( 'gaffr/competition' ) ),
			'template_lock'         => 'all',
		)
	);
}
add_action( 'init', 'gaffr_register_competitions' );

/**
 * Offer no other blocks in the editor of a competition.
 *
 * @param array                   $settings Editor settings.
 * @param WP_Block_Editor_Context $context  Where the editor is.
 * @return array
 */
function gaffr_competition_editor_settings( $settings, $context ) {
	if ( $context->post && 'gaffr_competition' === $context->post->post_type ) {
		$settings['allowedBlockTypes'] = array( 'gaffr/competition' );
	}
	return $settings;
}
add_filter( 'block_editor_settings_all', 'gaffr_competition_editor_settings', 20, 2 );

/**
 * Fill in and check the attributes of a competition.
 *
 * @param array $attributes Attributes of the block.
 * @return array {
 *     @type string  $sport      Slug.
 *     @type int[]   $rules      Points for "win", "draw" and "loss".
 *     @type bool[]  $options    Rules of the sport that are on, keyed by slug.
 *     @type string  $ties       "sport" for the rules of the sport, or "hand" for the order of
 *                               the teams.
 *     @type array[] $zones      "label", and "from" and "to", the places.
 *     @type array[] $teams      "id", "name", "crest", "start" with numbers keyed by column,
 *                               "deducted" for points taken away, and a "note" about them.
 *     @type int     $tableUntil  Up to which kickoff the starting table has the results, or 0.
 *     @type int     $tableBefore Number of the round that it is from before, or 0. A match of that
 *                                round counts also when it was played some days earlier.
 * }
 */
function gaffr_clean_competition( $attributes ) {
	$sport   = isset( $attributes['sport'] ) && is_string( $attributes['sport'] ) ? sanitize_key( $attributes['sport'] ) : 'soccer';
	$rules   = gaffr_get_table_rules( $sport ) ?? gaffr_get_table_rules( 'soccer' );
	$integer = static fn( $value, $low, $high ) => is_numeric( $value ) ? max( $low, min( $high, (int) $value ) ) : null;
	$clean   = array(
		'sport'       => $sport,
		'rules'       => array(),
		'options'     => array(),
		'ties'        => 'hand' === ( $attributes['ties'] ?? '' ) ? 'hand' : 'sport',
		'zones'       => array(),
		'teams'       => array(),
		'tableUntil'  => (int) $integer( $attributes['tableUntil'] ?? 0, 0, PHP_INT_MAX ),
		'tableBefore' => (int) $integer( $attributes['tableBefore'] ?? 0, 0, PHP_INT_MAX ),
	);
	foreach ( array( 'win', 'draw', 'loss' ) as $result ) {
		$clean['rules'][ $result ] = $integer( $attributes['rules'][ $result ] ?? null, 0, 99 ) ?? $rules[ $result ];
	}
	foreach ( array_keys( $rules['options'] ) as $option ) {
		$clean['options'][ $option ] = (bool) ( $attributes['options'][ $option ] ?? true );
	}
	foreach ( array_slice( gaffr_rows( $attributes, 'zones' ), 0, 4 ) as $index => $zone ) {
		$from = $integer( $zone['from'] ?? null, 1, GAFFR_MAX_TEAMS );
		if ( $from && '' !== gaffr_field( $zone, 'label' ) ) {
			$clean['zones'][ $index ] = array(
				'label' => mb_substr( gaffr_field( $zone, 'label' ), 0, 60 ),
				'from'  => $from,
				'to'    => max( $from, (int) $integer( $zone['to'] ?? $from, 1, GAFFR_MAX_TEAMS ) ),
			);
		}
	}
	foreach ( array_slice( gaffr_rows( $attributes, 'teams' ), 0, GAFFR_MAX_TEAMS ) as $team ) {
		$id = $team['id'] ?? '';
		if ( ! gaffr_is_team_id( $id ) || isset( $clean['teams'][ $id ] ) || '' === gaffr_field( $team, 'name' ) ) {
			continue;
		}
		$start = array();
		foreach ( (array) ( $team['start'] ?? array() ) as $key => $value ) {
			$number = $integer( $value, -99999, 99999 );
			if ( null !== $number && sanitize_key( $key ) === (string) $key ) {
				$start[ $key ] = $number;
			}
		}
		$clean['teams'][ $id ] = array(
			'id'       => $id,
			'name'     => mb_substr( gaffr_field( $team, 'name' ), 0, 80 ),
			'crest'    => isset( $team['crest'] ) && is_array( $team['crest'] ) ? $team['crest'] : array(),
			'start'    => $start,
			'deducted' => (int) $integer( $team['deducted'] ?? 0, 0, 999 ),
			'note'     => mb_substr( gaffr_field( $team, 'note' ), 0, 200 ),
		);
	}
	$clean['teams'] = array_values( $clean['teams'] );
	return $clean;
}

/**
 * Check the format of a team ID.
 *
 * @param mixed $id ID.
 * @return bool
 */
function gaffr_is_team_id( $id ) {
	return is_string( $id ) && 1 === preg_match( '/^[a-z0-9-]{1,40}$/', $id );
}

/**
 * Get a competition as it is saved.
 *
 * @param int $competition_id Post ID.
 * @return array|null See gaffr_clean_competition(), with the "id" and the "title". Null when
 *                    there is none.
 */
function gaffr_get_competition( $competition_id ) {
	$post = $competition_id ? get_post( $competition_id ) : null;
	if ( ! $post || 'gaffr_competition' !== $post->post_type ) {
		return null;
	}
	static $kept = array();

	$key = $post->ID . md5( $post->post_content );
	if ( ! isset( $kept[ $key ] ) ) {
		$attributes = array();
		foreach ( parse_blocks( $post->post_content ) as $block ) {
			if ( 'gaffr/competition' === $block['blockName'] ) {
				$attributes = $block['attrs'];
				break;
			}
		}
		$kept[ $key ] = $attributes;
	}
	return array(
		'id'    => $post->ID,
		'title' => '' === $post->post_title ? __( 'Competition', 'gaffr' ) : gaffr_text( $post->post_title ),
	) + gaffr_clean_competition( $kept[ $key ] );
}

/**
 * Check whether everyone may see a competition: it is published without a password.
 *
 * @param int $competition_id Post ID.
 * @return bool
 */
function gaffr_is_competition_public( $competition_id ) {
	$post   = get_post( $competition_id );
	$public = $post && 'gaffr_competition' === $post->post_type && 'publish' === $post->post_status && '' === $post->post_password;

	/**
	 * Filters whether everyone may see the scores and the table of a competition.
	 *
	 * @param bool $public         Whether they are public.
	 * @param int  $competition_id ID of the competition.
	 */
	return (bool) apply_filters( 'gaffr_competition_is_public', $public, $competition_id );
}

/**
 * Get the teams of a competition by ID.
 *
 * @param array $competition See gaffr_get_competition().
 * @return array[]
 */
function gaffr_get_teams( $competition ) {
	return array_column( $competition['teams'], null, 'id' );
}

/**
 * Get the name of a round.
 *
 * @param array $competition See gaffr_get_competition().
 * @param int   $round       Number.
 * @return string
 */
function gaffr_get_round_name( $competition, $round ) {
	$names = get_post_meta( $competition['id'], GAFFR_ROUNDS_KEY, true );
	$rules = gaffr_get_table_rules( $competition['sport'] ) ?? gaffr_get_table_rules( 'soccer' );
	return is_array( $names ) && isset( $names[ $round ] ) ? $names[ $round ] : str_replace( '%s', number_format_i18n( $round ), $rules['words']['round'] );
}

/**
 * Rename a round.
 *
 * @param int    $competition_id Post ID.
 * @param int    $round          Number.
 * @param string $name           New name. An empty one goes back to the number.
 */
function gaffr_rename_round( $competition_id, $round, $name ) {
	$names = array_filter( (array) get_post_meta( $competition_id, GAFFR_ROUNDS_KEY, true ), 'is_string' );
	$name  = mb_substr( sanitize_text_field( $name ), 0, 60 );
	unset( $names[ $round ] );
	if ( '' !== $name ) {
		$names[ $round ] = $name;
	}
	update_post_meta( $competition_id, GAFFR_ROUNDS_KEY, wp_slash( $names ) );
	gaffr_raise_revision( $competition_id );
}

/**
 * Make what is stored for readers old when a competition is saved, unpublished or deleted.
 *
 * @param int $competition_id Post ID.
 */
function gaffr_refresh_competition( $competition_id ) {
	gaffr_raise_revision( $competition_id );
}
add_action( 'save_post_gaffr_competition', 'gaffr_refresh_competition' );

/**
 * Delete the matches of a competition that is deleted for good.
 *
 * @param int     $post_id Post ID.
 * @param WP_Post $post    Post object.
 */
function gaffr_delete_matches_with_competition( $post_id, $post ) {
	if ( 'gaffr_competition' !== $post->post_type ) {
		return;
	}
	$matches = get_posts(
		array(
			'post_type'   => 'gaffr_match',
			'post_parent' => $post_id,
			'post_status' => array( 'publish', 'trash' ),
			'fields'      => 'ids',
			'numberposts' => -1,
		)
	);
	foreach ( $matches as $match_id ) {
		wp_delete_post( $match_id, true );
	}
}
add_action( 'before_delete_post', 'gaffr_delete_matches_with_competition', 10, 2 );
