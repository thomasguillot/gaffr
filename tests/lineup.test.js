import { describe, expect, it } from 'vitest';

import { getLines, getPlaces } from '../src/lineup/formation';
import {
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
