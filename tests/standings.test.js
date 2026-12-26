import { describe, expect, it } from 'vitest';

import { fillRows, hasTeams } from '../src/standings/paste';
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
