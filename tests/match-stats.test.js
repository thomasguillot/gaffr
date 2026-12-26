import { describe, expect, it } from 'vitest';

import { getShare, toNumber } from '../src/match-stats/share';

describe( 'match stats', () => {
	it( 'reads the number in a stat', () => {
		expect( toNumber( '58%' ) ).toBe( 58 );
		expect( toNumber( '1,204' ) ).toBe( 1204 );
		expect( toNumber( '1,8' ) ).toBe( 1.8 );
		expect( toNumber( 'n/a' ) ).toBe( 0 );
		expect( toNumber( '٥٨%' ) ).toBe( 58 );
		expect( toNumber( '۱٬۲۰۴' ) ).toBe( 1204 );
		expect( toNumber( '１．８' ) ).toBe( 1.8 );
	} );

	it( 'splits a bar between two sides', () => {
		expect( getShare( '3', '1' ) ).toBe( 75 );
		expect( getShare( '0', '0' ) ).toBe( 50 );
		expect( getShare( '0', '4' ) ).toBe( 0 );
	} );
} );
