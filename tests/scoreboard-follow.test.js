import { describe, expect, it, vi } from 'vitest';

vi.mock( '@wordpress/block-editor', () => ( { store: {} } ) );
vi.mock( '@wordpress/data', () => ( {} ) );

import { EMPTY, mergeScore } from '../src/scoreboard/score';
import { getFollowedId } from '../src/shared/follow';

const counted = {
	homeScore: '1',
	awayScore: '0',
	status: "13'",
	homeScorers: [ { text: "Pellwick 13'" } ],
	awayScorers: [],
};
const merge = ( sources ) =>
	mergeScore( {
		counted,
		typed: EMPTY,
		edited: null,
		changes: {},
		...sources,
	} );

describe( 'mergeScore', () => {
	it( 'shows what the live blog counted', () => {
		expect( merge( {} ) ).toEqual( { score: counted, manual: [] } );
	} );

	it( 'replaces only the field that was entered', () => {
		const typed = { ...EMPTY, status: 'Abandoned' };
		expect( merge( { typed } ) ).toEqual( {
			score: { ...counted, status: 'Abandoned' },
			manual: [ 'status' ],
		} );
	} );

	it( 'returns to the count once a value set through the live blog is emptied', () => {
		const typed = {
			...EMPTY,
			homeScore: '3',
			homeScorers: [ { text: 'A' } ],
		};
		const edited = { homeScore: '', homeScorers: [] };
		expect( merge( { typed, edited } ) ).toEqual( {
			score: counted,
			manual: [],
		} );
	} );

	it( 'keeps a field empty while it is being typed in', () => {
		const { score, manual } = merge( {
			edited: { homeScore: '3' },
			changes: { homeScore: '' },
		} );
		expect( score.homeScore ).toBe( '' );
		expect( manual ).toEqual( [] );
	} );
} );

describe( 'getFollowedId', () => {
	it.each( [
		[ 'the first one without a choice', {}, [ 'a', 'b' ], 'a' ],
		[ 'the chosen one', { liveblogId: 'b' }, [ 'a', 'b' ], 'b' ],
		[ 'none when entered manually', { source: 'manual' }, [ 'a' ], '' ],
		[ 'none when there is none', {}, [], '' ],
	] )( 'is %s', ( name, attributes, ids, expected ) => {
		expect( getFollowedId( attributes, ids ) ).toBe( expected );
	} );
} );
