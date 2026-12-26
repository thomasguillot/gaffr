// How the table looks, and what the block remembers by itself.
const IGNORED = [ 'crest', 'zone', 'highlight', 'was' ];

/**
 * Get what the teams have in the table, without what only changes how it looks.
 *
 * @param {Object[]} rows Rows of the table.
 * @return {string} Text to compare.
 */
const getContent = ( rows ) =>
	JSON.stringify(
		rows
			.map( ( row ) =>
				Object.entries( row )
					.filter(
						( [ key, value ] ) => value && ! IGNORED.includes( key )
					)
					.sort()
			)
			.filter( ( cells ) => cells.length )
	);

/**
 * Save rows together with the moment at which the table changed. In one update, so that
 * undo takes both back.
 *
 * @param {Object[]} before Rows of the table.
 * @param {Object[]} rows   New rows.
 * @return {Object} Attributes: `rows`, and `updated` as a Unix timestamp when the
 *                  numbers, names or order are not the same.
 */
export default function changeRows( before, rows ) {
	return getContent( before ) === getContent( rows )
		? { rows }
		: { rows, updated: Math.floor( Date.now() / 1000 ) };
}
