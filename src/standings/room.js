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
 * Count for how many columns with a number each one with text takes room.
 *
 * Mirrors gaffr_get_text_sizes() in includes/blocks/standings.php.
 *
 * @param {Array[]}  columns Columns that are on. See getColumns().
 * @param {Object[]} rows    Rows of the table.
 * @param {Object}   labels  Headings that were renamed.
 * @param {Function} toText  Turns a saved value into text.
 * @return {Object} Numbers keyed by column.
 */
export const getTextSizes = ( columns, rows, labels, toText ) =>
	Object.fromEntries(
		columns
			.filter( ( [ , , , , isText ] ) => isText )
			.map( ( [ key, short ] ) => {
				const texts = [
					toText( labels[ key ] ) || short,
					...rows.map( ( row ) => toText( row[ key ] ) ),
				];
				const longest = Math.max(
					...texts.map( ( text ) => [ ...text ].length )
				);
				return [ key, Math.max( 1, Math.ceil( 0.24 * longest ) ) ];
			} )
	);

/**
 * Get the classes that hide each column until the table has room for it.
 *
 * Mirrors gaffr_get_standings_room() and gaffr_render_standings() in
 * includes/blocks/standings.php.
 *
 * @param {Array[]} columns Columns that are on, without the last results. See getColumns().
 * @param {Object}  extras  What else takes room. See getWidth().
 * @param {Object}  sizes   For how many columns one with text takes room. See getTextSizes().
 * @return {{columns: Object, form: string, widths: Object}} Classes keyed by column, the one
 *         for a table with the last results, and the widths behind the first. 0 for always.
 */
export function getRoomClasses( columns, extras, sizes = {} ) {
	const priorities = columns.map( ( [ key, , , priority ], index ) => [
		key,
		key === 'points'
			? 100
			: ( priority ?? PRIORITIES[ key ] ?? 60 - index / 100 ),
	] );
	const classes = {};
	const widths = {};
	let room = 0;
	priorities.forEach( ( [ key, priority ] ) => {
		const count = priorities
			.filter( ( [ , other ] ) => other >= priority )
			.reduce(
				( sum, [ other ] ) =>
					sum + ( sizes[ other ] ?? ( other === 'goals' ? 2 : 1 ) ),
				0
			);
		room = Math.max( room, count );
		widths[ key ] = count > 1 ? getWidth( count, extras ) : 0;
		classes[ key ] =
			( widths[ key ]
				? ' gaffr-standings__room--' + widths[ key ]
				: '' ) + ( key in sizes ? ' is-text' : '' );
	} );
	return {
		columns: classes,
		widths,
		form:
			' gaffr-standings__table--form-' +
			getWidth( room, { ...extras, form: true } ),
	};
}
