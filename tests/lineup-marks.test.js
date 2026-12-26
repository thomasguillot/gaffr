import { describe, expect, it, vi } from 'vitest';

vi.mock( '@wordpress/block-editor', () => ( { store: {} } ) );
vi.mock( '@wordpress/data', () => ( {} ) );
// The real one needs a browser.
vi.mock( '@wordpress/html-entities', () => ( {
	decodeEntities: ( html ) => html.replaceAll( '&amp;', '&' ),
} ) );

import fixture from './fixtures/lineups.json';
import {
	describeMarks,
	readTypedMarks,
	setMarks,
	typeMarks,
} from '../src/lineup/marks';
import { getLineupFollowedId } from '../src/shared/follow';
import {
	countMarks,
	getLineupSides,
	getNameWords,
	getPlayerProblem,
	getTypedMarks,
} from '../src/shared/lineups';

const NONE = { goals: 0, ownGoals: 0, card: '', on: null, off: null };
const goalBy = ( name, side = 'home' ) => ( { side, type: 'goal', name } );

describe( 'the same as in PHP', () => {
	it.each( fixture.words )(
		'reads the words of "$name"',
		( { name, expected } ) => {
			expect( getNameWords( name ) ).toEqual( expected );
		}
	);

	it.each( fixture.find )(
		'finds a player: $name',
		( { lineup, player, expected } ) => {
			const marks = countMarks( [ goalBy( player ) ], 'home', lineup );
			expect( Object.keys( marks ) ).toEqual(
				expected === null ? [] : [ String( expected ) ]
			);
		}
	);

	it.each( fixture.counts )(
		'counts $name',
		( { events, side, expected } ) => {
			const names = [ 'Marsh', 'Romy Kestrelby' ];
			expect( countMarks( events, side, names ) ).toEqual( expected );
		}
	);

	it.each( fixture.sides )(
		'finds sides: $name',
		( { lineups, teams, expected } ) => {
			expect( getLineupSides( lineups, teams ) ).toEqual( expected );
		}
	);
} );

describe( 'marks entered by hand', () => {
	it.each( [
		[ 'nothing', {}, NONE ],
		[ 'numbers as text', { goals: '2' }, { ...NONE, goals: 2 } ],
		[ 'too many', { goals: 1e9, ownGoals: -3 }, { ...NONE, goals: 99 } ],
		[ 'other types', { goals: [ 2 ], ownGoals: {}, card: 1 }, NONE ],
		[ 'an unknown card', { card: 'blue' }, NONE ],
		[ 'a minute', { on: '64', off: 7 }, { ...NONE, on: '64' } ],
	] )( 'reads %s', ( name, player, expected ) => {
		expect( getTypedMarks( player ) ).toEqual( expected );
	} );

	it( 'saves only what there is', () => {
		const player = { name: 'A', goals: 1, card: 'red' };
		expect( setMarks( player, { ...NONE, ownGoals: 1 } ) ).toEqual( {
			name: 'A',
			ownGoals: 1,
		} );
	} );

	it( 'keeps what the live blog had, on the pitch and on the bench', () => {
		const attributes = {
			players: [ { name: 'A' }, { name: 'B' } ],
			bench: [ { name: 'C' } ],
		};
		const typed = typeMarks( attributes, {
			0: { ...NONE, goals: 2 },
			2: { ...NONE, card: 'yellow' },
		} );
		expect( typed ).toEqual( {
			players: [ { name: 'A', goals: 2 }, { name: 'B' } ],
			bench: [ { name: 'C', card: 'yellow' } ],
		} );
		expect( readTypedMarks( typed )[ 2 ].card ).toBe( 'yellow' );
	} );

	it( 'reads out goals and cards', () => {
		expect(
			describeMarks( {
				...NONE,
				goals: 2,
				ownGoals: 1,
				card: 'yellow-red',
				on: '46',
				off: '',
			} )
		).toBe(
			'2 goals, 1 own goal, yellow card, red card, came on 46′, went off'
		);
	} );
} );

describe( 'getLineupFollowedId', () => {
	it.each( [
		[ 'the live blog in the post', {}, 'a' ],
		[ 'none when entered manually', { source: 'manual' }, '' ],
		[ 'none once a goal is entered', { bench: [ { goals: 1 } ] }, '' ],
		[
			'none once a substitution is entered',
			{ bench: [ { on: '' } ] },
			'',
		],
		[ 'the live blog at no goals', { bench: [ { goals: 0 } ] }, 'a' ],
	] )( 'is %s', ( name, attributes, expected ) => {
		expect( getLineupFollowedId( attributes, [ 'a', 'b' ] ) ).toBe(
			expected
		);
	} );
} );

describe( 'getPlayerProblem', () => {
	const lineups = [ { side: 'home', names: [ 'Ana Silva', 'Bea Silva' ] } ];
	const goal = ( player, side = 'home' ) => ( {
		kind: 'goal',
		team: side,
		player,
		marks: [ goalBy( player, side ) ],
	} );
	it.each( [
		[ 'found', goal( 'A. Silva' ), '' ],
		[ 'nobody', goal( 'Vintner' ), 'nobody' ],
		[ 'several', goal( 'Silva' ), 'several' ],
		[ 'a team without a lineup', goal( 'Vintner', 'away' ), '' ],
		[ 'no team', { kind: 'red-card', player: 'Silva', marks: [] }, 'team' ],
		[
			'one of two players',
			{
				...goal( 'Ana Silva' ),
				marks: [ goalBy( 'Ana Silva' ), goalBy( 'Vintner' ) ],
			},
			'nobody',
		],
		[ 'no player', { kind: 'red-card', player: '', marks: [] }, '' ],
	] )( 'is right for %s', ( name, entry, expected ) => {
		expect( getPlayerProblem( entry, lineups ) ).toBe( expected );
	} );
} );
