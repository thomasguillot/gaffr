import { beforeAll, describe, expect, it, vi } from 'vitest';

import { isKeyKind } from '../src/shared/sports';

beforeAll( () =>
	vi.stubGlobal( 'window', {
		gaffrEditor: {
			kinds: [
				{ slug: 'update', points: 0, keyEvent: false },
				{ slug: 'goal', points: 1, keyEvent: false },
				{ slug: 'red-card', points: 0, keyEvent: true },
				{ slug: 'hockey-send-off', points: 0, keyEvent: true },
			],
		},
	} )
);

describe( 'a type', () => {
	it.each( [
		[ 'goal', true ],
		[ 'red-card', true ],
		[ 'hockey-send-off', true ],
		[ 'update', false ],
		[ 'unknown', false ],
		[ '', false ],
	] )( 'says whether an entry is a key event: %s', ( slug, expected ) => {
		expect( isKeyKind( slug ) ).toBe( expected );
	} );
} );
