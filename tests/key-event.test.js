import { describe, expect, it } from 'vitest';

import getPinned from '../src/liveblog/key-event';

const KEY = [ 'goal', 'race-safety-car' ];
const TEAM = [ 'goal', 'yellow-card' ];

describe( 'the star of an entry', () => {
	const change = ( before, after, options = {} ) =>
		getPinned(
			{ kind: '', team: '', pinned: false, ...before },
			{ kind: '', team: '', pinned: false, ...before, ...after },
			{
				isKey: ( { kind } ) => KEY.includes( kind ),
				hasTeam: ( kind ) => TEAM.includes( kind ),
				isNew: true,
				hasTeams: false,
				...options,
			}
		);

	it( 'comes with a type without a team, also when nobody knows the teams', () => {
		expect( change( {}, { kind: 'race-safety-car' } ) ).toBe( true );
		expect(
			change( { kind: 'race-safety-car', pinned: true }, { kind: '' } )
		).toBe( false );
		expect(
			change( {}, { kind: 'race-safety-car' }, { isNew: false } )
		).toBe( true );
	} );

	it( 'comes with a goal when a block knows the teams', () => {
		expect( change( {}, { kind: 'goal' } ) ).toBe( false );
		expect( change( {}, { kind: 'goal' }, { hasTeams: true } ) ).toBe(
			true
		);
		expect( change( {}, { kind: 'goal' }, { isNew: false } ) ).toBe(
			false
		);
		expect(
			change( { kind: 'goal' }, { team: 'home' }, { isNew: false } )
		).toBe( true );
	} );

	it( 'stays as somebody has set it', () => {
		const starred = { kind: 'yellow-card', pinned: true };
		expect( change( starred, { kind: 'update' } ) ).toBe( true );
		expect(
			change( { kind: 'goal', pinned: true }, { kind: 'update' } )
		).toBe( true );
	} );
} );
