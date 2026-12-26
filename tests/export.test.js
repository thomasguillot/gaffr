import { describe, expect, it, vi } from 'vitest';

vi.mock( '@wordpress/blocks', () => ( {
	createBlock: ( name, attributes ) => ( { name, attributes } ),
} ) );
vi.mock( '../src/shared/kinds', () => ( { getKindLabel: ( slug ) => slug } ) );
vi.mock( '../src/liveblog/unsent', () => ( {
	getText: ( html ) => html.replace( /<[^>]+>/g, '' ),
} ) );

import toBlocks from '../src/liveblog/export';

const teams = { home: 'Reds & Co', away: 'Blues' };
const convert = ( entry, showKinds = true ) =>
	toBlocks(
		[
			{
				label: "20'",
				kind: 'Goal',
				team: 'away',
				content: '',
				summary: '',
				who: '',
				...entry,
			},
		],
		{ order: 'desc', timeFormat: 'label', showKinds, showKeyEvents: true },
		{},
		teams
	)[ 0 ].attributes.content;

describe( 'Convert to blocks', () => {
	it( 'keeps the team and player of an entry with a text', () => {
		const entry = { content: 'Over in the <em>corner</em>.', who: 'Oke' };
		expect( convert( entry ) ).toBe(
			"<strong>20' · Goal · Blues · Oke</strong> Over in the <em>corner</em>."
		);
		expect( convert( entry, false ) ).toBe(
			"<strong>20' · Blues · Oke</strong> Over in the <em>corner</em>."
		);
	} );

	it( 'names the team when the player is the text', () => {
		expect( convert( { team: 'home', summary: 'Oke' } ) ).toBe(
			"<strong>20' · Goal · Reds &amp; Co</strong> Oke"
		);
	} );

	it( 'does not repeat a team that the text starts with', () => {
		expect( convert( { content: 'Blues score.', who: 'Oke' } ) ).toBe(
			"<strong>20' · Goal · Oke</strong> Blues score."
		);
	} );
} );
