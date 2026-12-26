const PRIORITIES = {
	difference: 90,
	played: 80,
	won: 70,
	drawn: 70,
	lost: 70,
	for: 40,
	against: 40,
	goals: 40,
};

/**
 * Get the class that hides each column until the table has room for it.
 *
 * Mirrors gaffr_get_standings_room() and gaffr_render_standings() in
 * includes/blocks/standings.php.
 *
 * @param {Array[]} columns Columns that are on, without the last results. See getColumns().
 * @return {{classes: Object, room: number}} Classes keyed by column, and the number of
 *         columns that all of them take.
 */
export function getRoom( columns ) {
	const priorities = columns.map( ( [ key, , , priority ], index ) => [
		key,
		key === 'points'
			? 100
			: ( priority ?? PRIORITIES[ key ] ?? 60 - index / 100 ),
	] );
	const classes = {};
	let room = 0;
	priorities.forEach( ( [ key, priority ] ) => {
		const count = priorities
			.filter( ( [ , other ] ) => other >= priority )
			.reduce(
				( sum, [ other ] ) => sum + ( other === 'goals' ? 2 : 1 ),
				0
			);
		room = Math.max( room, count );
		classes[ key ] =
			count > 1 ? ' gaffr-standings__room--' + Math.min( 16, count ) : '';
	} );
	return { classes, room };
}
