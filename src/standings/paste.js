import { escapeHTML } from '@wordpress/escape-html';

import { COLUMN_KEYS } from './columns';

const parse = ( html ) =>
	new window.DOMParser().parseFromString( html, 'text/html' ).body;

const toText = ( element ) => element.textContent.replace( /\s+/g, ' ' ).trim();

const hasLetter = ( cell ) => /\p{L}/u.test( cell );
const hasDigit = ( cell ) => /\d/.test( cell );

export const htmlToText = ( html ) => toText( parse( String( html ?? '' ) ) );

/**
 * Read a table from the clipboard.
 *
 * @param {DataTransfer} clipboard Clipboard data of a paste event.
 * @return {string[][]|null} Text of the cells, or null when the clipboard has
 *                           anything else, or a single cell.
 */
export function readTable( clipboard ) {
	const body = parse( clipboard.getData( 'text/html' ) );
	const table = body.querySelector( 'table' );
	let cells;
	if ( table ) {
		cells = Array.from( table.rows, ( row ) =>
			Array.from( row.cells, toText )
		);
		body.querySelectorAll( 'style, script' ).forEach( ( element ) =>
			element.remove()
		);
		table.remove();
		if ( toText( body ) || body.querySelector( 'table' ) ) {
			return null;
		}
	} else {
		cells = clipboard
			.getData( 'text/plain' )
			.replace( /[\r\n]+$/, '' )
			.split( /\r?\n/ )
			.map( ( line ) =>
				line.split( '\t' ).map( ( cell ) => cell.trim() )
			);
		if ( ! cells.some( ( row ) => row.length > 1 ) ) {
			return null;
		}
	}
	cells = cells.filter( ( row ) => row.some( Boolean ) );
	return cells.flat().length > 1 ? cells : null;
}

function withoutHeadings( cells ) {
	const [ first, ...rest ] = cells;
	return rest.length &&
		! first.some( hasDigit ) &&
		rest.some( ( row ) => row.some( hasDigit ) )
		? rest
		: cells;
}

const findTeamColumn = ( cells ) =>
	( cells[ 0 ] ?? [] ).findIndex(
		( _, column ) =>
			cells.filter( ( row ) => hasLetter( row[ column ] ?? '' ) ).length >
			cells.length / 2
	);

/**
 * Whether a table has a column of names.
 *
 * @param {string[][]} cells Text of the cells.
 * @return {boolean} Whether it can be made into standings.
 */
export const hasTeams = ( cells ) =>
	findTeamColumn( withoutHeadings( cells ) ) !== -1;

/**
 * Fill rows from a table.
 *
 * The first column with names is the team. The rest fill the columns in order,
 * whatever the headings are. A table without names fills the cells from the one
 * it was pasted in.
 *
 * @param {Object[]}   rows                  Rows of the standings.
 * @param {string[][]} cells                 Text of the cells.
 * @param {Object}     options
 * @param {number}     options.start         First row to fill.
 * @param {string}     options.column        Key of the column pasted in.
 * @param {string[]}   options.hiddenColumns Keys of the columns that do not show.
 * @return {Object[]} New rows.
 */
export function fillRows(
	rows,
	cells,
	{ start = 0, column = 'team', hiddenColumns = [] } = {}
) {
	const table = withoutHeadings( cells );
	const width = Math.max( ...table.map( ( row ) => row.length ) );
	const shown = COLUMN_KEYS.filter(
		( key ) => ! hiddenColumns.includes( key )
	);
	const teamColumn = width > 1 ? findTeamColumn( table ) : -1;
	const next = [ ...rows ];

	table.forEach( ( cellsInRow, offset ) => {
		const row = rows[ start + offset ] ?? {};
		let keys = [ 'team', ...shown ];
		let values = cellsInRow;
		let filled = row;

		if ( teamColumn === -1 ) {
			keys = keys.slice( keys.indexOf( column ) );
		} else {
			values = cellsInRow.slice( teamColumn );
			// Most tables have goals for and against in a column each.
			if ( width - teamColumn === COLUMN_KEYS.length + 2 ) {
				const goals = values
					.slice( 5, 7 )
					.filter( Boolean )
					.join( ':' );
				values = [
					...values.slice( 0, 5 ),
					goals,
					...values.slice( 7 ),
				];
			}
			if ( values.length > keys.length ) {
				keys = [ 'team', ...COLUMN_KEYS ];
			}
			const team = escapeHTML( values[ 0 ] ?? '' );
			const known = rows.find( ( item ) => item.team === team );
			const { crest, highlight } = known ?? ( row.team ? {} : row );
			filled = { ...row, crest, highlight };
		}

		next[ start + offset ] = {
			team: '',
			...filled,
			...Object.fromEntries(
				keys
					.slice( 0, values.length )
					.map( ( key, index ) => [
						key,
						escapeHTML( values[ index ] ),
					] )
			),
		};
	} );
	return next;
}
