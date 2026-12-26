import { describe, expect, it } from 'vitest';

import { sortRows } from '../src/standings/sort';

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
