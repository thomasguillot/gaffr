import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	createTimer,
	getClockOffset,
	getDelay,
	getPause,
	getUpdates,
} from '../src/liveblog/polling';

describe( 'getClockOffset', () => {
	const now = Date.parse( '2026-03-01T15:00:00Z' );
	const minutes = ( headers ) =>
		getClockOffset( new Headers( headers ), now ) / 60000;

	it( 'tells how far the clock of a device is off', () => {
		expect( minutes( { date: 'Sun, 01 Mar 2026 14:00:00 GMT' } ) ).toBe(
			-60
		);
	} );

	it( 'counts the time that a cache kept the answer', () => {
		expect(
			minutes( { date: 'Sun, 01 Mar 2026 14:58:00 GMT', age: '120' } )
		).toBe( 0 );
	} );

	it( 'does not guess when the answer has no date', () => {
		expect( getClockOffset( new Headers(), now ) ).toBeUndefined();
	} );
} );

describe( 'getPause', () => {
	const pause = ( errors, sinceTry ) =>
		getPause( { interval: 60, errors, took: 0.1, pace: 0, sinceTry } );

	it( 'keeps a page from asking again right after a failure', () => {
		expect(
			[ 1, 2, 3, 4, 5 ].map( ( errors ) => pause( errors, 0 ) )
		).toEqual( [ 120, 240, 480, 900, 900 ] );
		expect( pause( 2, 200 ) ).toBe( 40 );
		expect( pause( 5, 86400 ) ).toBe( 0 );
	} );

	it( 'keeps a tab that comes and goes from asking each time', () => {
		expect( pause( 0, 1 ) ).toBe( 4 );
		expect( pause( 0, 6 ) ).toBe( 0 );
	} );

	it( 'does not wait longer when a clock was set back', () => {
		expect( pause( 1, -3600 ) ).toBe( 120 );
	} );
} );

describe( 'getDelay', () => {
	const delay = ( options ) =>
		getDelay( { interval: 60, errors: 0, took: 0.1, pace: 0, ...options } );

	it( 'spreads readers out without going past the interval', () => {
		expect( delay( { pace: 0 } ) ).toBe( 60 );
		expect( delay( { pace: 0.5 } ) ).toBeCloseTo( 54 );
		expect( delay( { pace: 1 } ) ).toBeCloseTo( 48 );
	} );

	it( 'doubles after each error, up to 15 minutes', () => {
		expect(
			[ 1, 2, 3, 4, 5 ].map( ( errors ) => delay( { errors } ) )
		).toEqual( [ 120, 240, 480, 900, 900 ] );
		expect( delay( { errors: 1, pace: 1 } ) ).toBe( 60 );
	} );

	it( 'asks a slow server less often', () => {
		expect( delay( { took: 12 } ) ).toBe( 120 );
	} );

	it( 'keeps the interval when the device slept during a request', () => {
		expect( delay( { took: 61 } ) ).toBe( 60 );
	} );

	it( 'keeps an interval above the limit', () => {
		expect( delay( { interval: 1800, errors: 3 } ) ).toBe( 1800 );
	} );
} );

describe( 'getUpdates', () => {
	const ask = async ( page, answers ) => {
		const asked = [];
		const result = await getUpdates(
			async ( since ) => {
				asked.push( since );
				return answers.shift();
			},
			{ revision: 5, cursor: 100, isIncomplete: () => false, ...page }
		);
		return { ...result, asked };
	};

	it( 'asks once when the shared answer covers the page', async () => {
		const data = { revision: 6, from: 100 };
		expect( await ask( {}, [ data ] ) ).toEqual( {
			isGone: false,
			data,
			asked: [ undefined ],
		} );
	} );

	it( 'asks from its own cursor when it has missed more', async () => {
		const data = { revision: 9, from: 0 };
		const { asked, data: received } = await ask( {}, [
			{ revision: 9, from: 101 },
			data,
		] );
		expect( asked ).toEqual( [ undefined, 100 ] );
		expect( received ).toBe( data );
	} );

	it( 'does not ask again when nothing changed', async () => {
		const { asked } = await ask( {}, [ { revision: 5, from: 101 } ] );
		expect( asked ).toEqual( [ undefined ] );
	} );

	it( 'asks for everything when an entry is still missing', async () => {
		const { asked } = await ask( { isIncomplete: ( { all } ) => ! all }, [
			{ revision: 6, from: 0 },
			{ revision: 6, from: 0, all: true },
		] );
		expect( asked ).toEqual( [ undefined, 0 ] );
	} );

	it( 'ignores an answer that is older than the page', async () => {
		const older = { revision: 4, from: 0 };
		expect( await ask( { isIncomplete: () => true }, [ older ] ) ).toEqual(
			{ isGone: false, data: null, asked: [ undefined ] }
		);
		const second = await ask( {}, [ { revision: 6, from: 101 }, older ] );
		expect( second.data ).toBeNull();
		expect( second.isGone ).toBe( false );
	} );

	it( 'reports a live blog that is gone', async () => {
		expect( ( await ask( {}, [ null ] ) ).isGone ).toBe( true );
	} );
} );

describe( 'createTimer', () => {
	beforeEach( () => {
		vi.useFakeTimers();
	} );
	afterEach( () => {
		vi.useRealTimers();
	} );

	it( 'runs tasks that are due together at once, on one timer', () => {
		const timer = createTimer();
		const times = [];
		const start = Date.now();
		const task = ( name ) => () =>
			times.push( [ name, Date.now() - start ] );
		timer.set( task( 'later' ), 20 );
		timer.set( task( 'first' ), 10 );
		timer.set( task( 'close' ), 10.5 );
		expect( vi.getTimerCount() ).toBe( 1 );
		vi.advanceTimersByTime( 30000 );
		expect( times ).toEqual( [
			[ 'first', 10000 ],
			[ 'close', 10000 ],
			[ 'later', 20000 ],
		] );
		expect( vi.getTimerCount() ).toBe( 0 );
	} );

	it( 'replaces and clears a task without touching the others', () => {
		const timer = createTimer();
		const cleared = vi.fn();
		const kept = vi.fn();
		timer.set( cleared, 5 );
		timer.set( kept, 5 );
		timer.set( kept, 10 );
		timer.clear( cleared );
		vi.advanceTimersByTime( 9000 );
		expect( kept ).not.toHaveBeenCalled();
		vi.advanceTimersByTime( 1000 );
		expect( kept ).toHaveBeenCalledTimes( 1 );
		expect( cleared ).not.toHaveBeenCalled();
	} );
} );
