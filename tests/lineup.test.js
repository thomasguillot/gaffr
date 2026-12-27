import { describe, expect, it } from 'vitest';

import { getLines, getPlaces } from '../src/lineup/formation';
import { fillLineup, readTeamSheet } from '../src/lineup/team-sheet';
import {
	findSaved,
	fitPlayers,
	getCaptain,
	swapPlayers,
	toggleCaptain,
} from '../src/lineup/players';

describe( 'lineup', () => {
	it( 'puts a goalkeeper behind the formation', () => {
		expect( getLines( '4-3-3', true ) ).toEqual( [ 1, 4, 3, 3 ] );
		expect( getLines( '2-1-2', false ) ).toEqual( [ 2, 1, 2 ] );
	} );

	it( 'places the first player at the back and the last at the front', () => {
		const places = getPlaces( '4-4-2', true, 11 );
		expect( places ).toHaveLength( 11 );
		expect( places[ 0 ] ).toEqual( { x: 50, y: 90 } );
		expect( places[ 10 ] ).toEqual( { x: 75, y: 10 } );
	} );

	it( 'finds room for more players than the formation has', () => {
		expect( getPlaces( '1-1', false, 5 ) ).toHaveLength( 5 );
	} );

	it( 'gives an empty place none of what a substitute has', () => {
		const list = [ 'first starter', 'first substitute' ];
		expect( findSaved( list, 0, 3, 1 ) ).toBe( 'first starter' );
		expect( findSaved( list, 1, 3, 1 ) ).toBeUndefined();
		expect( findSaved( list, 3, 3, 1 ) ).toBe( 'first substitute' );
	} );

	it( 'drops empty places but no players when a formation gets smaller', () => {
		const empty = { number: '', name: '', note: '' };
		const players = [ { name: 'A' }, empty, { name: 'C' }, empty ];
		expect( fitPlayers( players, 2 ) ).toEqual( players.slice( 0, 3 ) );
		expect( fitPlayers( [ { name: 'A' } ], 2 ) ).toEqual( [
			{ name: 'A' },
			empty,
		] );
	} );

	it( 'swaps the last player on the pitch with the first substitute', () => {
		expect(
			swapPlayers(
				[ { name: 'A' }, { name: 'B' } ],
				[ { name: 'C' } ],
				1,
				2
			)
		).toEqual( {
			players: [ { name: 'A' }, { name: 'C' } ],
			bench: [ { name: 'B' } ],
		} );
	} );

	it( 'moves the armband between the pitch and the bench', () => {
		const players = [ { name: 'A' }, { name: 'B', captain: true } ];
		const bench = [ { name: 'C', note: '52' } ];
		expect( toggleCaptain( players, bench, 2 ) ).toEqual( {
			players: [ { name: 'A' }, { name: 'B' } ],
			bench: [ { name: 'C', note: '52', captain: true } ],
		} );
	} );

	it( 'takes the armband back from the captain', () => {
		expect(
			toggleCaptain( [ { name: 'A', captain: true } ], [], 0 )
		).toEqual( { players: [ { name: 'A' } ], bench: [] } );
	} );

	it( 'keeps the armband on the player in a swap', () => {
		const { players, bench } = swapPlayers(
			[ { name: 'A' }, { name: 'B', captain: true } ],
			[ { name: 'C' } ],
			1,
			2
		);
		expect( getCaptain( [ ...players, ...bench ] ) ).toBe( 2 );
	} );

	it( 'has no captain when the value is not true', () => {
		expect( getCaptain( [ { captain: 'no' }, { captain: 1 }, {} ] ) ).toBe(
			-1
		);
	} );
} );

describe( 'a team sheet pasted in a lineup', () => {
	it.each( [
		[ '1 Pip Stone', '1', 'Pip Stone' ],
		[ '10. Al Grey', '10', 'Al Grey' ],
		[ '#7) Bo Reed', '7', 'Bo Reed' ],
		[ '9 - Cal Wood', '9', 'Cal Wood' ],
		[ '4\tDi Morvy', '4', 'Di Morvy' ],
		[ 'Ed Vale 23', '23', 'Ed Vale' ],
		[ 'Fay & Co', '', 'Fay &amp; Co' ],
	] )( 'reads "%s"', ( line, number, name ) => {
		const { players } = readTeamSheet( line + '\nOther' );
		expect( players[ 0 ] ).toEqual( { number, name } );
	} );

	it( 'takes a list of numbers for the shirts of the players who are there', () => {
		const current = [
			{ name: 'A', number: '1', goals: 1 },
			{ name: 'B', note: 'on loan', captain: true },
		];
		const sheet = readTeamSheet( '21\n#22.\n23' );
		expect( fillLineup( current, [], sheet, 0, true ) ).toMatchObject( {
			players: [
				{ name: 'A', number: '21', goals: 1 },
				{ name: 'B', number: '22', note: 'on loan', captain: true },
			],
			bench: [ { name: '', number: '23', note: '' } ],
		} );
	} );

	it( 'leaves a player alone at a gap in a column of numbers', () => {
		const current = [
			{ name: 'A' },
			{ name: 'B', number: '2' },
			{ name: 'C' },
		];
		const sheet = readTeamSheet(
			'21\r\n\r\n23\r\n\r\nSubs\r\n\r\n24 (C)\r\n'
		);
		const filled = fillLineup( current, [], sheet, 0, true );
		expect( filled.players ).toMatchObject( [
			{ name: 'A', number: '21' },
			{ name: 'B', number: '2' },
			{ name: 'C', number: '23' },
		] );
		expect( filled.bench ).toEqual( [
			{ name: '', note: '', number: '24', captain: true },
		] );
		expect( filled.left ).toBe( 0 );

		const added = fillLineup(
			current,
			[],
			readTeamSheet( '1\n\n3' ),
			3,
			true
		);
		expect( added.bench.map( ( { number } ) => number ) ).toEqual( [
			'1',
			'',
			'3',
		] );
	} );

	it( 'reads numbers as before when the list has names too', () => {
		const { players } = readTeamSheet( '21\n22 Ann' );
		expect( players.map( ( { name } ) => name ) ).toEqual( [
			'21',
			'Ann',
		] );
	} );

	it( 'leaves a single line to the field', () => {
		expect( readTeamSheet( '1 Pip Stone\n' ) ).toBeNull();
	} );

	const names = ( list ) => list.map( ( { name } ) => name ).join();
	const pitch = [ { name: 'A', number: '1' }, { name: 'B' }, { name: 'C' } ];

	it( 'goes on with the bench after the last place on the pitch', () => {
		const sheet = readTeamSheet( 'X\nY\nZ' );
		const filled = fillLineup( pitch, [ { name: '' } ], sheet, 1, true );
		expect( names( filled.players ) ).toBe( 'A,X,Y' );
		expect( names( filled.bench ) ).toBe( 'Z' );
	} );

	it( 'puts those after a heading on the bench, however few start', () => {
		const sheet = readTeamSheet( '1 X (C)\nSubstitutes:\n12 Y' );
		const filled = fillLineup( pitch, [], sheet, 0, true );
		expect( names( filled.players ) ).toBe( 'X,B,C' );
		expect( filled.players[ 0 ].captain ).toBe( true );
		expect( filled.bench ).toEqual( [
			{ number: '12', name: 'Y', note: '' },
		] );
	} );

	it( 'says how many have no place when the bench cannot grow', () => {
		const sheet = readTeamSheet( 'V\nW\nX\nY\nZ' );
		const filled = fillLineup( pitch, [ { name: 'D' } ], sheet, 0, false );
		expect( names( filled.bench ) ).toBe( 'Y' );
		expect( filled.left ).toBe( 1 );
	} );

	it( 'keeps goals with a player who was there already, and with nobody else', () => {
		const current = [
			{ name: 'A', goals: 1 },
			{ name: 'B', goals: 2 },
		];
		const sheet = readTeamSheet( '5 A\n6 X' );
		expect( fillLineup( current, [], sheet, 0, true ).players ).toEqual( [
			{ number: '5', name: 'A', note: '', goals: 1 },
			{ number: '6', name: 'X', note: '' },
		] );
	} );
} );
