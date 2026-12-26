/**
 * Get empty rows for a new table.
 *
 * @param {number} count Number of teams.
 * @return {Object[]} Rows.
 */
export const createRows = ( count ) =>
	Array.from( { length: count }, () => ( { team: '' } ) );

export const insertRow = ( rows, index ) => [
	...rows.slice( 0, index ),
	...createRows( 1 ),
	...rows.slice( index ),
];

export const deleteRow = ( rows, index ) =>
	rows.filter( ( row, current ) => current !== index );

export function moveRow( rows, from, to ) {
	const next = deleteRow( rows, from );
	next.splice( to, 0, rows[ from ] );
	return next;
}
