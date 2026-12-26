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
 * Get the narrowest block, in em, in which a number of columns fits next to the teams.
 *
 * Mirrors gaffr_get_standings_width() in includes/blocks/standings.php.
 *
 * @param {number}  count             Number of columns.
 * @param {Object}  [extras]          What else takes room.
 * @param {boolean} [extras.movement] Whether there are marks for movement.
 * @param {boolean} [extras.crests]   Whether there are crests.
 * @param {boolean} [extras.form]     Whether the last results have a column.
 * @return {number} Width.
 */
export function getWidth( count, { movement, crests, form } = {} ) {
	const columns = count + ( form ? 1 : 0 );
	const size =
		9.5 +
		1.55 * count +
		( form ? 6 : 0 ) +
		( movement ? 1.15 : 0 ) +
		( crests ? 2 : 0 ) +
		( count > 3 || form ? 2.5 : 0 );
	let width = 11;
	while ( width < 60 ) {
		const text = Math.max( 0.8125, Math.min( 1, 0.55 + 0.018 * width ) );
		const gap = Math.max( 0.45, Math.min( 0.7, 0.03 * width ) );
		if ( size * text + 1.1 + columns * gap <= width ) {
			break;
		}
		width += width < 24 ? 1 : 2;
	}
	return width;
}

/**
 * Get the classes that hide each column until the table has room for it.
 *
 * Mirrors gaffr_get_standings_room() and gaffr_render_standings() in
 * includes/blocks/standings.php.
 *
 * @param {Array[]} columns Columns that are on, without the last results. See getColumns().
 * @param {Object}  extras  What else takes room. See getWidth().
 * @return {{columns: Object, form: string}} Classes keyed by column, and the one for a
 *         table with the last results.
 */
export function getRoomClasses( columns, extras ) {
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
			count > 1
				? ' gaffr-standings__room--' + getWidth( count, extras )
				: '';
	} );
	return {
		columns: classes,
		form:
			' gaffr-standings__table--form-' +
			getWidth( room, { ...extras, form: true } ),
	};
}
