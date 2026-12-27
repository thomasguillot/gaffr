import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getPlaces } from '../src/lineup/formation';
import { getOfferedKinds, getSport, getSportKinds } from '../src/shared/sports';
import { getColumnClass, getColumns } from '../src/standings/columns';

const slugs = ( kinds ) => kinds.map( ( { slug } ) => slug );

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
					sport: 'rugby',
				},
				{
					slug: 'rugby-try',
					label: 'Try',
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

	it( 'offers only those of Gaffr’s shared ones that a sport asks for', () => {
		window.gaffrEditor.sports.racing = { columns: [], kinds: [ 'update' ] };
		window.gaffrEditor.kinds[ 0 ].own = true;
		window.gaffrEditor.kinds.push(
			{ slug: 'yellow-card', own: true },
			{ slug: 'quote' }
		);
		expect( slugs( getOfferedKinds( {}, '', 'racing' ) ) ).toEqual( [
			'update',
			'quote',
		] );
		window.gaffrEditor.sports.racing.kinds = [];
		expect( slugs( getOfferedKinds( {}, '', 'racing' ) ) ).toEqual( [
			'quote',
		] );
		expect( slugs( getOfferedKinds( {}, '', 'rugby' ) ) ).toContain(
			'yellow-card'
		);
		expect( slugs( getOfferedKinds() ) ).toContain( 'yellow-card' );
	} );

	it( 'offers an optional one that a sport lists, without a new name', () => {
		window.gaffrEditor.kinds = [
			{ slug: 'update', own: true, optional: true },
			{ slug: 'full-time', own: true },
			{ slug: 'card', own: true, optional: true },
		];
		window.gaffrEditor.sports.racing = {
			columns: [],
			kinds: [ 'update', 'full-time' ],
		};
		expect( slugs( getOfferedKinds( {}, '', 'racing' ) ) ).toEqual( [
			'update',
			'full-time',
		] );
		expect( slugs( getOfferedKinds() ) ).toEqual( [ 'full-time' ] );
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

describe( 'the class of a column', () => {
	it( 'has a prefix for one that a sport adds', () => {
		expect(
			[ 'points', 'goals', 'form', 'results' ].map( getColumnClass )
		).toEqual( [
			'gaffr-standings__points',
			'gaffr-standings__goals',
			'gaffr-standings__form',
			'gaffr-standings__column--results',
		] );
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
