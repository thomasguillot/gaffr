import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );

const MINUTE = 60000;
const FIRST = [ { id: 1, title: 'Seaboard League' } ];
const SECOND = [ ...FIRST, { id: 2, title: 'Meridian Coast League' } ];
let apiFetch;
let store;
let answers;
let listener;
let end;

const answer = async ( list ) => {
	const { resolve, reject } = answers.shift();
	if ( list ) {
		resolve( list );
	} else {
		reject( new Error( 'Offline' ) );
	}
	await vi.advanceTimersByTimeAsync( 0 );
};
const send = ( name ) => window.dispatchEvent( new Event( name ) );

beforeEach( async () => {
	vi.useFakeTimers();
	vi.stubGlobal( 'window', new EventTarget() );
	vi.resetModules();
	( { default: apiFetch } = await import( '@wordpress/api-fetch' ) );
	store = await import( '../src/shared/competitions' );
	answers = [];
	apiFetch
		.mockReset()
		.mockImplementation(
			() =>
				new Promise( ( resolve, reject ) =>
					answers.push( { resolve, reject } )
				)
		);
	listener = vi.fn();
	end = store.watchCompetitions( listener );
} );

afterEach( () => {
	end();
	vi.useRealTimers();
	vi.unstubAllGlobals();
} );

describe( 'the list of competitions', () => {
	it( 'is asked for once by all blocks', async () => {
		const endOther = store.watchCompetitions( vi.fn() );
		await answer( FIRST );
		expect( store.getCompetitions() ).toEqual( FIRST );
		expect( store.findCompetition( 1 ).title ).toBe( 'Seaboard League' );
		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
		endOther();
	} );

	it( 'is loaded again when the window gets the focus, and stays until then', async () => {
		await answer( FIRST );
		send( 'focus' );
		expect( apiFetch, 'It is new.' ).toHaveBeenCalledTimes( 1 );
		await vi.advanceTimersByTimeAsync( MINUTE );
		expect( apiFetch, 'Nobody has looked.' ).toHaveBeenCalledTimes( 1 );
		send( 'focus' );
		expect( store.getCompetitions() ).toEqual( FIRST );
		await answer( SECOND );
		expect( store.getCompetitions() ).toEqual( SECOND );
		expect( listener ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'is loaded again after a change, also one that is made meanwhile', async () => {
		await answer( FIRST );
		send( store.COMPETITION_EVENT );
		send( store.COMPETITION_EVENT );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
		await answer( FIRST );
		expect( listener, 'Nothing is new.' ).toHaveBeenCalledTimes( 1 );
		expect( apiFetch ).toHaveBeenCalledTimes( 3 );
		await answer( SECOND );
		expect( store.getCompetitions() ).toEqual( SECOND );
		expect( apiFetch ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'is asked for again after a failure, and keeps what it had', async () => {
		await answer( null );
		expect( store.getCompetitions() ).toBeNull();
		await vi.advanceTimersByTimeAsync( MINUTE );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
		await answer( FIRST );
		send( store.COMPETITION_EVENT );
		await answer( null );
		expect( store.getCompetitions() ).toEqual( FIRST );
	} );

	it( 'is left alone when no block needs it', async () => {
		await answer( null );
		end();
		await vi.advanceTimersByTimeAsync( MINUTE );
		send( 'focus' );
		send( store.COMPETITION_EVENT );
		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
	} );
} );
