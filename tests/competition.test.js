import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
	findClosest,
	getOddPoints,
	getTableTime,
	matchNames,
	readPastedTable,
	replaceTable,
} from '../src/competition/teams';
import { getPause } from '../src/liveblog/polling';
import { describe as say, getWait } from '../src/live-scores/news';
import { predict } from '../src/shared/competitions';
import { getSoccerColumns } from '../src/standings/columns';

beforeAll( () =>
	vi.stubGlobal( 'window', {
		crypto: globalThis.crypto,
		DOMParser: class {
			parseFromString = ( textContent ) => ( { body: { textContent } } );
		},
	} )
);

const TEAMS = [
	{ id: 'la', name: 'Lakemont Athletic', start: {}, deducted: 2 },
	{ id: 'qt', name: 'Quarry Town', start: {} },
	{ id: 'ag', name: 'Ashgrove', start: {} },
];

describe( 'a pasted table', () => {
	const read = ( text ) => readPastedTable( text, getSoccerColumns() );

	it( 'is read from a spreadsheet, with its headings', () => {
		const { rows, missed, isSure } = read(
			'Team\tP\tW\tD\tL\tF\tA\tPts\nQuarry Town\t17\t6\t5\t6\t22\t20\t23\n'
		);
		expect( rows ).toEqual( [
			{
				name: 'Quarry Town',
				start: {
					played: 17,
					won: 6,
					drawn: 5,
					lost: 6,
					for: 22,
					against: 20,
					points: 23,
				},
			},
		] );
		expect( [ missed, isSure ] ).toEqual( [ 0, true ] );
	} );

	it( 'is read from text with spaces and places', () => {
		const { rows, isSure } = read(
			'1. Quarry Town 17 6 5 6 22 20 +2 23\n2. Ashgrove 17 1 2 14 8 43 −35 5'
		);
		expect( rows.map( ( { name } ) => name ) ).toEqual( [
			'Quarry Town',
			'Ashgrove',
		] );
		expect( rows[ 1 ].start ).toMatchObject( {
			played: 17,
			lost: 14,
			points: 5,
		} );
		expect( isSure ).toBe( true );
	} );

	it( 'counts lines without a team, and says when columns are not clear', () => {
		expect(
			read(
				'Quarry Town 17 6 5 6 22 20 2 23\nSee also the fixtures\nAshgrove 17 1 2 14 8 43 -35 5'
			).missed
		).toBe( 1 );
		expect( read( 'Quarry Town 17 6 5 7 22 20 2 23' ).isSure ).toBe(
			false
		);
		expect( read( '' ).rows ).toEqual( [] );
	} );

	it( 'finds the team that a name means', () => {
		expect( findClosest( 'Quarrytown', TEAMS ).id ).toBe( 'qt' );
		expect( findClosest( 'Lakemont', TEAMS ).id ).toBe( 'la' );
		expect( findClosest( 'Ashgrve', TEAMS ).id ).toBe( 'ag' );
		expect( findClosest( 'Bell River', TEAMS ) ).toBeUndefined();
	} );

	it( 'gives each team to one name', () => {
		const rows = [ { name: 'Quarry' }, { name: 'Quarry Town' } ];
		expect( matchNames( TEAMS, rows ) ).toEqual( {
			Quarry: '',
			'Quarry Town': 'qt',
		} );
		expect( matchNames( TEAMS, rows, { Quarry: 'ag' } ).Quarry ).toBe(
			'ag'
		);
	} );

	it( 'keeps IDs, points taken away, and teams with matches', () => {
		const next = replaceTable(
			TEAMS,
			[
				{ name: 'Elmfield', start: { points: 9 } },
				{ name: 'Lakemont', start: { points: 7 } },
			],
			{ Elmfield: '', Lakemont: 'la' },
			[ 'ag' ]
		);
		expect( next.map( ( { name } ) => name ) ).toEqual( [
			'Elmfield',
			'Lakemont Athletic',
			'Ashgrove',
		] );
		expect( next[ 1 ] ).toEqual( {
			id: 'la',
			name: 'Lakemont Athletic',
			start: { points: 7 },
			deducted: 2,
		} );
		expect( next[ 0 ].id ).toMatch( /^[a-f0-9]{12}$/ );
	} );

	it( 'compares points with results', () => {
		const given = { win: 3, draw: 1, loss: 0 };
		const start = { won: 6, drawn: 5, lost: 6, points: 23 };
		expect( getOddPoints( { start }, given, '' ) ).toBe( 0 );
		expect(
			getOddPoints( { start: { ...start, points: 20 } }, given, '' )
		).toBe( -3 );
		expect(
			getOddPoints( { start: { ...start, extra: 2 } }, given, 'extra' )
		).toBe( -2 );
		expect( getOddPoints( { start: { points: 5 } }, given, '' ) ).toBe( 0 );
	} );
} );

describe( 'asking for scores', () => {
	const wait = ( now, lastNews = 0 ) =>
		getWait( { from: 1000, until: 2000, interval: 60, lastNews, now } );

	it( 'waits for the kickoff, then asks at once and at the interval', () => {
		expect( wait( 400 ) ).toBe( 600 );
		expect( wait( 1000 ) ).toBe( 0 );
		expect( wait( 1100, 1090 ) ).toBe( 50 );
	} );

	it( 'does not wake all pages in the same second', () => {
		const wake = ( now, spread ) =>
			getWait( {
				from: 1000,
				until: 2000,
				interval: 60,
				lastNews: 0,
				now,
				spread,
			} );
		expect( wake( 400, 45 ) ).toBe( 645 );
		expect( wake( 1000, 45 ) ).toBe( 0 );
	} );

	it( 'asks once more when the matches must be over', () => {
		expect( wait( 2100, 1990 ) ).toBe( 0 );
		expect( wait( 2100, 2001 ) ).toBeNull();
	} );

	it( 'waits after a failure, also long after the end', () => {
		const late = ( errors ) =>
			getWait( {
				from: 1000,
				until: 2000,
				interval: 60,
				lastNews: 1990,
				now: 2000 + 6 * 3600,
				pause: getPause( {
					interval: 60,
					errors,
					took: 0.1,
					pace: 1,
					sinceTry: 0,
				} ),
			} );
		expect( [ 1, 2, 3, 4, 5 ].map( late ) ).toEqual( [
			60, 120, 240, 450, 450,
		] );
	} );

	it( 'never asks without matches', () => {
		expect(
			getWait( { from: 0, until: 0, interval: 60, lastNews: 0, now: 5 } )
		).toBeNull();
	} );
} );

describe( 'what a page says', () => {
	const strings = {
		corrected: 'Score corrected.',
		many: 'Many.',
		leader: 'First: %s.',
	};
	const game = ( home, away, status = 'live', label = 'Live' ) => ( {
		home,
		away,
		status,
		label,
		sentence: 'A ' + home + ', B ' + away,
	} );
	const answer = ( games, first = 'a' ) => ( {
		games,
		table: { rows: [ { id: first, name: first.toUpperCase() } ] },
	} );

	it( 'says a goal, and a goal that is taken back', () => {
		const [ none, one ] = [ game( 0, 0 ), game( 1, 0 ) ];
		expect(
			say( answer( { 1: none } ), answer( { 1: one } ), [], strings )
		).toBe( 'A 1, B 0.' );
		expect(
			say( answer( { 1: one } ), answer( { 1: none } ), [], strings )
		).toBe( 'Score corrected. A 0, B 0.' );
	} );

	it( 'leaves the match of the page to its live blog', () => {
		expect(
			say(
				answer( { 1: game( 0, 0 ) } ),
				answer( { 1: game( 1, 0 ) }, 'b' ),
				[ 1 ],
				strings
			)
		).toBe( 'First: B.' );
	} );

	it( 'says the end once, and keeps quiet at the kickoff', () => {
		expect(
			say(
				answer( { 1: game( 1, 0 ) } ),
				answer( { 1: game( 1, 0, 'full-time', 'Full time' ) } ),
				[],
				strings
			)
		).toBe( 'Full time: A 1, B 0.' );
		expect(
			say(
				answer( { 1: game( null, null, 'scheduled' ) } ),
				answer( { 1: game( 0, 0 ) } ),
				[],
				strings
			)
		).toBe( '' );
	} );

	it( 'sums up when much happens at once', () => {
		const all = ( home ) =>
			Object.fromEntries(
				[ 1, 2, 3, 4 ].map( ( id ) => [ id, game( home, 0 ) ] )
			);
		expect(
			say( answer( all( 0 ) ), answer( all( 1 ) ), [], strings )
		).toBe( 'Many.' );
	} );
} );

describe( 'a change that the server has not answered yet', () => {
	it( 'shows at once', () => {
		const matchup = {
			status: 'live',
			numbers: { home: { score: 1 }, away: { score: 0 } },
		};
		expect(
			predict( matchup, {
				add: { home: { score: 1 }, away: { score: -1 } },
			} ).numbers
		).toEqual( { home: { score: 2 }, away: { score: 0 } } );
		expect(
			predict( matchup, {
				status: 'full-time',
				seen: { status: 'live' },
			} )
		).toEqual( { ...matchup, status: 'full-time' } );
	} );

	it( 'keeps the status until the live blog has given the next one', () => {
		const matchup = {
			status: 'abandoned',
			numbers: { home: { score: 1 }, away: { score: 0 } },
		};
		expect( predict( matchup, { status: '' } ) ).toEqual( matchup );
	} );
} );

describe( 'which matches a pasted table has', () => {
	const data = {
		time: 5000,
		today: 4000,
		rounds: [ { number: 17, tableUntil: 1000 } ],
	};

	it( 'goes up to a round, whose matches all count', () => {
		expect( getTableTime( '17', data ) ).toEqual( {
			tableUntil: 1000,
			tableBefore: 17,
		} );
	} );

	it( 'goes up to today or to now', () => {
		expect( getTableTime( 'today', data ).tableUntil ).toBe( 3999 );
		expect( getTableTime( 'now', data ) ).toEqual( {
			tableUntil: 5000,
			tableBefore: 0,
		} );
	} );

	it( 'takes the clock of the device before the first answer', () => {
		expect( getTableTime( 'today', null ).tableUntil ).toBeGreaterThan(
			1e9
		);
	} );
} );
