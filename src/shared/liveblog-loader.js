import apiFetch from '@wordpress/api-fetch';
import { addQueryArgs } from '@wordpress/url';

import { CHANGE_EVENT } from './follow';

const REFRESH_INTERVAL = 10000;

/**
 * What blocks can load of a live blog.
 */
const PARTS = {
	// Only what is counted is needed, not the entries.
	counted: () => ( { since: Math.floor( Date.now() / 1000 ), counted: 1 } ),
	pinned: () => ( { pinned: 1 } ),
};

export const NOT_LOADED = { data: null, error: '' };

/**
 * Get one source for each part of each live blog that a block shows, however many
 * blocks do.
 *
 * @return {Map} Sources.
 */
function getSources() {
	// Every block has a script with its own copy of this file.
	window.gaffrLiveblogSources ??= new Map();
	return window.gaffrLiveblogSources;
}

const getKey = ( path, part ) => part + ' ' + path;

function setState( source, state ) {
	source.state = state;
	source.listeners.forEach( ( listener ) => listener() );
}

async function load( source ) {
	const request = ++source.requests;
	// An answer that another one overtook, or that was made before a change, is old.
	const isCurrent = () => request > source.latest;
	try {
		const data = await apiFetch( {
			path: addQueryArgs( source.path, PARTS[ source.part ]() ),
		} );
		if ( isCurrent() ) {
			source.latest = request;
			setState( source, { data, error: '' } );
		}
	} catch ( failure ) {
		if ( isCurrent() ) {
			source.latest = request;
			setState( source, { ...source.state, error: failure.message } );
		}
	}
}

function reload( source ) {
	source.latest = source.requests;
	return load( source );
}

/**
 * Get the newest answer.
 *
 * @param {string} path Route of the live blog.
 * @param {string} part "counted" or "pinned".
 * @return {{data: ?Object, error: string}} The response, null until there is one,
 *                                          and the message of the last error.
 */
export const getState = ( path, part ) =>
	getSources().get( getKey( path, part ) )?.state ?? NOT_LOADED;

/**
 * Load a part of a live blog, and again every 10 seconds and after each change made
 * in this editor, for as long as a block shows it.
 *
 * @param {string}   path     Route of the live blog.
 * @param {string}   part     "counted" or "pinned".
 * @param {Function} listener Called when the state has changed.
 * @return {Function} Ends the subscription.
 */
export function subscribe( path, part, listener ) {
	const key = getKey( path, part );
	const sources = getSources();
	if ( ! sources.has( key ) ) {
		const source = {
			path,
			part,
			state: NOT_LOADED,
			listeners: new Set(),
			requests: 0,
			latest: 0,
		};
		source.onChange = () => reload( source );
		source.timer = setInterval(
			() => ! document.hidden && load( source ),
			REFRESH_INTERVAL
		);
		window.addEventListener( CHANGE_EVENT, source.onChange );
		sources.set( key, source );
		load( source );
	}
	const source = sources.get( key );
	source.listeners.add( listener );
	return () => {
		source.listeners.delete( listener );
		if ( ! source.listeners.size && sources.get( key ) === source ) {
			clearInterval( source.timer );
			window.removeEventListener( CHANGE_EVENT, source.onChange );
			sources.delete( key );
		}
	};
}

/**
 * Load a live blog again.
 *
 * @param {string} path    Route of the live blog.
 * @param {Object} changes What was just saved, to show until there is an answer.
 */
export function refresh( path, changes = {} ) {
	for ( const source of getSources().values() ) {
		if ( source.path === path ) {
			const { data } = source.state;
			if ( data ) {
				setState( source, {
					data: { ...data, ...changes },
					error: '',
				} );
			}
			reload( source );
		}
	}
}
