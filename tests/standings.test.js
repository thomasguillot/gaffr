import { beforeAll, describe, expect, it, vi } from 'vitest';

import { getSoccerColumns } from '../src/standings/columns';
import { getForm, getFormColumn, readForm } from '../src/standings/form';
import { fillRows, hasTeams, readTeams } from '../src/standings/paste';
import { deleteRow, insertRow, moveRow } from '../src/standings/rows';
import { sortRows } from '../src/standings/sort';
import changeRows from '../src/standings/updated';
import { getNamedZones } from '../src/standings/zones';

const getTeams = ( rows ) => rows.map( ( { team } ) => team );
const ROWS = [ { team: 'A' }, { team: 'B' }, { team: 'C' } ];

describe( 'standings', () => {
	it( 'keeps the zone names of a theme in a new table, and has its own without them', () => {
		const named = [
			{ slug: 'zone-1', label: 'Cup places' },
			{ slug: 'zone-2', label: '' },
		];
		const unnamed = named.map( ( zone ) => ( { ...zone, label: '' } ) );

		expect( getNamedZones( named ) ).toEqual( named );
		expect( getNamedZones( unnamed )[ 0 ].label ).toBe( 'Promotion' );
	} );

	it( 'reads a column with text next to the names', () => {
		const allColumns = [
			[ 'racing-team', 'Team', 'Team', 20, true ],
			[ 'racing-wins', 'Wins', 'Wins', 80 ],
			[ 'points', 'Pts', 'Points', null ],
		];
		const labels = { team: 'Driver' };
		const expected = [
			{ team: 'Ann', 'racing-team': 'Quillgate', points: '9' },
			{ team: 'Bob', 'racing-team': 'Varrick', points: '8' },
		];
		for ( const [ headings, ...cells ] of [
			[
				[ 'Driver', 'Team', 'Pts' ],
				[ 'Ann', 'Quillgate', '9' ],
				[ 'Bob', 'Varrick', '8' ],
			],
			[
				[ 'Team', 'Driver', 'Pts' ],
				[ 'Quillgate', 'Ann', '9' ],
				[ 'Varrick', 'Bob', '8' ],
			],
		] ) {
			expect(
				fillRows( [], [ headings, ...cells ], { allColumns, labels } )
			).toMatchObject( expected );
		}
		expect(
			fillRows( expected, [ [ 'Sunderly' ], [ 'Pellworth' ] ], {
				allColumns,
				labels,
				column: 'racing-team',
			} )?.map( ( row ) => row[ 'racing-team' ] )
		).toEqual( [ 'Sunderly', 'Pellworth' ] );
	} );

	it( 'keeps a column that is not in the paste with its team, and a zone with its position', () => {
		const rows = [
			{ team: 'Reds', points: '9', 'rugby-bonus': '5', zone: 'zone-1' },
			{ team: 'Blues', points: '8', 'rugby-bonus': '2' },
		];
		const cells = [
			[ 'Team', 'P', 'Pts' ],
			[ 'Blues', '3', '12' ],
			[ 'Greens', '3', '9' ],
		];
		const [ first, second ] = fillRows( rows, cells );
		expect( first ).toMatchObject( {
			team: 'Blues',
			'rugby-bonus': '2',
			zone: 'zone-1',
		} );
		expect( second[ 'rugby-bonus' ] ).toBeUndefined();
	} );

	it( 'pastes a table of another sport by its headings, or in the order of its columns', () => {
		const allColumns = [
			[ 'played', 'P', 'Played' ],
			[ 'rugby-bonus', 'BP', 'Bonus points' ],
			[ 'points', 'Pts', 'Points' ],
		];
		const team = {
			team: 'Reds',
			played: '9',
			'rugby-bonus': '5',
			points: '33',
		};
		const cells = [
			[ 'Team', 'Pts', 'P', 'BP' ],
			[ 'Reds', '33', '9', '5' ],
		];
		expect( fillRows( [], cells, { allColumns } ) ).toMatchObject( [
			team,
		] );
		const plain = [ [ 'Reds', '9', '5', '33' ] ];
		expect( fillRows( [], plain, { allColumns } ) ).toMatchObject( [
			team,
		] );
	} );

	it( 'sorts by points, then goal difference, and keeps ties in order', () => {
		const rows = [
			{ team: 'A', points: '10', difference: '−3' },
			{ team: 'B', points: '12', difference: '0' },
			{ team: 'C', points: '10', difference: '+4' },
			{ team: 'D', points: '10', difference: '-3' },
		];
		expect( getTeams( sortRows( rows ) ) ).toEqual( [
			'B',
			'C',
			'A',
			'D',
		] );
	} );

	it( 'sorts by the goal difference that follows from the goals, unless one is typed', () => {
		const rows = [
			{ team: 'A', points: '10', for: '9', against: '9' },
			{ team: 'B', points: '10', for: '9', against: '7' },
			{
				team: 'C',
				points: '10',
				for: '9',
				against: '1',
				difference: '-8',
			},
		];
		expect( getTeams( sortRows( rows ) ) ).toEqual( [ 'B', 'A', 'C' ] );
	} );

	it( 'sorts numbers in the digits of other scripts', () => {
		const rows = [
			{ team: 'A', points: '٩' },
			{ team: 'B', points: '١٢', difference: '+١' },
			{ team: 'C', points: '١٢', difference: '+٣' },
		];
		expect( getTeams( sortRows( rows ) ) ).toEqual( [ 'C', 'B', 'A' ] );
	} );

	it( 'reads headings above digits of other scripts', () => {
		const cells = [
			[ 'Team', 'P', 'Pts' ],
			[ 'Alder', '٣', '٧' ],
		];
		expect( fillRows( [], cells ) ).toMatchObject( [
			{ team: 'Alder', played: '٣', points: '٧' },
		] );
	} );

	it( 'inserts, moves and deletes a team without touching the others', () => {
		expect( getTeams( insertRow( ROWS, 1 ) ) ).toEqual( [
			'A',
			'',
			'B',
			'C',
		] );
		expect( getTeams( moveRow( ROWS, 0, 2 ) ) ).toEqual( [
			'B',
			'C',
			'A',
		] );
		expect( getTeams( moveRow( ROWS, 2, 1 ) ) ).toEqual( [
			'A',
			'C',
			'B',
		] );
		expect( getTeams( deleteRow( ROWS, 1 ) ) ).toEqual( [ 'A', 'C' ] );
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

describe( 'a table pasted in the standings', () => {
	it( 'skips headings and positions', () => {
		const rows = fillRows(
			[],
			[
				[ '', 'Club', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts' ],
				[ '1', 'Alder & Co', '3', '2', '1', '0', '7', '2', '+5', '7' ],
			]
		);
		expect( rows ).toEqual( [
			{
				team: 'Alder &amp; Co',
				played: '3',
				won: '2',
				drawn: '1',
				lost: '0',
				for: '7',
				against: '2',
				difference: '',
				points: '7',
			},
		] );
	} );

	const HEAD = [ 'Pos', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'Pts' ];
	const ALDER = {
		team: 'Alder',
		played: '18',
		won: '12',
		drawn: '4',
		lost: '2',
		for: '38',
		against: '15',
		difference: '',
		points: '40',
	};
	it.each( [
		[
			'headings without a goal difference',
			[ HEAD, [ '1', 'Alder', '18', '12', '4', '2', '38', '15', '40' ] ],
		],
		[
			'headings in another order, with columns the block does not have',
			[
				[
					'Club',
					'Pts',
					'Form',
					'GD',
					'GA',
					'GF',
					'L',
					'D',
					'W',
					'MP',
				],
				[ 'Alder', '40', 'W', '+23', '15', '38', '2', '4', '12', '18' ],
			],
		],
		[
			'no headings, with goals for and against',
			[ [ '1', 'Alder', '18', '12', '4', '2', '38', '15', '40' ] ],
		],
		[
			'headings and goals in one column',
			[
				[ 'Team', 'P', 'W', 'D', 'L', 'Goals', 'GD', 'Pts' ],
				[ 'Alder', '18', '12', '4', '2', '38-15', '+23', '40' ],
			],
		],
		[
			'no headings, with goals in one column',
			[ [ 'Alder', '18', '12', '4', '2', '38:15', '+23', '40' ] ],
		],
		[
			'no headings, with goals in one column and no difference',
			[ [ 'Alder', '18', '12', '4', '2', '38-15', '40' ] ],
		],
		[
			'no headings and every column',
			[ [ 'Alder', '18', '12', '4', '2', '38', '15', '+23', '40' ] ],
		],
	] )( 'puts each number in its column with %s', ( name, cells ) => {
		expect( readTeams( cells ) ).toEqual( {
			teams: [ ALDER ],
			isSure: true,
		} );
	} );

	it( 'keeps a goal difference that a league has corrected', () => {
		const { teams } = readTeams( [
			[ 'Team', 'P', 'GF', 'GA', 'GD' ],
			[ 'Alder', '2', '2', '5', '-3' ],
			[ 'Birch', '2', '3', '3', '−2' ],
		] );
		expect( teams.map( ( { difference } ) => difference ) ).toEqual( [
			'',
			'−2',
		] );
	} );

	it( 'joins goals for a sport that has them in one column, with the difference', () => {
		const allColumns = [ 'played', 'goals', 'difference' ].map( ( key ) => [
			key,
			key,
			key,
		] );
		const cells = [
			[ 'Team', 'P', 'F', 'A' ],
			[ 'Alder', '2', '40', '51' ],
		];
		expect( readTeams( cells, { allColumns } ).teams ).toEqual( [
			{ team: 'Alder', played: '2', goals: '40:51', difference: '−11' },
		] );
	} );

	it.each( [
		[
			'headings nobody knows and numbers that do not add up',
			[
				[ 'Verein', 'Sp', 'Tore', 'Pkt' ],
				[ 'Alder', '18', '38', '40' ],
			],
		],
		[
			'as many columns as the block, in another order',
			[ [ 'Alder', '40', '18', '12', '4', '2', '38:15', '+23' ] ],
		],
	] )( 'is not sure about %s', ( name, cells ) => {
		expect( readTeams( cells ).isSure ).toBe( false );
	} );

	it( 'fills only the columns that show when it has no more than those', () => {
		const hiddenColumns = [ 'won', 'drawn', 'lost', 'for', 'against' ];
		expect(
			fillRows( [], [ [ 'Alder', '3', '+5', '7' ] ], { hiddenColumns } )
		).toEqual( [
			{ team: 'Alder', played: '3', difference: '+5', points: '7' },
		] );
	} );

	it( 'keeps a crest with its team and a zone with its position', () => {
		const crest = { id: 1, url: 'alder.png' };
		const rows = [
			{ team: 'Alder', crest, highlight: true, zone: 'zone-1' },
			{ team: 'Birch', zone: '' },
		];
		const filled = fillRows( rows, [
			[ 'Team', 'P', 'Pts' ],
			[ 'Birch', '4', '7' ],
			[ 'Alder', '3', '6' ],
		] );
		expect( filled ).toEqual( [
			{ team: 'Birch', played: '4', points: '7', zone: 'zone-1' },
			{
				team: 'Alder',
				played: '3',
				points: '6',
				zone: '',
				crest,
				highlight: true,
			},
		] );
	} );

	it( 'fills numbers from the cell it was pasted in', () => {
		const filled = fillRows( ROWS, [ [ '4', '2' ] ], {
			start: 1,
			column: 'lost',
		} );
		expect( filled[ 1 ] ).toEqual( { team: 'B', lost: '4', for: '2' } );
		expect( filled[ 0 ] ).toBe( ROWS[ 0 ] );
	} );

	it( 'splits goals that share a cell among the numbers', () => {
		const [ row ] = fillRows(
			[ { team: 'A' } ],
			[ [ '4', '38:15', '+9' ] ],
			{
				column: 'lost',
			}
		);
		expect( row ).toEqual( {
			team: 'A',
			lost: '4',
			for: '38',
			against: '15',
			difference: '+9',
		} );
	} );

	it.each( [
		[
			'headings nobody knows',
			[
				[ 'Verein', 'Sp', 'Tore', 'Pkt' ],
				[ 'Alder', '18', '38', '40' ],
			],
		],
		[
			'a column too many before the results',
			[
				[
					'Alder',
					'9',
					'4',
					'3',
					'2',
					'8',
					'7',
					'+1',
					'15',
					'Q',
					'WWD',
				],
			],
		],
		[
			'results that nobody can read',
			[
				[ 'Team', 'P', 'Form' ],
				[ 'Alder', '9', 'WW?XD' ],
			],
		],
		[ 'more cells than there are columns', [ [ '1', '2', '3', '4' ] ] ],
		[
			'words among the numbers',
			[
				[ 'live', '2' ],
				[ '3', '4' ],
			],
		],
	] )( 'is left alone with %s', ( name, cells ) => {
		const allColumns = [ ...getSoccerColumns(), getFormColumn() ];
		expect(
			fillRows( ROWS, cells, { allColumns, column: 'difference' } )
		).toBeNull();
	} );

	it( 'never takes results for the names of teams', () => {
		const allColumns = [ ...getSoccerColumns(), getFormColumn() ];
		const cells = [
			[ '71', 'WWWWW' ],
			[ '72', 'LLLLL' ],
		];
		const expected = [
			{ team: 'A', points: '71', form: 'WWWWW' },
			{ team: 'B', points: '72', form: 'LLLLL' },
			{ team: 'C' },
		];
		const options = { allColumns, column: 'points' };
		expect( hasTeams( cells ) ).toBe( false );
		expect( fillRows( ROWS, cells, options ) ).toEqual( expected );
		expect(
			fillRows( ROWS, [ [ 'Pts', 'Form' ], ...cells ], {
				...options,
				column: 'played',
			} )
		).toEqual( expected );
	} );

	it( 'does not fill a column that is off, and never numbers as names', () => {
		const cells = [
			[ 'P', 'Pts', 'Form' ],
			[ '3', '7', 'WDW' ],
		];
		expect( fillRows( ROWS, cells )[ 0 ] ).toEqual( {
			team: 'A',
			played: '3',
			points: '7',
		} );
		expect( fillRows( ROWS, [ [ '3', '7' ] ] ) ).toBeNull();
	} );

	it( 'needs names to become standings', () => {
		expect(
			hasTeams( [
				[ 'Team', 'P' ],
				[ 'Alder', '3' ],
			] )
		).toBe( true );
		expect(
			hasTeams( [
				[ 'Year', 'Total' ],
				[ '2020', '3' ],
			] )
		).toBe( false );
	} );
} );

describe( 'the last results of a team', () => {
	it.each( [
		[ 'WWDLW', 'WWDLW', true ],
		[ 'w, w d-l', 'WWDL', true ],
		[ 'WWDLWL', 'WDLWL', true ],
		[ 'W?XD', 'WD', false ],
		[ 'Won Won Drawn Lost Won', 'WWDLW', true ],
		[ 'W Win D Draw L Loss', 'WDL', true ],
		[ 'W Result Win D Result Draw', 'WD', true ],
		[ 'W Win D Loss', 'WL', false ],
	] )( 'are read from %s', ( typed, form, isClear ) => {
		expect( readForm( typed ) ).toEqual( { form, isClear } );
	} );

	it( 'are at most five on the page, the newest ones', () => {
		expect( getForm( 'LWWDLW' ) ).toEqual( [
			'win',
			'win',
			'draw',
			'loss',
			'win',
		] );
	} );

	it.each( [
		[
			'headings',
			[
				[ 'Team', 'P', 'Pts', 'Last 5' ],
				[ 'Alder', '3', '7', 'w d w' ],
			],
			{ team: 'Alder', played: '3', points: '7', form: 'WDW' },
		],
		[
			'no headings',
			[
				[ 'Alder', '3', '2', '1', '0', '7', '2', '+5', '7', 'WDW' ],
				[ 'Birch', '3', '0', '1', '2', '2', '7', '-5', '1', 'LDL' ],
			],
			{
				team: 'Alder',
				played: '3',
				won: '2',
				drawn: '1',
				lost: '0',
				for: '7',
				against: '2',
				difference: '',
				points: '7',
				form: 'WDW',
			},
		],
	] )( 'are pasted from a table with %s', ( name, cells, expected ) => {
		const allColumns = [ ...getSoccerColumns(), getFormColumn() ];
		expect( readTeams( cells, { allColumns } ) ).toMatchObject( {
			isSure: true,
		} );
		expect( readTeams( cells, { allColumns } ).teams[ 0 ] ).toEqual(
			expected
		);
	} );
} );

describe( 'the moment at which a table changed', () => {
	const before = [ { team: 'A', points: '1' }, { team: 'B' }, { team: '' } ];
	const [ a, b, empty ] = before;

	it.each( [
		[ 'a number', [ { ...a, points: '4' }, b, empty ] ],
		[ 'the order', [ b, a, empty ] ],
		[ 'a team less', [ a, empty ] ],
	] )( 'is saved with %s', ( name, rows ) => {
		const changes = changeRows( before, rows );
		expect( changes.rows ).toBe( rows );
		expect( Date.now() / 1000 - changes.updated ).toBeLessThan( 5 );
	} );

	it.each( [
		[
			'a zone, a crest and a highlight',
			[
				{ ...a, zone: 'zone-1', crest: { id: 1 }, highlight: true },
				b,
				empty,
			],
		],
		[ 'an empty row', [ a, b, empty, { team: '' } ] ],
		[ 'the same numbers', [ { points: '1', team: 'A' }, b, empty ] ],
	] )( 'stays with %s', ( name, rows ) => {
		expect( changeRows( before, rows ) ).toEqual( { rows } );
	} );
} );
