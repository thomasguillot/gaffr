import { describe, expect, it, vi } from 'vitest';

vi.mock( '../src/shared/kinds', () => ( {
	getPeriod: ( slug ) =>
		( { goal: '', 'kick-off': 'start', 'half-time': 'end' } )[ slug ],
} ) );

import isMinuteForgotten from '../src/liveblog/forgotten-minute';
import { isSecondYellow } from '../src/shared/lineups';

describe( 'an entry without a minute', () => {
	const kickoff = { minute: '1', kind: 'kick-off' };
	const half = { minute: '45', kind: 'half-time' };
	const news = { minute: '', kind: '' };
	const isForgotten = ( draft, entries, timeFormat = 'label' ) =>
		isMinuteForgotten( { minute: '', kind: '', ...draft }, entries, {
			timeFormat,
		} );

	it.each( [
		[ 'during play', {}, [ kickoff, news ], true ],
		[ 'in the second half', {}, [ kickoff, half, kickoff ], true ],
		[ 'before the match', {}, [ news ], false ],
		[ 'in a race', {}, [ { minute: 'Lap 9', kind: '' }, kickoff ], false ],
		[ 'at halftime', {}, [ news, half, kickoff ], false ],
		[ 'for halftime itself', { kind: 'half-time' }, [ kickoff ], false ],
		[ 'with a minute', { minute: '14' }, [ kickoff ], false ],
	] )( 'is noticed %s', ( name, draft, entries, expected ) => {
		expect( isForgotten( draft, entries ) ).toBe( expected );
	} );

	it( 'is fine in a live blog that shows the time of publishing', () => {
		expect( isForgotten( {}, [ kickoff ], 'clock' ) ).toBe( false );
	} );
} );

describe( 'a yellow card that is being written', () => {
	const card = { kind: 'yellow-card', team: 'home', player: 'Jo Morvy' };

	it( 'is the second one of a player who has one', () => {
		expect(
			isSecondYellow( { ...card, player: 'jo marsh' }, [ card ] )
		).toBe( true );
	} );

	it.each( [
		[ 'of the other team', { team: 'away' } ],
		[ 'with another first name', { player: 'Al Morvy' } ],
		[ 'without a name', { player: '' } ],
		[ 'that is a red one', { kind: 'red-card' } ],
	] )( 'is not for one %s', ( name, changes ) => {
		expect( isSecondYellow( { ...card, ...changes }, [ card ] ) ).toBe(
			false
		);
	} );
} );
