import { describe, expect, it } from 'vitest';

import getGapStyle from '../src/shared/gap';
import { toImage } from '../src/shared/image';

describe( 'block spacing', () => {
	const withGap = ( blockGap ) => ( { style: { spacing: { blockGap } } } );

	it( 'turns a preset into its CSS variable', () => {
		expect( getGapStyle( withGap( 'var:preset|spacing|40' ) ) ).toEqual( {
			'--_block-gap': 'var(--wp--preset--spacing--40)',
		} );
	} );

	it( 'leaves a block without its own spacing alone', () => {
		expect( getGapStyle( {} ) ).toBeUndefined();
	} );
} );

describe( 'toImage', () => {
	it( 'waits until a file has been uploaded', () => {
		expect( toImage( { url: 'blob:https://example.test/1' } ) ).toBeNull();
	} );

	it( 'takes the medium size when there is one', () => {
		expect(
			toImage( {
				id: 3,
				url: 'full.png',
				sizes: { medium: { url: 'medium.png' } },
			} )
		).toEqual( { id: 3, url: 'medium.png', alt: '' } );
	} );
} );
