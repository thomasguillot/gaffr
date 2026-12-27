import { escapeHTML } from '@wordpress/escape-html';

import { getSoccerColumns } from './columns';
import { readForm } from './form';
import { readMovement } from './movement';
import { getGoalDifference, splitGoals, toNumber } from './difference';

const getKeys = ( columns ) => columns.map( ( [ key ] ) => key );

const parse = ( html ) =>
	new window.DOMParser().parseFromString( html, 'text/html' ).body;

const toText = ( element ) => element.textContent.replace( /\s+/g, ' ' ).trim();

const hasLetter = ( cell ) => /\p{L}/u.test( cell );
const hasDigit = ( cell ) => /\p{Nd}/u.test( cell );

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
		first.some( hasLetter ) &&
		! first.some(
			( cell ) =>
				hasDigit( cell ) &&
				! HEADINGS.form.split( ' ' ).includes( toHeading( cell ) )
		) &&
		rest.some( ( row ) => row.some( hasDigit ) )
		? rest
		: cells;
}

function isForm( text ) {
	const { form, isClear } = readForm( text ?? '' );
	return isClear && form !== '';
}

// A column of results has letters too.
const isFormColumn = ( cells, column ) =>
	cells.every( ( row ) => ! row[ column ] || isForm( row[ column ] ) );

const findTeamColumn = ( cells ) =>
	( cells[ 0 ] ?? [] ).findIndex(
		( _, column ) =>
			! isFormColumn( cells, column ) &&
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

// Headings that tables use, besides those of the block.
const HEADINGS = {
	team: 'team club side name squad',
	played: 'p pl pld mp gp played games matches',
	won: 'w won wins',
	drawn: 'd drawn draw draws t ties',
	lost: 'l lost losses',
	goals: 'g goals f:a gf:ga f-a gf-ga',
	for: 'gf pf f for goals-for',
	against: 'ga pa a against goals-against',
	difference: 'gd pd diff dif +/- goal-difference',
	points: 'pts pt points',
	movement: 'movement move change trend ↑↓ ▲▼ up/down',
	form: 'form last-5 last5 last-five recent-form',
};

const toHeading = ( text ) =>
	text
		.toLowerCase()
		.replaceAll( '.', '' )
		.replaceAll( '−', '-' )
		.trim()
		.replace( /\s+/g, '-' );

/**
 * Find out what the columns of a table are from its headings.
 *
 * @param {string[]} headings First row.
 * @param {Object}   labels   Headings of the block that were renamed.
 * @param {Array[]}  columns  Columns of the block. See getColumns().
 * @return {?Object} Index of each column by key, or null when they say too little.
 */
function readHeadings( headings, labels, columns ) {
	const known = Object.fromEntries(
		Object.entries( HEADINGS ).flatMap( ( [ key, names ] ) =>
			names.split( ' ' ).map( ( name ) => [ name, key ] )
		)
	);
	for ( const [ key, short, name ] of columns ) {
		for ( const text of [ short, name, labels[ key ] ].filter( Boolean ) ) {
			known[ toHeading( htmlToText( text ) ) ] = key;
		}
	}
	// Such as Driver, in a table that also has a column for the team.
	if ( labels.team ) {
		known[ toHeading( htmlToText( labels.team ) ) ] = 'team';
	}
	const found = {};
	headings.forEach( ( text, index ) => {
		const key = known[ toHeading( text ) ];
		if ( key && ! ( key in found ) ) {
			found[ key ] = index;
		}
	} );
	const { team, ...numbers } = found;
	return Object.keys( numbers ).length > 1 ? found : null;
}

/**
 * Work out the columns of a table without headings, from how many there are.
 *
 * @param {string[][]} table         Cells from the team on.
 * @param {string[]}   hiddenColumns Keys of the columns that do not show.
 * @param {string[]}   keys          Keys of all columns.
 * @return {{columns: string[], isSure: boolean}} Keys in order, and whether the
 *                                                numbers agree with them.
 */
function guessColumns( table, hiddenColumns, keys ) {
	const soccerKeys = getKeys( getSoccerColumns() );
	const isSoccer = String( keys ) === String( soccerKeys );
	const size = Math.max( ...table.map( ( row ) => row.length ) ) - 1;
	const isEvery = ( isTrue ) =>
		table.every( ( [ , ...row ] ) => isTrue( row ) );
	const isSum = isEvery( ( row ) => {
		const [ all, ...results ] = row.slice( 0, 4 ).map( toNumber );
		return all === results.reduce( ( sum, count ) => sum + count, 0 );
	} );
	const results = soccerKeys.slice( 0, 4 );

	if ( isSoccer && isEvery( ( row ) => splitGoals( row[ 4 ] ) ) ) {
		const joined = [ ...results, 'goals', 'difference', 'points' ];
		return {
			columns: joined.filter(
				( key ) => size > 6 || key !== 'difference'
			),
			isSure: isSum,
		};
	}
	if ( isSoccer && size === keys.length ) {
		return { columns: keys, isSure: isSum };
	}
	if (
		isSoccer &&
		size === keys.length - 1 &&
		isEvery( ( row ) => row.every( ( cell ) => toNumber( cell ) !== null ) )
	) {
		return {
			columns: [ ...results, 'for', 'against', 'points' ],
			isSure: isSum,
		};
	}
	const shown = keys.filter( ( key ) => ! hiddenColumns.includes( key ) );
	return {
		columns: size > shown.length ? keys : shown,
		isSure: size === shown.length,
	};
}

/**
 * Read teams from a table.
 *
 * The headings say what each column is. Without any that are known it goes by the
 * number of columns. Goals for and against in one column become two, or one for a sport
 * that has them so. A goal difference is kept only when it is not the one that the
 * table works out itself.
 *
 * @param {string[][]} cells                 Text of the cells.
 * @param {Object}     options
 * @param {string[]}   options.hiddenColumns Keys of the columns that do not show.
 * @param {Object}     options.labels        Headings that were renamed.
 * @param {Array[]}    options.allColumns    Columns of the block. See getColumns().
 * @param {boolean}    options.withMovement  Whether to read how the teams have moved.
 * @return {?{teams: Object[], isSure: boolean}} A row for each team, and whether it is
 *                                               clear what the columns are. Null for a
 *                                               table without names.
 */
export function readTeams(
	cells,
	{
		hiddenColumns = [],
		labels = {},
		allColumns = getSoccerColumns(),
		withMovement = false,
	} = {}
) {
	const table = withoutHeadings( cells );
	const teamColumn =
		Math.max( ...table.map( ( row ) => row.length ) ) > 1
			? findTeamColumn( table )
			: -1;
	if ( teamColumn === -1 ) {
		return null;
	}
	let found =
		table === cells ? null : readHeadings( cells[ 0 ], labels, allColumns );
	let isSure = true;
	if ( ! found ) {
		const keys = getKeys( allColumns );
		const from = table.map( ( row ) => row.slice( teamColumn ) );
		const hasForm =
			keys.includes( 'form' ) &&
			from[ 0 ].length > 1 &&
			isFormColumn( from, from[ 0 ].length - 1 );
		const guess = guessColumns(
			hasForm ? from.map( ( row ) => row.slice( 0, -1 ) ) : from,
			hiddenColumns,
			keys.filter( ( key ) => key !== 'form' )
		);
		isSure = guess.isSure;
		found = Object.fromEntries(
			guess.columns.map( ( key, index ) => [
				key,
				teamColumn + 1 + index,
			] )
		);
		if ( hasForm ) {
			found.form = teamColumn + from[ 0 ].length - 1;
		}
	}
	const {
		team = teamColumn,
		for: scored,
		against,
		goals,
		movement,
		...columns
	} = found;
	const keys = getKeys( allColumns );

	const teams = table.map( ( row ) => {
		const values = { team: row[ team ] ?? '' };
		const pair = splitGoals( row[ goals ] ) ?? [
			row[ scored ],
			row[ against ],
		];
		const both = pair.filter( Boolean );
		if ( keys.includes( 'goals' ) && ( row[ goals ] || both.length ) ) {
			values.goals = row[ goals ] || both.join( ':' );
		}
		[ 'for', 'against' ].forEach( ( key, index ) => {
			if ( keys.includes( key ) && pair[ index ] !== undefined ) {
				values[ key ] = pair[ index ];
			}
		} );
		for ( const key of keys ) {
			if ( key in columns && row[ columns[ key ] ] !== undefined ) {
				values[ key ] = row[ columns[ key ] ];
			}
		}
		if ( withMovement && row[ movement ] !== undefined ) {
			const read = readMovement( row[ movement ] );
			values.movement = read.movement;
			isSure = isSure && read.isClear;
		}
		if ( 'form' in values ) {
			const { form, isClear } = readForm( values.form );
			values.form = form;
			isSure = isSure && isClear;
		}
		const difference = getGoalDifference( {
			for: pair[ 0 ],
			against: pair[ 1 ],
		} );
		if ( difference && keys.includes( 'difference' ) ) {
			if ( ! keys.includes( 'for' ) ) {
				values.difference ??= difference;
			} else if (
				! values.difference ||
				toNumber( values.difference ) === toNumber( difference )
			) {
				// An earlier one that was typed would win over the new goals.
				values.difference = '';
			}
		}
		return values;
	} );
	return { teams, isSure };
}

/**
 * Fill rows from a table.
 *
 * A table without names fills the cells from the one it was pasted in, or those that its
 * headings say.
 *
 * @param {Object[]}   rows                  Rows of the standings.
 * @param {string[][]} cells                 Text of the cells.
 * @param {Object}     options               Also those of readTeams().
 * @param {number}     options.start         First row to fill.
 * @param {string}     options.column        Key of the column pasted in.
 * @param {string[]}   options.hiddenColumns Keys of the columns that do not show.
 * @return {?Object[]} New rows. Null when it is not clear what the table has.
 */
export function fillRows(
	rows,
	cells,
	{ start = 0, column = 'team', hiddenColumns = [], ...options } = {}
) {
	const next = [ ...rows ];
	const fill = ( offset, filled, values ) => {
		next[ start + offset ] = {
			team: '',
			...filled,
			...Object.fromEntries(
				Object.entries( values ).map( ( [ key, value ] ) => [
					key,
					key === 'form'
						? readForm( value ).form
						: escapeHTML( value ),
				] )
			),
		};
	};
	const read = readTeams( cells, { hiddenColumns, ...options } );

	if ( read && ! read.isSure ) {
		return null;
	}
	if ( read ) {
		read.teams.forEach( ( values, offset ) => {
			const row = rows[ start + offset ] ?? {};
			const team = escapeHTML( values.team );
			const known = rows.find( ( item ) => item.team === team );
			// The zone belongs to the position, and all else to the team.
			const own = known ?? ( row.team ? {} : row );
			fill( offset, { ...own, zone: row.zone }, values );
		} );
		return next;
	}

	const {
		labels = {},
		allColumns = getSoccerColumns(),
		withMovement = false,
	} = options;
	const columns = [ 'team', ...getKeys( allColumns ) ];
	const known = withMovement ? [ 'movement', ...columns ] : columns;
	const shown = columns.filter( ( key ) => ! hiddenColumns.includes( key ) );
	const keys = column === 'movement' ? [ column, ...shown ] : shown;
	const from = keys.indexOf( column );
	if ( from === -1 ) {
		return null;
	}
	const table = withoutHeadings( cells );
	const found =
		table === cells ? null : readHeadings( cells[ 0 ], labels, allColumns );
	const getValues = ( row ) => {
		if ( found ) {
			const { goals, ...others } = found;
			const isJoined = goals !== undefined && ! known.includes( 'goals' );
			const pair = isJoined ? splitGoals( row[ goals ] ) : [];
			return (
				pair &&
				Object.entries( isJoined ? others : found )
					.filter( ( [ key ] ) => known.includes( key ) )
					.map( ( [ key, index ] ) => [ key, row[ index ] ?? '' ] )
					.concat(
						pair.map( ( value, index ) => [
							[ 'for', 'against' ][ index ],
							value,
						] )
					)
			);
		}
		const split = row.flatMap( ( value, index ) =>
			keys[ from + index ] === 'for'
				? ( splitGoals( value ) ?? value )
				: value
		);
		return from + split.length > keys.length
			? null
			: split.map( ( value, index ) => [ keys[ from + index ], value ] );
	};
	const all = table.map( getValues );
	const texts = allColumns
		.filter( ( [ , , , , isText ] ) => isText )
		.map( ( [ key ] ) => key );
	const isClear = ( [ key, value ] ) => {
		if ( texts.includes( key ) ) {
			return true;
		}
		if ( key === 'form' ) {
			return readForm( value ).isClear;
		}
		if ( key === 'movement' ) {
			return readMovement( value ).isClear;
		}
		return ! value || hasLetter( value ) === ( key === 'team' );
	};
	if ( ! all.every( ( values ) => values?.every( isClear ) ) ) {
		return null;
	}
	all.forEach( ( values, offset ) =>
		fill(
			offset,
			rows[ start + offset ],
			Object.fromEntries(
				values.map( ( [ key, value ] ) => [
					key,
					key === 'movement' ? readMovement( value ).movement : value,
				] )
			)
		)
	);
	return next;
}
