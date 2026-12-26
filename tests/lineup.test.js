import { describe, expect, it } from 'vitest';

import { getLines, getPlaces } from '../src/lineup/formation';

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
