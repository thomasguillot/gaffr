import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock( '@wordpress/html-entities', () => ( {
	decodeEntities: ( html ) => html,
} ) );

import { getPlaces } from '../src/lineup/formation';
import { describeMarks, setMarks } from '../src/lineup/marks';
import { getOfferedKinds, getSport, getSportKinds } from '../src/shared/sports';
import { getColumns } from '../src/standings/columns';

const slugs = ( kinds ) => kinds.map( ( { slug } ) => slug );
const NONE = { goals: 0, ownGoals: 0, card: '', on: null, off: null };

beforeEach( () => {
	vi.stubGlobal( 'window', {
		gaffrEditor: {
			kinds: [
				{ slug: 'update' },
				{ slug: 'goal', sport: 'soccer' },
				{ slug: 'card', optional: true },
				{
					slug: 'rugby-red',
					label: 'Red',
					lineup: true,
					sport: 'rugby',
				},
				{
					slug: 'rugby-try',
					label: 'Try',
					lineup: true,
					points: 5,
					sport: 'rugby',
				},
			],
			sports: {
				rugby: {
					columns: [
						[ 'played', 'P', 'Played' ],
						[ 'rugby-bonus', 'BP', 'Bonus points' ],
						[ 'points', 'Pts', 'Points' ],
					],
				},
			},
		},
	} );
	vi.stubGlobal( 'DOMParser', undefined );
} );
afterEach( () => vi.unstubAllGlobals() );

describe( 'kinds of a sport', () => {
	it( 'offers each sport its own and the shared ones', () => {
		expect( slugs( getOfferedKinds() ) ).toEqual( [ 'update', 'goal' ] );
		expect( slugs( getOfferedKinds( {}, '', 'rugby' ) ) ).toEqual( [
			'update',
			'rugby-red',
			'rugby-try',
		] );
		expect( slugs( getSportKinds( 'soccer' ) ) ).not.toContain(
			'rugby-try'
		);
	} );

	it( 'keeps the kind of an entry in the menu, whatever its sport', () => {
		expect( slugs( getOfferedKinds( {}, 'rugby-try' ) ) ).toContain(
			'rugby-try'
		);
	} );
} );

describe( 'columns', () => {
	it( 'are those of the sport, and of soccer without its plugin', () => {
		expect(
			slugs( getColumns( 'rugby' ).map( ( [ slug ] ) => ( { slug } ) ) )
		).toEqual( [ 'played', 'rugby-bonus', 'points' ] );
		expect( getColumns( 'tennis' ) ).toEqual( getColumns( 'soccer' ) );
		expect( getSport( 'soccer' ) ).toBeUndefined();
	} );
} );

describe( 'places', () => {
	const places = [
		[ 10, 20 ],
		[ 30, 40 ],
	];
	it( 'are those of the formation until there are too many players', () => {
		expect( getPlaces( '2', false, 1, places ) ).toEqual( [
			{ x: 10, y: 20 },
		] );
		expect( getPlaces( '2', false, 3, places ) ).toHaveLength( 3 );
	} );
} );

describe( 'marks of other kinds', () => {
	it( 'reads out scores first and the rest after the cards', () => {
		expect(
			describeMarks( {
				...NONE,
				card: 'yellow',
				others: { 'rugby-red': 1, 'rugby-try': 2 },
			} )
		).toBe( 'Try: 2, yellow card, Red' );
	} );

	it( 'saves only what there is', () => {
		const others = { 'rugby-try': 1, 'rugby-red': 0 };
		expect( setMarks( { name: 'A' }, { ...NONE, others } ) ).toEqual( {
			name: 'A',
			others: { 'rugby-try': 1 },
		} );
		expect(
			setMarks( { name: 'A', others }, { ...NONE, others: {} } )
		).toEqual( { name: 'A' } );
	} );
} );
