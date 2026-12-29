<?php
/**
 * Helpers shared by the blocks.
 *
 * @package gaffr
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Icon shapes on a 24 by 24 grid.
 *
 * @return string[] SVG contents keyed by icon name.
 */
function gaffr_get_icons() {
	$icons = array(
		'update'             => '<path fill="none" stroke="currentColor" stroke-width="1.5" d="M4 7h16M4 12h16M4 17h9"/>',
		'goal'               => '<path fill-rule="evenodd" d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM14.17 5.87A6.5 6.5 0 0 1 17.16 8.04L17.04 10.36L18.5 12.17A6.5 6.5 0 0 1 17.36 15.68L15.12 16.29L13.85 18.23A6.5 6.5 0 0 1 10.15 18.23L8.88 16.29L6.64 15.68A6.5 6.5 0 0 1 5.5 12.17L6.96 10.36L6.84 8.04A6.5 6.5 0 0 1 9.83 5.87L12 6.7Z"/><path d="M12 8.9L14.95 11.04L13.82 14.51L10.18 14.51L9.05 11.04Z"/>',
		'yellow-card'        => '<rect class="gaffr-icon__fill" x="6.75" y="4.75" width="10.5" height="14.5" rx="1.25" fill="#f5c400" stroke="currentColor" stroke-width="1.5"/>',
		'second-yellow-card' => '<rect class="gaffr-icon__fill" x="4.75" y="4.75" width="9" height="12" rx="1.25" fill="#f5c400" stroke="currentColor" stroke-width="1.5"/><rect class="gaffr-icon__red" x="9.75" y="7.25" width="9.5" height="12" rx="1.25" fill="#c8102e" stroke="currentColor" stroke-width="1.5"/><path fill="none" stroke="#fff" stroke-width="1.5" d="m12.5 11.25 4 4m0-4-4 4"/>',
		'red-card'           => '<rect class="gaffr-icon__red" x="6.75" y="4.75" width="10.5" height="14.5" rx="1.25" fill="#c8102e" stroke="currentColor" stroke-width="1.5"/><path fill="none" stroke="#fff" stroke-width="1.5" d="m10 10 4 4m0-4-4 4"/>',
		'card'               => '<rect x="6.75" y="4.75" width="10.5" height="14.5" rx="1.25" stroke="currentColor" stroke-width="1.5"/>',
		'substitution'       => '<path fill="none" stroke="currentColor" stroke-width="1.5" d="M8 19V5.5M4.5 9 8 5.5 11.5 9M16 5v13.5m3.5-3.5L16 18.5 12.5 15"/>',
		'sub-on'             => '<path fill="none" stroke="currentColor" stroke-width="1.5" d="M12 20V5m5 5-5-5-5 5"/>',
		'sub-off'            => '<path fill="none" stroke="currentColor" stroke-width="1.5" d="M12 4v15m-5-5 5 5 5-5"/>',
		'review'             => '<path fill="none" stroke="currentColor" stroke-width="1.5" d="M6 5.75h12a1.25 1.25 0 0 1 1.25 1.25v7.5a1.25 1.25 0 0 1-1.25 1.25H6a1.25 1.25 0 0 1-1.25-1.25V7A1.25 1.25 0 0 1 6 5.75ZM8.5 19.25h7"/><path d="M10.5 8.25v5l4-2.5z"/>',
		'whistle'            => '<path fill="none" stroke="currentColor" stroke-width="1.5" d="M14 7H4.75v3.75l4.1.5A5.25 5.25 0 1 0 14 7Z"/><circle cx="14" cy="12.25" r="1.5"/>',
		'play'               => '<path stroke="currentColor" stroke-width="1.5" d="M8.25 16.75 15.25 12l-7-4.75z"/>',
		'pause'              => '<path stroke="currentColor" stroke-width="1.5" d="M7.75 7.25v9.5h1.5v-9.5zm7 0v9.5h1.5v-9.5z"/>',
		'stop'               => '<path stroke="currentColor" stroke-width="1.5" d="M7.75 7.75h8.5v8.5h-8.5z"/>',
		'moved-up'           => '<path stroke="currentColor" stroke-width="1.5" d="M12 7.25 18.25 16.25H5.75z"/>',
		'moved-down'         => '<path stroke="currentColor" stroke-width="1.5" d="M12 16.75 5.75 7.75H18.25z"/>',
		'not-moved'          => '<path d="M6 10.5h12v3H6z"/>',
		'star'               => '<path stroke="currentColor" stroke-width="1.5" d="M12 5.71L13.61 8.97C13.75 9.27 14.03 9.47 14.36 9.52L17.96 10.04L15.35 12.58C15.12 12.81 15.01 13.15 15.07 13.47L15.68 17.06L12.46 15.36C12.17 15.21 11.82 15.21 11.53 15.36L8.31 17.06L8.92 13.47C8.98 13.15 8.87 12.81 8.64 12.58L6.03 10.04L9.63 9.52C9.96 9.47 10.24 9.27 10.38 8.97L12 5.71Z"/>',
	);

	/**
	 * Filters the icons.
	 *
	 * @param string[] $icons Shapes in SVG on a 24 by 24 grid, keyed by icon name.
	 */
	return (array) apply_filters( 'gaffr_icons', $icons );
}

/**
 * Get an icon as inline SVG, hidden from assistive technology.
 *
 * @param string $name Icon name, or complete SVG markup from a filter.
 * @return string
 */
function gaffr_icon( $name ) {
	$name = (string) $name;
	if ( 0 === strpos( $name, '<svg' ) ) {
		return wp_kses( $name, gaffr_svg_kses() );
	}
	$icons = gaffr_get_icons();
	if ( ! isset( $icons[ $name ] ) ) {
		return '';
	}
	$svg = '<svg class="gaffr-icon gaffr-icon--' . esc_attr( $name ) . '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" focusable="false">' . $icons[ $name ] . '</svg>';
	return wp_kses( $svg, gaffr_svg_kses() );
}

/**
 * Tags and attributes allowed in icons added with a filter.
 *
 * @return array[]
 */
function gaffr_svg_kses() {
	$shape = array(
		'class'           => true,
		'd'               => true,
		'cx'              => true,
		'cy'              => true,
		'r'               => true,
		'x'               => true,
		'y'               => true,
		'rx'              => true,
		'width'           => true,
		'height'          => true,
		'points'          => true,
		'fill'            => true,
		'fill-rule'       => true,
		'stroke'          => true,
		'stroke-width'    => true,
		'stroke-linecap'  => true,
		'stroke-linejoin' => true,
	);
	return array(
		'svg'      => array(
			'class'       => true,
			'xmlns'       => true,
			'viewbox'     => true,
			'width'       => true,
			'height'      => true,
			'fill'        => true,
			'stroke'      => true,
			'aria-hidden' => true,
			'focusable'   => true,
		),
		'path'     => $shape,
		'circle'   => $shape,
		'rect'     => $shape,
		'polygon'  => $shape,
		'polyline' => $shape,
		'g'        => $shape,
	);
}

/**
 * Get the kinds that come with the plugin.
 *
 * @return array[] See the gaffr_kinds filter.
 */
function gaffr_get_built_in_kinds() {
	return array(
		'update'       => array(
			'label'    => __( 'Update', 'gaffr' ),
			'icon'     => 'update',
			'optional' => true,
		),
		'goal'         => array(
			'label'  => __( 'Goal', 'gaffr' ),
			'icon'   => 'goal',
			'points' => 1,
			'sport'  => 'soccer',
			'team'   => true,
		),
		'yellow-card'  => array(
			'label' => __( 'Yellow card', 'gaffr' ),
			'icon'  => 'yellow-card',
			'team'  => true,
		),
		'red-card'     => array(
			'label'     => __( 'Red card', 'gaffr' ),
			'icon'      => 'red-card',
			'team'      => true,
			'key_event' => true,
		),
		'card'         => array(
			'label'    => __( 'Card', 'gaffr' ),
			'icon'     => 'card',
			'optional' => true,
			'team'     => true,
		),
		'substitution' => array(
			'label' => __( 'Substitution', 'gaffr' ),
			'icon'  => 'substitution',
			'team'  => true,
		),
		'review'       => array(
			'label' => __( 'VAR review', 'gaffr' ),
			'icon'  => 'review',
			'sport' => 'soccer',
		),
		'kick-off'     => array(
			'label'  => __( 'Kickoff', 'gaffr' ),
			'icon'   => 'whistle',
			'period' => 'start',
		),
		'half-time'    => array(
			'label'  => __( 'Halftime', 'gaffr' ),
			'icon'   => 'whistle',
			'period' => 'end',
		),
		'full-time'    => array(
			'label'      => __( 'Full time', 'gaffr' ),
			'icon'       => 'whistle',
			'period'     => 'end',
			'ends_match' => true,
		),
	);
}

/**
 * Get the kinds an entry or timeline event can have.
 *
 * @return array[] Label and icon name keyed by kind slug.
 */
function gaffr_get_kinds() {
	/**
	 * Filters the kinds offered for live blog entries and timeline events.
	 *
	 * @param array[] $kinds Arrays with a label and an icon, keyed by slug. The
	 *                       icon is a name from gaffr_get_icons() or SVG markup.
	 *                       An optional kind is offered only once it is renamed or used, or
	 *                       when a sport lists it.
	 *                       One with "team" can belong to a team and a player. One
	 *                       with "period" set to "start" or "end" shows its label
	 *                       in place of the minute on scoreboards. One with
	 *                       "ends_match" also ends the match there, until play goes on.
	 *                       A new entry of one with "key_event" is marked as a key event,
	 *                       for the timeline, and the editor can take the mark away.
	 *                       One with "points" adds that many to the score of its team,
	 *                       and lists the player as a scorer. A goal has 1. They are
	 *                       saved with the entry, so a change is for new entries. "short",
	 *                       such as "con", goes after the minute of a scorer, and without a
	 *                       player the label takes the place of the name. One with "sport"
	 *                       is offered only in blocks for that sport, and one without in all
	 *                       of them. One with "player", the label of a field, asks whom or
	 *                       what it is about when a block in the post follows the live blog
	 *                       and has a list of them. It has no effect with "team" or "points",
	 *                       which ask for a player of a team. "value" is the label of a second field
	 *                       next to it, for a short text such as a new place, and
	 *                       "value_text", such as "P%s", says how it is printed. See the
	 *                       gaffr_followers filter.
	 *
	 *                       Start the slugs of your own kinds with the name of your
	 *                       plugin, such as "rugby-try", and never remove or replace
	 *                       those of Gaffr, which other matches on the site use.
	 */
	$kinds = (array) apply_filters( 'gaffr_kinds', gaffr_get_built_in_kinds() );

	return gaffr_clean_kinds( $kinds );
}

/**
 * Get the kinds that saved entries can have: those that are offered, and those of the
 * plugin that a site has removed. Old matches keep their marks and results.
 *
 * @return array[] See gaffr_get_kinds().
 */
function gaffr_get_known_kinds() {
	return gaffr_get_kinds() + gaffr_clean_kinds( gaffr_get_built_in_kinds() );
}

/**
 * Get what goals and yellow cards can be shown as. Nobody chooses these: they follow
 * from the player.
 *
 * @return array[] See gaffr_get_kinds().
 */
function gaffr_get_special_kinds() {
	return gaffr_clean_kinds(
		array(
			'own-goal'           => array(
				'label' => __( 'Own goal', 'gaffr' ),
				'icon'  => gaffr_get_known_kinds()['goal']['icon'],
				'sport' => 'soccer',
				'team'  => true,
			),
			'second-yellow-card' => array(
				'label' => __( 'Second yellow card', 'gaffr' ),
				'icon'  => 'second-yellow-card',
				'team'  => true,
			),
		)
	);
}

/**
 * Get one of the kinds that a saved entry can have or be shown as.
 *
 * @param mixed $slug Kind slug.
 * @return array|null See gaffr_get_kinds().
 */
function gaffr_find_kind( $slug ) {
	if ( ! is_string( $slug ) || '' === $slug ) {
		return null;
	}
	$kinds = gaffr_get_kinds();
	if ( ! isset( $kinds[ $slug ] ) ) {
		$kinds = gaffr_get_known_kinds() + gaffr_get_special_kinds();
	}
	return isset( $kinds[ $slug ] ) ? $kinds[ $slug ] : null;
}

/**
 * Fill in and check what a filter returned as kinds.
 *
 * @param array $kinds Kinds.
 * @return array[]
 */
function gaffr_clean_kinds( $kinds ) {
	$clean = array();
	foreach ( $kinds as $slug => $kind ) {
		$slug = sanitize_key( $slug );
		if ( '' !== $slug && is_array( $kind ) && ! empty( $kind['label'] ) ) {
			$points = isset( $kind['points'] ) && is_numeric( $kind['points'] ) ? max( 0, (int) $kind['points'] ) : 0;

			$clean[ $slug ] = array(
				'label'      => (string) $kind['label'],
				'icon'       => isset( $kind['icon'] ) ? (string) $kind['icon'] : '',
				'optional'   => ! empty( $kind['optional'] ),
				'team'       => $points > 0 || ! empty( $kind['team'] ),
				'points'     => $points,
				'player'     => $points <= 0 && empty( $kind['team'] ) && isset( $kind['player'] ) && is_string( $kind['player'] ) ? $kind['player'] : '',
				'value'      => isset( $kind['value'] ) && is_string( $kind['value'] ) ? $kind['value'] : '',
				'value_text' => isset( $kind['value_text'] ) && is_string( $kind['value_text'] ) && str_contains( $kind['value_text'], '%s' ) ? $kind['value_text'] : '%s',
				'short'      => isset( $kind['short'] ) ? (string) $kind['short'] : '',
				'sport'      => isset( $kind['sport'] ) ? sanitize_key( $kind['sport'] ) : '',
				'key_event'  => ! empty( $kind['key_event'] ),
				'ends_match' => ! empty( $kind['ends_match'] ),
				'period'     => isset( $kind['period'] ) && in_array( $kind['period'], array( 'start', 'end' ), true ) ? $kind['period'] : ( empty( $kind['ends_match'] ) ? '' : 'end' ),
			);
		}
	}
	return $clean;
}

/**
 * Get the chip for a kind.
 *
 * @param string   $slug   Kind slug.
 * @param string[] $labels Labels that replace the default ones, keyed by slug.
 * @return string Chip markup, or an empty string for no kind or an unknown one.
 */
function gaffr_render_chip( $slug, $labels = array() ) {
	$kind = gaffr_find_kind( $slug );
	if ( ! $kind ) {
		return '';
	}
	return sprintf(
		'<span class="gaffr-chip gaffr-chip--%1$s">%2$s<span class="gaffr-chip__label">%3$s</span></span>',
		esc_attr( $slug ),
		gaffr_icon( $kind['icon'] ),
		esc_html( gaffr_kind_label( $slug, $labels ) )
	);
}

/**
 * Get the label for a kind.
 *
 * @param string   $slug   Kind slug.
 * @param string[] $labels Labels that replace the default ones, keyed by slug.
 * @return string
 */
function gaffr_kind_label( $slug, $labels = array() ) {
	if ( isset( $labels[ $slug ] ) && is_string( $labels[ $slug ] ) && '' !== trim( $labels[ $slug ] ) ) {
		return gaffr_text( $labels[ $slug ] );
	}
	$kind = gaffr_find_kind( $slug );
	return $kind ? $kind['label'] : '';
}

/**
 * Get the label of every kind, those of other sports only when they are used.
 *
 * @param string[] $labels Labels that replace the default ones, keyed by slug.
 * @param string[] $used   Slugs of the kinds that a live blog uses.
 * @return string[] Labels keyed by kind slug.
 */
function gaffr_kind_labels( $labels, $used ) {
	$all = array();
	foreach ( gaffr_get_known_kinds() as $slug => $kind ) {
		if ( in_array( $kind['sport'], array( '', 'soccer' ), true ) || in_array( $slug, $used, true ) ) {
			$all[ $slug ] = gaffr_kind_label( $slug, $labels );
		}
	}
	return $all;
}

/**
 * Turn a plain-text field into text. The editor stores these fields with HTML
 * entities, so they are decoded here and escaped again on output.
 *
 * @param mixed $value Attribute value.
 * @return string Unescaped text.
 */
function gaffr_text( $value ) {
	if ( ! is_string( $value ) && ! is_numeric( $value ) ) {
		return '';
	}
	return trim( html_entity_decode( wp_strip_all_tags( (string) $value ), ENT_QUOTES | ENT_HTML5, 'UTF-8' ) );
}

/**
 * Read a text field from a list of attributes.
 *
 * @param mixed  $source   Attributes or row.
 * @param string $key      Field name.
 * @param string $fallback Text used when the field is empty.
 * @return string Unescaped text.
 */
function gaffr_field( $source, $key, $fallback = '' ) {
	$text = is_array( $source ) && isset( $source[ $key ] ) ? gaffr_text( $source[ $key ] ) : '';
	return '' === $text ? $fallback : $text;
}

/**
 * Read a list of rows from the attributes.
 *
 * @param array  $attributes Block attributes.
 * @param string $key        Attribute name.
 * @return array[]
 */
function gaffr_rows( $attributes, $key ) {
	if ( ! isset( $attributes[ $key ] ) || ! is_array( $attributes[ $key ] ) ) {
		return array();
	}
	return array_values( array_filter( $attributes[ $key ], 'is_array' ) );
}

/**
 * Get the letter and name of each result.
 *
 * Mirrored in src/shared/results.js.
 *
 * @param array $labels Letters that replace the default ones, keyed by result, and names
 *                      with "Name" after that.
 * @return array[] Letter and name, keyed by result.
 */
function gaffr_get_results( $labels = array() ) {
	return array(
		'win'  => array( gaffr_field( $labels, 'win', _x( 'W', 'win', 'gaffr' ) ), gaffr_field( $labels, 'winName', __( 'Win', 'gaffr' ) ) ),
		'draw' => array( gaffr_field( $labels, 'draw', _x( 'D', 'draw', 'gaffr' ) ), gaffr_field( $labels, 'drawName', __( 'Draw', 'gaffr' ) ) ),
		'loss' => array( gaffr_field( $labels, 'loss', _x( 'L', 'loss', 'gaffr' ) ), gaffr_field( $labels, 'lossName', __( 'Loss', 'gaffr' ) ) ),
	);
}

/**
 * Render a result as a colored letter.
 *
 * @param string $result "win", "draw" or "loss".
 * @param string $letter Unescaped letter.
 * @param string $heard  HTML of what is heard. Optional.
 * @return string
 */
function gaffr_render_result( $result, $letter, $heard = '' ) {
	return sprintf( '<span class="gaffr-form-guide__chip gaffr-form-guide__chip--%1$s"><span aria-hidden="true">%2$s</span>%3$s</span>', esc_attr( $result ), esc_html( $letter ), $heard );
}

/**
 * Join the items printed by child blocks, without the white space between them
 * in the saved content.
 *
 * @param string $content Rendered child blocks.
 * @param string $tag     Tag name of an item.
 * @return string
 */
function gaffr_join_items( $content, $tag ) {
	return trim( preg_replace( '#</' . $tag . '>\s+<' . $tag . '\b#', '</' . $tag . '><' . $tag, $content ) );
}

/**
 * Get the wrapper attributes that apply a block's own block spacing.
 *
 * Mirrored in src/shared/gap.js.
 *
 * @param array $attributes Block attributes.
 * @return string[] Attributes for get_block_wrapper_attributes().
 */
function gaffr_gap_style( $attributes ) {
	$gap = isset( $attributes['style']['spacing']['blockGap'] ) ? $attributes['style']['spacing']['blockGap'] : '';
	if ( ! is_string( $gap ) || '' === $gap || preg_match( '%[\\\\(&=};]|/\*%', $gap ) ) {
		return array();
	}
	$gap = preg_replace( '/^var:preset\|spacing\|([\w-]+)$/', 'var(--wp--preset--spacing--$1)', $gap );
	return array( 'style' => '--_block-gap:' . $gap );
}

/**
 * Write the digits of other scripts, and full-width ones, as 0 to 9, so that the
 * number can be read.
 *
 * Mirrored in src/shared/digits.js.
 *
 * @param string $text Text.
 * @return string
 */
function gaffr_ascii_digits( $text ) {
	if ( ! preg_match( '/[^\x00-\x7F]/', $text ) ) {
		return $text;
	}
	$zeros = array( 0x0660, 0x06F0, 0x07C0, 0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66, 0x0E50, 0x0ED0, 0x0F20, 0x1040, 0x17E0, 0x1810, 0xFF10 );
	return (string) preg_replace_callback(
		'/\p{Nd}/u',
		static function ( $digit ) use ( $zeros ) {
			$code = mb_ord( $digit[0], 'UTF-8' );
			foreach ( $zeros as $zero ) {
				if ( $code >= $zero && $code <= $zero + 9 ) {
					return (string) ( $code - $zero );
				}
			}
			return $digit[0];
		},
		$text
	);
}

/**
 * Get a match minute as HTML, with a prime in place of a typed apostrophe.
 *
 * @param string $minute Minute or time label.
 * @return string Escaped HTML.
 */
function gaffr_minute( $minute ) {
	return preg_replace( '/(\d)(?:&#0?39;|\'|\x{2019})(?!\p{L})/u', '$1&#8242;', esc_html( $minute ) );
}

/**
 * Print an image chosen in the editor.
 *
 * @param mixed  $image     Array with an attachment ID and a URL.
 * @param string $css_class CSS class.
 * @param string $size      Image size.
 * @param bool   $decorative Whether to leave the alt text empty.
 * @return string
 */
function gaffr_image( $image, $css_class, $size = 'medium', $decorative = false ) {
	if ( ! is_array( $image ) ) {
		return '';
	}
	$id = isset( $image['id'] ) ? absint( $image['id'] ) : 0;
	if ( $id && wp_attachment_is_image( $id ) ) {
		$attr = array( 'class' => $css_class );
		if ( $decorative ) {
			$attr['alt'] = '';
		}
		return wp_get_attachment_image( $id, $size, false, $attr );
	}
	if ( empty( $image['url'] ) || ! is_string( $image['url'] ) ) {
		return '';
	}
	return sprintf(
		'<img class="%1$s" src="%2$s" alt="%3$s" loading="lazy" decoding="async" />',
		esc_attr( $css_class ),
		esc_url( $image['url'] ),
		esc_attr( $decorative || empty( $image['alt'] ) ? '' : gaffr_text( $image['alt'] ) )
	);
}

/**
 * Wrap a value in an element, or print nothing when it is empty.
 *
 * @param string $tag       Tag name.
 * @param string $css_class CSS class.
 * @param string $text      Unescaped text.
 * @return string
 */
function gaffr_element( $tag, $css_class, $text ) {
	if ( '' === $text ) {
		return '';
	}
	return sprintf( '<%1$s class="%2$s">%3$s</%1$s>', $tag, esc_attr( $css_class ), esc_html( $text ) );
}
