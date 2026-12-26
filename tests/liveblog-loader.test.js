import { afterEach, beforeEach, expect, describe, it, vi } from 'vitest';

vi.mock( '@wordpress/api-fetch', () => ( { default: vi.fn() } ) );
vi.mock( '@wordpress/block-editor', () => ( { store: {} } ) );
vi.mock( '@wordpress/data', () => ( {} ) );

import apiFetch from '@wordpress/api-fetch';

import { getState, refresh, subscribe } from '../src/shared/liveblog-loader';

const PATH = '/gaffr/v1/liveblogs/1/liveblog-one';
let answers;
let ends;
const show = ( part = 'counted' ) => {
	const listener = vi.fn();
	ends.push( subscribe( PATH, part, listener ) );
	return listener;
};
const answer = async ( index, data ) => {
	answers[ index ].resolve( data );
	await vi.advanceTimersByTimeAsync( 0 );
};

beforeEach( () => {
	vi.useFakeTimers();
	vi.stubGlobal( 'document', { hidden: false } );
	vi.stubGlobal( 'window', new EventTarget() );
	answers = [];
	ends = [];
	apiFetch
		.mockReset()
		.mockImplementation(
			() =>
				new Promise( ( resolve, reject ) =>
					answers.push( { resolve, reject } )
				)
		);
} );

afterEach( () => {
	ends.forEach( ( end ) => end() );
	vi.useRealTimers();
	vi.unstubAllGlobals();
} );

describe( 'liveblog loader', () => {
	it( 'makes one request for all blocks that show the same part', async () => {
		const listeners = [ show(), show() ];
		show( 'pinned' );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
		await answer( 0, { score: null } );
		listeners.forEach( ( listener ) =>
			expect( listener ).toHaveBeenCalledTimes( 1 )
		);
		await vi.advanceTimersByTimeAsync( 10000 );
		expect( apiFetch ).toHaveBeenCalledTimes( 4 );
	} );

	it( 'asks for as long as a block shows it, except in a hidden tab', async () => {
		show();
		show();
		document.hidden = true;
		await vi.advanceTimersByTimeAsync( 20000 );
		expect( apiFetch ).toHaveBeenCalledTimes( 1 );
		document.hidden = false;
		ends[ 0 ]();
		await vi.advanceTimersByTimeAsync( 10000 );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
		ends[ 1 ]();
		await vi.advanceTimersByTimeAsync( 20000 );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'ignores an answer that was made before a change', async () => {
		show();
		await answer( 0, { score: 'old' } );
		await vi.advanceTimersByTimeAsync( 10000 );
		refresh( PATH, { score: 'saved' } );
		expect( getState( PATH, 'counted' ).data.score ).toBe( 'saved' );
		await answer( 1, { score: 'old' } );
		expect( getState( PATH, 'counted' ).data.score ).toBe( 'saved' );
		await answer( 2, { score: 'new' } );
		expect( getState( PATH, 'counted' ).data.score ).toBe( 'new' );
	} );

	it( 'loads again when an entry changes in this editor', () => {
		show();
		window.dispatchEvent( new Event( 'gaffr-liveblog-changed' ) );
		expect( apiFetch ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'keeps what it has when a request fails', async () => {
		show();
		await answer( 0, { score: 'kept' } );
		await vi.advanceTimersByTimeAsync( 10000 );
		answers[ 1 ].reject( new Error( 'Offline' ) );
		await vi.advanceTimersByTimeAsync( 0 );
		expect( getState( PATH, 'counted' ) ).toEqual( {
			data: { score: 'kept' },
			error: 'Offline',
		} );
	} );
} );
