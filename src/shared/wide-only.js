/**
 * Get the earlier version of a block that could also be full width. A post that uses it
 * opens with the block at wide width, as gaffr_get_wide_attributes() prints it.
 *
 * @param {Object}   metadata Contents of block.json.
 * @param {Function} save     Save function of the block.
 * @return {Object} Deprecation.
 */
export default function getFullWidth( metadata, save ) {
	const { attributes, supports } = metadata;
	return {
		attributes,
		supports: { ...supports, align: [ 'wide', 'full' ] },
		isEligible: ( { align } ) => align === 'full',
		migrate: ( saved ) => ( { ...saved, align: 'wide' } ),
		save,
	};
}
