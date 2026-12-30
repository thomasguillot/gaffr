<?php
/**
 * Renders the live blog block.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Get a label for an entry without text, whose kind has none either.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string
 */
function gaffr_get_neutral_label( $entry ) {
	return $entry['image'] ? __( 'Photo', 'gaffr' ) : __( 'Update', 'gaffr' );
}

/**
 * Get a version of an entry that also changes when the others change what it shows.
 *
 * @param array $entry Entry. See gaffr_prepare_entry().
 * @return string
 */
function gaffr_get_shown_version( $entry ) {
	return $entry['version'] . ( empty( $entry['isSecondYellow'] ) ? '' : '-2' ) . ( empty( $entry['score'] ) ? '' : '-' . $entry['score'] );
}

/**
 * Render one entry.
 *
 * The same markup is printed with the page and sent to open pages by the
 * updates route, which has no the_content filters: hence wptexturize() here.
 *
 * @param array $entry   Entry. See gaffr_prepare_entry().
 * @param array $options {
 *     How to print it.
 *
 *     @type string   $time   "label" for the minute as typed, "clock" for the publish time.
 *     @type bool     $kinds  Whether to print the kind chip.
 *     @type string[] $labels Replacement kind labels.
 *     @type string[] $teams  Names for home and away. Optional.
 *     @type string   $content Content of the post. For the key events only.
 * }.
 * @return string
 */
function gaffr_render_entry( $entry, $options ) {
	$classes = array( 'gaffr-liveblog__entry' );
	if ( '' !== $entry['kind'] ) {
		$classes[] = 'gaffr-liveblog__entry--' . $entry['kind'];
	}
	if ( $entry['pinned'] ) {
		$classes[] = 'is-pinned';
	}

	$label  = gaffr_get_time_label( $entry, $options['time'] );
	$chip   = $options['kinds'] ? gaffr_render_chip( gaffr_get_shown_kind( $entry ), $options['labels'] ) : '';
	$pinned = $entry['pinned'] ? '<span class="gaffr-liveblog__pin">' . gaffr_icon( 'star' ) . '<span class="gaffr-visually-hidden">' . esc_html__( 'Key event', 'gaffr' ) . '</span></span>' : '';
	$who    = gaffr_get_entry_who( $entry, isset( $options['teams'] ) ? $options['teams'] : array( '', '' ) );
	$labels = '' === $who ? $chip : '<span class="gaffr-liveblog__labels">' . $chip . gaffr_element( 'span', 'gaffr-liveblog__who', $who ) . '</span>';
	$image  = $entry['image'] ? wp_get_attachment_image( $entry['image'], 'large', false, array( 'class' => 'gaffr-liveblog__image' ) ) : '';
	$body   = '';

	$text = gaffr_kses_entry( $entry['content'] );
	if ( '' !== $text ) {
		$body .= '<p class="gaffr-liveblog__text">' . wptexturize( $text ) . '</p>';
	} elseif ( '' === $chip && '' === $image && '' === gaffr_describe_players( $entry ) ) {
		$kind  = gaffr_kind_label( $entry['kind'], $options['labels'] );
		$body .= '<p class="gaffr-liveblog__text">' . esc_html( '' === $kind ? gaffr_get_neutral_label( $entry ) : $kind ) . '</p>';
	}
	$body .= $image;

	return sprintf(
		'<li id="gaffr-entry-%1$d" class="%2$s" data-date="%3$d" data-version="%4$s"><div class="gaffr-liveblog__meta"><time class="gaffr-liveblog__minute" datetime="%5$s">%6$s</time>%7$s%8$s</div><div class="gaffr-liveblog__content">%9$s</div></li>',
		$entry['id'],
		esc_attr( implode( ' ', $classes ) ),
		$entry['date'],
		esc_attr( gaffr_get_shown_version( $entry ) ),
		esc_attr( gmdate( 'c', $entry['date'] ) ),
		gaffr_minute( $label ),
		$labels,
		$pinned,
		$body
	);
}

/**
 * Render the strip of key events, oldest first.
 *
 * @param int    $post_id     ID of the post that contains the block.
 * @param string $liveblog_id Live blog ID.
 * @param array  $options     See gaffr_render_entry().
 * @return string List items, or an empty string without pinned entries.
 */
function gaffr_render_key_events( $post_id, $liveblog_id, $options ) {
	$items   = '';
	$entries = gaffr_get_entries(
		$post_id,
		$liveblog_id,
		array(
			'order'  => 'asc',
			'pinned' => true,
		)
	);
	foreach ( gaffr_add_match_facts( $entries, $post_id, $liveblog_id, $options['content'] ) as $entry ) {
		$items .= sprintf(
			'<li class="gaffr-liveblog__key-event"><span class="gaffr-liveblog__minute">%1$s</span> <a href="#gaffr-entry-%2$d">%3$s</a></li>',
			gaffr_minute( gaffr_get_time_label( $entry, $options['time'] ) ),
			$entry['id'],
			wptexturize( esc_html( gaffr_get_entry_line( $entry, $options['labels'], $options['teams'] ) ) )
		);
	}
	return $items;
}

/**
 * Get the "3 new updates" button labels, ready for the front-end script, which
 * has no plural rules of its own.
 *
 * @return string[] Labels for 1 to 20 updates, then one for more.
 */
function gaffr_new_updates_labels() {
	$labels = array();
	for ( $count = 1; $count <= 20; $count++ ) {
		/* translators: %s: number of new entries. */
		$labels[] = sprintf( _n( '%s new update', '%s new updates', $count, 'gaffr' ), number_format_i18n( $count ) );
	}
	/* translators: %s: number of new entries. */
	$labels[] = sprintf( __( 'More than %s new updates', 'gaffr' ), number_format_i18n( 20 ) );
	return $labels;
}

/**
 * Get what is heard after the name of a tab when entries in it are new, for the front-end script.
 *
 * @return string[] For 1, 2 and so on. The last one is for any larger number.
 */
function gaffr_get_new_entries_labels() {
	$labels = array();
	for ( $count = 1; $count <= 20; $count++ ) {
		/* translators: Heard after the name of a tab. %s: number of new entries of a live blog. */
		$labels[] = sprintf( _nx( ', %s new', ', %s new', $count, 'entries', 'gaffr' ), number_format_i18n( $count ) );
	}
	/* translators: Heard after the name of a tab. %s: number of new entries of a live blog. */
	$labels[] = sprintf( _x( ', more than %s new', 'entries', 'gaffr' ), number_format_i18n( 20 ) );
	return $labels;
}

/**
 * Render the live blog block.
 *
 * @param array    $attributes Block attributes.
 * @param string   $saved      Saved content (unused).
 * @param WP_Block $block      Block instance.
 * @return string
 */
function gaffr_render_liveblog( $attributes, $saved, $block ) {
	$liveblog_id = isset( $attributes['liveblogId'] ) ? $attributes['liveblogId'] : '';
	$post_id     = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : (int) get_the_ID();
	// In a template or a query loop, nothing else checks the password.
	if ( ! $post_id || ! gaffr_is_liveblog_id( $liveblog_id ) || post_password_required( $post_id ) ) {
		return '';
	}

	// Before the entries are read, so that the page never claims to be newer than it is.
	$revision = gaffr_get_revision( $post_id );

	$now     = time();
	$state   = gaffr_get_state( $post_id, $liveblog_id );
	$order   = 'asc' === $attributes['order'] ? 'asc' : 'desc';
	$limit   = max( 0, (int) $attributes['perPage'] );
	$content = gaffr_get_rendered_content( $post_id );
	$options = array(
		'content' => $content,
		'time'    => 'clock' === $attributes['timeFormat'] ? 'clock' : 'label',
		'kinds'   => (bool) $attributes['showKinds'],
		'labels'  => $state['labels'],
		'teams'   => gaffr_get_team_names( $content, $liveblog_id ),
	);
	$entries = gaffr_add_match_facts( gaffr_get_entries( $post_id, $liveblog_id, array( 'order' => $order ) ), $post_id, $liveblog_id, $content );
	$is_feed = is_feed();

	$items   = '';
	$updated = 0;
	$minutes = array();
	foreach ( $entries as $index => $entry ) {
		// Before escaping: an entity such as that of the prime has digits of its own.
		$minutes[] = gaffr_minute( preg_replace( '/\p{Nd}/u', '0', gaffr_get_time_label( $entry, $options['time'] ) ) );
		$html      = gaffr_render_entry( $entry, $options );
		if ( $limit && $index >= $limit ) {
			$html = str_replace( 'class="gaffr-liveblog__entry', 'class="is-beyond gaffr-liveblog__entry', $html );
		}
		$items  .= $html;
		$updated = max( $updated, $entry['modified'] );
	}

	$status = sprintf(
		'<span class="gaffr-liveblog__status"><span class="gaffr-liveblog__dot" aria-hidden="true"></span><span class="gaffr-liveblog__status-label">%s</span></span>',
		esc_html( gaffr_get_statuses()[ $state['status'] ] )
	);
	$time   = sprintf(
		'<time datetime="%1$s">%2$s</time>',
		$updated ? esc_attr( gmdate( 'c', $updated ) ) : '',
		/* translators: 1: date, 2: time. */
		$updated ? esc_html( sprintf( __( '%1$s, %2$s', 'gaffr' ), wp_date( get_option( 'date_format' ), $updated ), wp_date( get_option( 'time_format' ), $updated ) ) ) : ''
	);

	$key_events = '';
	// A timeline that follows has the same events.
	$has_timeline = gaffr_has_timeline( $content, $liveblog_id );
	if ( $attributes['showKeyEvents'] ?? ! $has_timeline ) {
		$key_items  = gaffr_render_key_events( $post_id, $liveblog_id, $options );
		$heading_id = wp_unique_id( 'gaffr-key-events-' );
		$key_events = sprintf(
			'<div class="gaffr-liveblog__key-events" role="group" aria-labelledby="%1$s"%2$s><p class="gaffr-liveblog__key-events-title" id="%1$s">%3$s</p><ol class="gaffr-liveblog__key-events-list" role="list">%4$s</ol></div>',
			esc_attr( $heading_id ),
			'' === $key_items ? ' hidden' : '',
			esc_html__( 'Key events', 'gaffr' ),
			$key_items
		);
	}

	$extra    = array( 'class' => 'is-' . $state['status'] );
	$controls = '';
	$more     = '';
	if ( ! $is_feed ) {
		$config = array(
			'key'     => $post_id . '/' . $liveblog_id,
			'order'   => $order,
			'perPage' => $limit,
			'strings' => array(
				'newUpdates' => gaffr_new_updates_labels(),
				'tabNew'     => gaffr_get_new_entries_labels(),
			),
		);
		if ( gaffr_is_liveblog_public( $post_id, $liveblog_id ) ) {
			$config['time']       = $now;
			$config['revision']   = $revision;
			$config['cursor']     = gaffr_get_cursor( $post_id, $liveblog_id );
			$config['timeFormat'] = $options['time'];
			$config['kinds']      = $options['kinds'] ? 1 : 0;

			/**
			 * Filters how often open pages check for updates.
			 *
			 * @param int    $seconds     Seconds between checks.
			 * @param int    $post_id     ID of the post that contains the block.
			 * @param string $liveblog_id Live blog ID.
			 */
			$config['interval'] = max( 5, (int) apply_filters( 'gaffr_liveblog_interval', (int) $attributes['interval'], $post_id, $liveblog_id ) );
		}
		$extra['data-gaffr-liveblog'] = wp_json_encode( $config );
		$extra['data-status']         = $state['status'];

		$controls = '<div class="gaffr-liveblog__new-wrap"><button type="button" class="gaffr-liveblog__new wp-element-button" hidden></button></div>';
		$more     = sprintf(
			'<div class="gaffr-liveblog__more-wrap"><button type="button" class="gaffr-liveblog__more wp-element-button"%1$s>%2$s</button></div>',
			$limit && count( $entries ) > $limit ? '' : ' hidden',
			esc_html__( 'Load more', 'gaffr' )
		);
		gaffr_collect_schema( $post_id, $liveblog_id, $state, $entries, $options );
	}

	return sprintf(
		'<div %1$s><div class="gaffr-liveblog__header">%2$s<span class="gaffr-liveblog__updated"%3$s>%4$s</span></div>%5$s%6$s<p class="gaffr-liveblog__empty"%7$s>%8$s</p><ol class="gaffr-liveblog__feed" role="list" data-minutes="%11$s">%9$s</ol>%10$s</div>',
		get_block_wrapper_attributes( $extra ),
		$status,
		$updated ? '' : ' hidden',
		/* translators: %s: when the last entry was published, such as "2 minutes ago". */
		sprintf( esc_html__( 'Updated %s', 'gaffr' ), $time ),
		$key_events,
		$controls,
		$entries ? ' hidden' : '',
		esc_html__( 'No updates yet.', 'gaffr' ),
		$items,
		$more,
		implode( '&#10;', array_unique( $minutes ) )
	);
}

/**
 * Tell the front-end script where to ask for updates.
 *
 * This is not in the block's markup, because authors can write such markup
 * themselves, and the script inserts what it receives as HTML.
 *
 * @param array $data Data for the script.
 * @return array
 */
function gaffr_view_script_data( $data ) {
	$data['root'] = rest_url( 'gaffr/v1/liveblogs/' );
	return $data;
}
add_filter( 'script_module_data_gaffr-liveblog-view-script-module', 'gaffr_view_script_data' );
