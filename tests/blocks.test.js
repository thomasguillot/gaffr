import { describe, expect, it } from 'vitest';

import { getShare, toNumber } from '../src/match-stats/share';
import { getLines, getPlaces } from '../src/lineup/formation';
import { sortRows } from '../src/standings/sort';

describe( 'match stats', () => {
	it( 'reads the number in a stat', () => {
		expect( toNumber( '58%' ) ).toBe( 58 );
		expect( toNumber( '1,204' ) ).toBe( 1204 );
		expect( toNumber( '1,8' ) ).toBe( 1.8 );
		expect( toNumber( 'n/a' ) ).toBe( 0 );
	} );

	it( 'splits a bar between two sides', () => {
		expect( getShare( '3', '1' ) ).toBe( 75 );
		expect( getShare( '0', '0' ) ).toBe( 50 );
		expect( getShare( '0', '4' ) ).toBe( 0 );
	} );
} );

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
} );

describe( 'standings', () => {
	it( 'sorts by points, then goal difference, and keeps ties in order', () => {
		const rows = [
			{ team: 'A', points: '10', difference: '−3' },
			{ team: 'B', points: '12', difference: '0' },
			{ team: 'C', points: '10', difference: '+4' },
			{ team: 'D', points: '10', difference: '-3' },
		];
		expect( sortRows( rows ).map( ( { team } ) => team ) ).toEqual( [
			'B',
			'C',
			'A',
			'D',
		] );
	} );
} );
