import { describe, expect, it, vi } from 'vitest';

import transforms from '../src/player-card/transforms';

vi.mock( '@wordpress/blocks', () => ( {
	createBlock: ( name, attributes ) => ( { name, attributes } ),
	isUnmodifiedDefaultBlock: () => false,
} ) );

describe( 'player card made from an image', () => {
	it( 'is wide from a full-width one, which the card does not offer', () => {
		const card = transforms.from[ 1 ].transform( { align: 'full' } );
		expect( card.attributes.align ).toBe( 'wide' );
	} );
} );

describe( 'player card made from Media & Text', () => {
	it( 'takes the photo and the heading, and keeps the other blocks', () => {
		const heading = {
			name: 'core/heading',
			attributes: { content: { toPlainText: () => 'Some\nbody & Co' } },
		};
		const paragraph = { name: 'core/paragraph', attributes: {} };
		const [ card, ...others ] = transforms.from[ 0 ].transform(
			{
				mediaAlt: 'Portrait',
				mediaId: 7,
				mediaUrl: 'https://example.test/photo.jpg',
			},
			[ heading, paragraph ]
		);

		expect( card.attributes ).toMatchObject( {
			name: 'Some body &amp; Co',
			photo: {
				alt: 'Portrait',
				id: 7,
				url: 'https://example.test/photo.jpg',
			},
		} );
		expect( others ).toEqual( [ paragraph ] );
	} );
} );
