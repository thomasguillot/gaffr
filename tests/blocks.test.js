import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const read = ( block ) =>
	JSON.parse( readFileSync( 'src/' + block + '/block.json', 'utf8' ) );

describe( 'blocks', () => {
	it.each( [ 'liveblog', 'live-scores', 'standings' ] )(
		'does not say that it works without a page load, where its updates start: %s',
		( block ) => {
			expect(
				read( block ).supports.interactivity?.clientNavigation ?? false
			).toBe( false );
		}
	);

	it( 'has no toolbar over the fields of a competition', () => {
		expect( read( 'competition' ).supports.__experimentalToolbar ).toBe(
			false
		);
	} );
} );
