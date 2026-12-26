import { beforeAll, describe, expect, it, vi } from 'vitest';

import { fillRows, hasTeams, readTeams } from '../src/standings/paste';
import { deleteRow, insertRow, moveRow } from '../src/standings/rows';
import { sortRows } from '../src/standings/sort';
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
	it( 'skips headings and positions, and joins goals for and against', () => {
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
				goals: '7:2',
				difference: '+5',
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
		goals: '38:15',
		difference: '+23',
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
			'no headings, with goals in one column',
			[ [ 'Alder', '18', '12', '4', '2', '38:15', '+23', '40' ] ],
		],
	] )( 'puts each number in its column with %s', ( name, cells ) => {
		expect( readTeams( cells ) ).toEqual( {
			teams: [ ALDER ],
			isSure: true,
		} );
	} );

	it( 'works out a goal difference below and at zero', () => {
		const { teams } = readTeams( [
			HEAD,
			[ '1', 'Alder', '2', '0', '1', '1', '2', '5', '1' ],
			[ '2', 'Birch', '2', '1', '0', '1', '3', '3', '3' ],
		] );
		expect( teams.map( ( { difference } ) => difference ) ).toEqual( [
			'−3',
			'0',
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
		const hiddenColumns = [ 'won', 'drawn', 'lost', 'goals' ];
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
			[ 'Birch', '4' ],
			[ 'Alder', '3' ],
		] );
		expect( filled ).toEqual( [
			{ team: 'Birch', played: '4', zone: 'zone-1' },
			{ team: 'Alder', played: '3', zone: '', crest, highlight: true },
		] );
	} );

	it( 'fills numbers from the cell it was pasted in', () => {
		const filled = fillRows( ROWS, [ [ '4', '2' ] ], {
			start: 1,
			column: 'lost',
		} );
		expect( filled[ 1 ] ).toEqual( { team: 'B', lost: '4', goals: '2' } );
		expect( filled[ 0 ] ).toBe( ROWS[ 0 ] );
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
