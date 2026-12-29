import apiFetch from '@wordpress/api-fetch';
import {
	useCallback,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

import { setServerTime } from './server-time';

const ROOT = '/gaffr/v1/competitions';
const REFRESH_INTERVAL = 10000;

/**
 * Sent on the window after a match was changed, so that blocks that show the competition do
 * not wait for their next refresh.
 */
export const COMPETITION_EVENT = 'gaffr-competition-changed';

/**
 * Get how the table of a sport is counted.
 *
 * @param {string} sport Slug.
 * @return {?Object} Rules, or null for a sport without competitions.
 */
export const getRules = ( sport ) =>
	window.gaffrEditor?.rules?.[ sport ] ?? null;

let list = null;
let loading = null;
let loadedAt = 0;
let hasChanged = false;
let retry;
const listeners = new Set();

function loadCompetitions() {
	if ( loading ) {
		// The answer that is on its way can be from before the change.
		hasChanged = true;
		return;
	}
	clearTimeout( retry );
	loading = apiFetch( { path: ROOT } )
		.then(
			( competitions ) => {
				loadedAt = Date.now();
				if (
					JSON.stringify( competitions ) !== JSON.stringify( list )
				) {
					list = competitions;
					listeners.forEach( ( listener ) => listener() );
				}
			},
			() => {
				if ( listeners.size ) {
					retry = setTimeout( loadCompetitions, REFRESH_INTERVAL );
				}
			}
		)
		.finally( () => {
			loading = null;
			if ( hasChanged ) {
				hasChanged = false;
				loadCompetitions();
			}
		} );
}

// The canvas of the editor is a frame: each click from there to the sidebar is a focus.
function loadWhenOld() {
	if ( ! loading && Date.now() - loadedAt >= REFRESH_INTERVAL ) {
		loadCompetitions();
	}
}

/**
 * Load the list of competitions, and again when it can be old: somebody comes back to the
 * window, maybe from adding one, or has changed one here.
 *
 * @param {Function} listener Called when the list is another one.
 * @return {Function} Ends it.
 */
export function watchCompetitions( listener ) {
	if ( ! listeners.size ) {
		window.addEventListener( 'focus', loadWhenOld );
		window.addEventListener( COMPETITION_EVENT, loadCompetitions );
	}
	listeners.add( listener );
	loadWhenOld();
	return () => {
		listeners.delete( listener );
		if ( ! listeners.size ) {
			window.removeEventListener( 'focus', loadWhenOld );
			window.removeEventListener( COMPETITION_EVENT, loadCompetitions );
			clearTimeout( retry );
		}
	};
}

export const getCompetitions = () => list;

/**
 * Get a competition of those that were loaded.
 *
 * @param {number} id ID.
 * @return {Object|undefined} Competition with its teams.
 */
export const findCompetition = ( id ) =>
	list?.find( ( competition ) => competition.id === id );

const watchNothing = () => () => {};

/**
 * Load the competitions that can be chosen, and keep the list up to date.
 *
 * @param {boolean} isNeeded Whether to load them at all.
 * @return {?Object[]} Competitions, or null before they are there.
 */
export const useCompetitions = ( isNeeded = true ) =>
	useSyncExternalStore(
		isNeeded ? watchCompetitions : watchNothing,
		getCompetitions
	);

const addTo = ( numbers, steps = {} ) =>
	Object.fromEntries(
		Object.keys( { ...numbers, ...steps } ).map( ( key ) => [
			key,
			Math.max( 0, ( numbers[ key ] ?? 0 ) + ( steps[ key ] ?? 0 ) ),
		] )
	);

/**
 * Show a change before the server has answered.
 *
 * @param {Object} matchup Match.
 * @param {Object} change  Body of the request.
 * @return {Object} Match.
 */
export function predict( matchup, change ) {
	const { add, seen, home, away, ...fields } = change;
	const { numbers, status } = matchup;
	return {
		...matchup,
		...fields,
		// An empty one follows the live blog, and only the server knows what that says.
		status: fields.status || status,
		numbers: {
			home: { ...addTo( numbers.home, add?.home ), ...home },
			away: { ...addTo( numbers.away, add?.away ), ...away },
		},
	};
}

/**
 * Loads a round of a competition, keeps it in step with other editors, and changes matches.
 *
 * @param {number} id     ID of the competition, or 0 to load nothing.
 * @param {Object} params What else to ask for: the "number" of a round, or the teams of a
 *                        live blog.
 */
export function useCompetition( id, params = {} ) {
	const [ state, setState ] = useState( { data: null, error: null } );
	const changes = useRef( 0 );
	const queue = useRef( Promise.resolve() );
	const path = ROOT + '/' + id;
	const query = addQueryArgs( path, params );

	const refresh = useCallback( async () => {
		if ( ! id ) {
			return;
		}
		const before = changes.current;
		try {
			const data = await apiFetch( { path: query } );
			setServerTime( data.time );
			if ( before === changes.current ) {
				setState( { data, error: null } );
			}
		} catch ( error ) {
			setState( ( current ) => ( { ...current, error } ) );
		}
	}, [ id, query ] );

	useEffect( () => {
		refresh();
		const update = ( event ) => {
			if ( event.detail !== refresh ) {
				refresh();
			}
		};
		const timer = setInterval( () => {
			if ( ! document.hidden ) {
				refresh();
			}
		}, REFRESH_INTERVAL );
		window.addEventListener( COMPETITION_EVENT, update );
		return () => {
			clearInterval( timer );
			window.removeEventListener( COMPETITION_EVENT, update );
		};
	}, [ refresh ] );

	// One after the other, so that the last answer is the newest one.
	const send = useCallback( ( options ) => {
		changes.current++;
		const sent = queue.current.then( () => apiFetch( options ) );
		queue.current = sent.catch( () => {} );
		return sent.finally( () => {
			changes.current++;
			window.dispatchEvent( new window.CustomEvent( COMPETITION_EVENT ) );
		} );
	}, [] );

	const merge = ( matchId, getMatch ) =>
		setState( ( { data, error } ) => ( {
			error,
			data: data && {
				...data,
				matches: data.matches.map( ( matchup ) =>
					matchup.id === matchId ? getMatch( matchup ) : matchup
				),
			},
		} ) );

	return {
		...state,
		refresh,
		changeMatch( matchId, change ) {
			let before;
			merge( matchId, ( matchup ) => {
				before = before ?? matchup;
				return predict( matchup, change );
			} );
			return send( {
				path: path + '/matches/' + matchId,
				method: 'PUT',
				data: change,
			} ).then(
				( saved ) => {
					merge( matchId, () => saved );
					return saved;
				},
				( failure ) => {
					// Without a connection there is no other answer that would take it back.
					const now = failure.data?.match ?? before;
					merge( matchId, ( matchup ) => now ?? matchup );
					throw failure;
				}
			);
		},
		addMatch: ( data ) =>
			send( { path: path + '/matches', method: 'POST', data } ),
		removeMatch: ( matchId ) =>
			send( { path: path + '/matches/' + matchId, method: 'DELETE' } ),
		restoreMatch: ( matchId ) =>
			send( {
				path: path + '/matches/' + matchId + '/restore',
				method: 'POST',
			} ),
		renameRound: ( number, name ) =>
			send( {
				path: path + '/rounds/' + number,
				method: 'PUT',
				data: { name },
			} ),
	};
}
