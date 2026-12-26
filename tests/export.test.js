import { describe, expect, it, vi } from 'vitest';

vi.mock( '@wordpress/blocks', () => ( {
	createBlock: ( name, attributes, innerBlocks ) => ( {
		name,
		attributes,
		innerBlocks,
	} ),
} ) );
vi.mock( '../src/shared/kinds', () => ( { getKindLabel: ( slug ) => slug } ) );

import toBlocks from '../src/liveblog/export';

const teams = { home: 'Reds & Co', away: 'Blues' };
const convert = ( entry, attributes = {} ) =>
	toBlocks(
		[
			{
				label: "20'",
				kind: 'Goal',
				shown: 'Goal',
				team: 'away',
				content: '',
				who: 'Oke',
				short: { kind: 'Goal', text: 'Oke', note: '', side: 'away' },
				...entry,
			},
		],
		{
			order: 'desc',
			timeFormat: 'label',
			showKinds: true,
			showKeyEvents: true,
			...attributes,
		},
		{},
		teams
	);
const getText = ( blocks ) => blocks.at( -1 ).attributes.content;

describe( 'Convert to blocks', () => {
	it( 'keeps the player and team of an entry with a text', () => {
		const entry = { content: 'Over in the <em>corner</em>.' };
		expect( getText( convert( entry ) ) ).toBe(
			"<strong>20' · Goal · Oke · Blues</strong> Over in the <em>corner</em>."
		);
		expect( getText( convert( entry, { showKinds: false } ) ) ).toBe(
			"<strong>20' · Oke · Blues</strong> Over in the <em>corner</em>."
		);
	} );

	it( 'names the player once in an entry without a text', () => {
		expect( getText( convert( { team: 'home' } ) ) ).toBe(
			"<strong>20' · Goal · Oke · Reds &amp; Co</strong>"
		);
	} );

	it( 'lists the facts of a key event, and not its text again', () => {
		const [ , list ] = convert( {
			pinned: true,
			content: 'Over in the corner.',
			short: { kind: 'Own goal', text: 'Oke', note: 'x', side: 'home' },
		} );
		expect( getText( list.innerBlocks ) ).toBe(
			"<strong>20'</strong> Own goal · Oke (x, Reds &amp; Co)"
		);
	} );
} );
