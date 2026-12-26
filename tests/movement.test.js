import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
	changePlayed,
	getMovementLabel,
	getMovements,
	readMovement,
	toMovementText,
} from '../src/standings/movement';
import { fillRows } from '../src/standings/paste';
import { deleteRow, insertRow } from '../src/standings/rows';
import changeRows from '../src/standings/updated';

const start = ( ...played ) => ( {
	rows: played.map( ( count, index ) => ( {
		team: 'ABCDE'[ index ],
		played: String( count ),
	} ) ),
	rounds: [],
} );
const play = ( table, team, played ) =>
	changePlayed( table, ( rows ) =>
		rows.map( ( row ) =>
			row.team === team ? { ...row, played: String( played ) } : row
		)
	);
const order = ( table, teams ) => ( {
	...table,
	rows: Array.from( teams, ( team ) =>
		table.rows.find( ( row ) => row.team === team )
	),
} );
const read = ( { rows } ) =>
	rows
		.map(
			( { team }, index ) =>
				team +
				( toMovementText( getMovements( rows )[ index ] ) || '?' )
		)
		.join( ' ' );

describe( 'how teams have moved', () => {
	it( 'is not guessed before a round has started', () => {
		expect( read( start( 17, 17, 17 ) ) ).toBe( 'A? B? C?' );
		expect( read( play( start( 0, 0 ), 'A', 1 ) ) ).toBe( 'A? B?' );
	} );

	it( 'is not made up while a new table is typed, in any order', () => {
		const names = 'ABCDE';
		let table = {
			rows: Array.from( names, ( team ) => ( { team } ) ),
			rounds: [],
		};
		[ 17, 18, 18, 17, 19 ].forEach( ( count, index ) => {
			table = play( table, names[ index ], count );
			// A correction, with teams still to come.
			table = play( table, 'A', index < 4 ? 17 + index : 17 );
		} );
		expect( table.rounds ).toEqual( [] );
		expect( read( order( table, 'EDCBA' ) ) ).toBe( 'E? D? C? B? A?' );
	} );

	it( 'goes on when a team is added in the middle of a season', () => {
		const add = ( table ) => ( {
			...table,
			rows: [ ...table.rows, { team: 'E' } ],
		} );
		let table = add( order( play( start( 17, 17 ), 'B', 18 ), 'BA' ) );
		expect( read( play( table, 'E', 19 ) ) ).toBe( 'B+1 A−1 E?' );
		table = order( play( table, 'A', 19 ), 'ABE' );
		expect( read( table ) ).toBe( 'A+1 B−1 E0' );
	} );

	it( 'compares with the order before the round while its results come in', () => {
		let table = play( start( 17, 17, 16 ), 'C', 17 );
		expect( read( table ) ).toBe( 'A? B? C?' );
		table = order( play( table, 'C', 18 ), 'CAB' );
		expect( read( table ) ).toBe( 'C+2 A−1 B−1' );
		table = order( play( table, 'B', 18 ), 'CBA' );
		table = play( table, 'A', 18 );
		expect( read( table ) ).toBe( 'C+2 B0 A−2' );
		table = play( table, 'A', 19 );
		expect( read( table ) ).toBe( 'C0 B0 A0' );
	} );

	it( 'brings back the round before after a number that was too high', () => {
		let table = order( play( start( 17, 17 ), 'B', 18 ), 'BA' );
		table = play( table, 'A', 19 );
		expect( read( table ) ).toBe( 'B0 A0' );
		expect( read( play( table, 'A', 18 ) ) ).toBe( 'B+1 A−1' );
	} );

	it( 'starts a new season without any', () => {
		let table = order( play( start( 37, 37 ), 'B', 38 ), 'BA' );
		table = play( play( table, 'A', 0 ), 'B', 1 );
		expect( read( table ) ).toBe( 'B? A?' );
		expect( table.rows.some( ( { was } ) => was ) ).toBe( false );
		expect( read( order( play( table, 'A', 2 ), 'AB' ) ) ).toBe(
			'A+1 B−1'
		);
	} );

	it( 'leaves out a team that is new, and does not count one that left', () => {
		const table = order( play( start( 5, 5, 5, 5 ), 'D', 6 ), 'DABC' );
		const joined = insertRow( table.rows, 1 ).map( ( row ) =>
			row.team ? row : { ...row, team: 'E' }
		);
		expect( read( { rows: joined } ) ).toBe( 'D+3 E? A−1 B−1 C−1' );
		expect( read( { rows: deleteRow( table.rows, 0 ) } ) ).toBe(
			'A0 B0 C0'
		);
	} );

	it( 'has what was typed until the next round', () => {
		const table = play( start( 5, 5, 5 ), 'A', 6 );
		table.rows[ 0 ].movement = '-4';
		table.rows[ 1 ].movement = '+';
		expect( read( table ) ).toBe( 'A−4 B▲ C0' );
		expect( read( play( table, 'B', 6 ) ) ).toBe( 'A−4 B▲ C0' );
		expect( read( play( table, 'B', 7 ) ) ).toBe( 'A0 B0 C0' );
	} );

	it( 'is no change of the table by itself', () => {
		const { rows } = start( 5, 5 );
		const remembered = rows.map( ( row ) => ( { ...row, was: [ 1 ] } ) );
		expect( changeRows( rows, remembered ).updated ).toBeUndefined();
	} );
} );

// The real one needs a browser.
beforeAll( () =>
	vi.stubGlobal( 'window', {
		DOMParser: class {
			parseFromString = ( textContent ) => ( { body: { textContent } } );
		},
	} )
);

describe( 'a pasted table', () => {
	const paste = ( cells, options ) =>
		changePlayed( start( 5, 5, 5 ), ( rows ) =>
			fillRows( rows, cells, options )
		);
	const cells = [
		[ 'Team', 'P', 'Pts' ],
		[ 'C', '6', '9' ],
		[ 'A', '6', '8' ],
		[ 'New', '6', '7' ],
	];
	const withArrows = cells.map( ( row, index ) => [
		[ 'Movement', '▲', '▼ 2', '–' ][ index ],
		...row,
	] );

	it( 'starts a round, and finds the teams by their names', () => {
		expect( read( paste( cells ) ) ).toBe( 'C+1 A−1 New?' );
	} );

	it( 'brings its movements only when the table shows them', () => {
		const getTyped = ( withMovement ) =>
			paste( withArrows, { withMovement } ).rows.map(
				( { movement } ) => movement
			);
		expect( getTyped( true ) ).toEqual( [ '+', '-2', '0' ] );
		expect( getTyped( false ) ).toEqual( [
			undefined,
			undefined,
			undefined,
		] );
	} );

	it( 'fills the marks from the one it was pasted in', () => {
		const fill = ( column, values ) =>
			fillRows(
				start( 5, 5, 5 ).rows,
				values.map( ( value ) => [ value ] ),
				{ column, withMovement: true }
			);
		const getTyped = ( values ) =>
			fill( 'movement', values ).map( ( { movement } ) => movement );
		expect( getTyped( [ '+2', '-1', '0' ] ) ).toEqual( [
			'+2',
			'-1',
			'0',
		] );
		expect( getTyped( [ '▲', '▼ 2', '=' ] ) ).toEqual( [ '+', '-2', '0' ] );
		expect( Object.keys( fill( 'movement', [ '+2', '0' ] )[ 0 ] ) ).toEqual(
			[ 'team', 'played', 'movement' ]
		);
		expect( fill( 'nothing', [ '1', '2' ] ) ).toBeNull();
	} );

	it( 'changes nothing when a movement cannot be read', () => {
		const unclear = withArrows.map( ( [ move, ...row ] ) => [
			move === '▲' ? 'new' : move,
			...row,
		] );
		expect( paste( unclear, { withMovement: true } ) ).toBeNull();
	} );
} );

describe( 'a movement that is typed', () => {
	it.each( [
		[ '+2', '+2', true ],
		[ '2', '+2', true ],
		[ '−1', '-1', true ],
		[ '-', '0', true ],
		[ '=', '0', true ],
		[ '▼ 3', '-3', true ],
		[ '↑', '+', true ],
		[ '', '', true ],
		[ 'up', '', false ],
	] )( 'is read from "%s"', ( typed, movement, isClear ) => {
		expect( readMovement( typed ) ).toEqual( { movement, isClear } );
	} );

	it( 'is said with the number of places', () => {
		const say = ( direction, places ) =>
			getMovementLabel( { direction, places } );
		expect( [
			say( 'up', 2 ),
			say( 'down', 1 ),
			say( 'same', 0 ),
			say( 'up', null ),
		] ).toEqual( [ 'Up 2 places', 'Down 1 place', 'No change', 'Up' ] );
	} );
} );
