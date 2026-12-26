/**
 * Join scorers for editing in one field, with a line for each.
 *
 * @param {Object[]} rows Scorers, each with a `text`.
 * @return {string} HTML.
 */
export const toLines = ( rows ) =>
	rows.map( ( { text } ) => text ).join( '<br>' );

/**
 * Turn the lines of the field back into scorers.
 *
 * An empty line is kept, or the line break that was just typed would go.
 *
 * @param {string} html HTML.
 * @return {Object[]} Scorers.
 */
export const fromLines = ( html ) =>
	html === ''
		? []
		: html.split( /<br[^>]*>/ ).map( ( text ) => ( { text } ) );
