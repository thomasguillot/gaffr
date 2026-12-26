import { describe, expect, it } from 'vitest';

import fits from './fixtures/scoreboard-fit.json';
import { fromLines, toLines } from '../src/scoreboard/scorers';
import { getScoreboardFit } from '../src/shared/scoreboard-fit';

describe( 'room for the names, the same as in PHP', () => {
	it.each( fits )(
		'is right for $name',
		( { names, score, status, expected } ) => {
			expect( getScoreboardFit( names, score, status ) ).toBe( expected );
		}
	);
} );

describe( 'scorers', () => {
	it( 'edits scorers as lines and reads them back', () => {
		const scorers = [ { text: 'Pellwick 13’' }, { text: 'Vintner 38’' } ];
		expect( toLines( scorers ) ).toBe( 'Pellwick 13’<br>Vintner 38’' );
		expect( fromLines( toLines( scorers ) ) ).toEqual( scorers );
	} );

	it( 'keeps the line that was just started', () => {
		expect( fromLines( 'Pellwick 13’<br>' ) ).toEqual( [
			{ text: 'Pellwick 13’' },
			{ text: '' },
		] );
	} );

	it( 'has no scorers when the field is empty', () => {
		expect( fromLines( '' ) ).toEqual( [] );
		expect( toLines( [] ) ).toBe( '' );
	} );
} );
