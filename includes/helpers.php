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
		'update'             => '<path d="M5 6h14v1.5H5zM5 11.25h14v1.5H5zM5 16.5h9V18H5z"/>',
		'goal'               => '<path fill-rule="evenodd" d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM14.17 5.87A6.5 6.5 0 0 1 17.16 8.04L17.04 10.36L18.5 12.17A6.5 6.5 0 0 1 17.36 15.68L15.12 16.29L13.85 18.23A6.5 6.5 0 0 1 10.15 18.23L8.88 16.29L6.64 15.68A6.5 6.5 0 0 1 5.5 12.17L6.96 10.36L6.84 8.04A6.5 6.5 0 0 1 9.83 5.87L12 6.7Z"/><path d="M12 8.9L14.95 11.04L13.82 14.51L10.18 14.51L9.05 11.04Z"/>',
		'yellow-card'        => '<rect class="gaffr-icon__fill" x="6" y="3" width="12" height="18" rx="1.5" fill="#f5c400" stroke="currentColor" stroke-width="1.5"/>',
		'second-yellow-card' => '<rect class="gaffr-icon__fill" x="3" y="2" width="11" height="16" rx="1.5" fill="#f5c400" stroke="currentColor" stroke-width="1.5"/><rect class="gaffr-icon__red" x="9" y="6" width="12" height="16" rx="1.5" fill="#c8102e" stroke="currentColor" stroke-width="1.5"/><path stroke="#fff" stroke-width="1.9" stroke-linecap="round" d="m12.4 11.4 5.2 5.2m0-5.2-5.2 5.2"/>',
		'red-card'           => '<rect class="gaffr-icon__red" x="6" y="3" width="12" height="18" rx="1.5" fill="#c8102e" stroke="currentColor" stroke-width="1.5"/><path stroke="#fff" stroke-width="1.9" stroke-linecap="round" d="m9.4 9.4 5.2 5.2m0-5.2-5.2 5.2"/>',
		'card'               => '<path d="M8.5 4h7A1.5 1.5 0 0 1 17 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 18.5v-13A1.5 1.5 0 0 1 8.5 4Z"/>',
		'substitution'       => '<path d="M8 4.5 4 8.5l1.06 1.06L7.25 7.37V17h1.5V7.37l2.19 2.19L12 8.5zM16 19.5l4-4-1.06-1.06-2.19 2.19V7h-1.5v9.63l-2.19-2.19L12 15.5z"/>',
		'play'               => '<path d="M8 5.5v13l10.5-6.5z"/>',
		'pause'              => '<path d="M7.5 6h3v12h-3zM13.5 6h3v12h-3z"/>',
		'stop'               => '<path d="M7 7h10v10H7z"/>',
		'star'               => '<path d="m12 4 2.35 5.1 5.65.65-4.2 3.8 1.15 5.5L12 16.3l-4.95 2.75 1.15-5.5L4 9.75l5.65-.65z"/>',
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
			'label' => __( 'Update', 'gaffr' ),
			'icon'  => 'update',
		),
		'goal'         => array(
			'label'  => __( 'Goal', 'gaffr' ),
			'icon'   => 'goal',
			'points' => 1,
			'team'   => true,
		),
		'yellow-card'  => array(
			'label' => __( 'Yellow card', 'gaffr' ),
			'icon'  => 'yellow-card',
			'team'  => true,
		),
		'red-card'     => array(
			'label' => __( 'Red card', 'gaffr' ),
			'icon'  => 'red-card',
			'team'  => true,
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
		'kick-off'     => array(
			'label'  => __( 'Kick-off', 'gaffr' ),
			'icon'   => 'play',
			'period' => 'start',
		),
		'half-time'    => array(
			'label'  => __( 'Half-time', 'gaffr' ),
			'icon'   => 'pause',
			'period' => 'end',
		),
		'full-time'    => array(
			'label'      => __( 'Full-time', 'gaffr' ),
			'icon'       => 'stop',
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
	 *                       An optional kind is offered only once it is renamed or used.
	 *                       One with "team" can belong to a team and a player. One
	 *                       with "period" set to "start" or "end" shows its label
	 *                       in place of the minute on scoreboards. One with
	 *                       "ends_match" also ends the match there, until play goes on.
	 *                       One with "points" adds that many to the score of its team,
	 *                       and lists the player as a scorer. A goal has 1. They are
	 *                       saved with the entry, so a change is for new entries.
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
	$kinds = gaffr_get_known_kinds();
	if ( ! is_string( $slug ) || ! isset( $kinds[ $slug ] ) ) {
		return '';
	}
	return sprintf(
		'<span class="gaffr-chip gaffr-chip--%1$s">%2$s<span class="gaffr-chip__label">%3$s</span></span>',
		esc_attr( $slug ),
		gaffr_icon( $kinds[ $slug ]['icon'] ),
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
	$kinds = gaffr_get_known_kinds();
	if ( isset( $labels[ $slug ] ) && is_string( $labels[ $slug ] ) && '' !== trim( $labels[ $slug ] ) ) {
		return gaffr_text( $labels[ $slug ] );
	}
	return isset( $kinds[ $slug ] ) ? $kinds[ $slug ]['label'] : '';
}

/**
 * Get the label of every kind.
 *
 * @param string[] $labels Labels that replace the default ones, keyed by slug.
 * @return string[] Labels keyed by kind slug.
 */
function gaffr_kind_labels( $labels ) {
	$all = array();
	foreach ( array_keys( gaffr_get_known_kinds() ) as $slug ) {
		$all[ $slug ] = gaffr_kind_label( $slug, $labels );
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
