/**
 * Get the style that applies a block's own block spacing.
 *
 * Mirrors gaffr_gap_style() in includes/helpers.php.
 *
 * @param {Object} attributes Block attributes.
 * @return {Object|undefined} Style for the block's wrapper.
 */
export default function getGapStyle( attributes ) {
	const gap = attributes.style?.spacing?.blockGap;
	if ( typeof gap !== 'string' || ! gap ) {
		return undefined;
	}
	return {
		'--_block-gap': gap.replace(
			/^var:preset\|spacing\|(.+)$/,
			'var(--wp--preset--spacing--$1)'
		),
	};
}
