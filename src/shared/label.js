import { decodeEntities } from '@wordpress/html-entities';

/**
 * Get the function that names a child block in List View and for screen readers.
 *
 * @param {Function} getText Gets the attributes. Returns the parts of the name, as
 *                           HTML.
 * @return {Function} Value for `__experimentalLabel`.
 */
export const getLabel =
	( getText ) =>
	( { metadata, ...attributes }, { context } ) => {
		if ( context === 'visual' ) {
			return undefined;
		}
		return (
			( context !== 'accessibility' && metadata?.name ) ||
			decodeEntities(
				getText( attributes ).filter( Boolean ).join( ' ' )
			)
		);
	};
