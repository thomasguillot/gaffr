import apiFetch from '@wordpress/api-fetch';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

import { COMPETITION_EVENT } from '../shared/competitions';
import { CHANGE_EVENT } from '../shared/follow';
import { setServerTime } from '../shared/server-time';

const REFRESH_INTERVAL = 10000;

const byNewest = ( a, b ) => b.date - a.date || b.id - a.id;

/**
 * Loads a live blog, keeps it in step with other editors, and saves changes.
 *
 * @param {number} postId     ID of the post that contains the block.
 * @param {string} liveblogId Live blog ID.
 */
export default function useLiveblog( postId, liveblogId ) {
	const [ state, setState ] = useState( {
		isLoading: true,
		error: null,
		status: 'not-started',
		labels: {},
		entries: [],
		// Where the live blog is in its laps. Null for minutes.
		count: null,
	} );
	const cursor = useRef( 0 );
	// Counts changes made here, so that a refresh which started before one of
	// them does not put the old version back.
	const changes = useRef( 0 );
	const known = useRef( [] );
	known.current = state.entries;
	const hasCount = useRef( false );
	hasCount.current = !! state.count;
	const path = `/gaffr/v1/liveblogs/${ postId }/${ liveblogId }`;

	const mergeEntry = useCallback( ( entry ) => {
		setState( ( current ) => ( {
			...current,
			entries: current.entries
				.filter( ( { id } ) => id !== entry.id )
				.concat( entry.deleted ? [] : entry )
				.sort( byNewest ),
		} ) );
	}, [] );

	const refresh = useCallback( async () => {
		const before = changes.current;
		const since = cursor.current;
		try {
			const data = await apiFetch( {
				path: addQueryArgs( path, { since } ),
			} );
			setServerTime( data.time );
			if ( before !== changes.current || since !== cursor.current ) {
				return null;
			}
			const received = [
				...data.deleted,
				...data.entries.map( ( { id } ) => id ),
			];
			const entries = known.current
				.filter( ( { id } ) => since && ! received.includes( id ) )
				.concat( data.entries )
				.filter( ( { id } ) => data.ids.includes( id ) )
				.sort( byNewest );
			// Something was added without a change date, by an import for
			// example: load everything next time.
			cursor.current =
				since && entries.length < data.ids.length ? 0 : data.cursor;
			setState( {
				isLoading: false,
				error: null,
				status: data.status,
				labels: data.labels,
				entries,
				count: data.count ?? null,
			} );
			return data;
		} catch ( error ) {
			setState( ( current ) => ( {
				...current,
				isLoading: false,
				error,
			} ) );
			return null;
		}
	}, [ path ] );

	useEffect( () => {
		if ( ! postId || ! liveblogId ) {
			return;
		}
		cursor.current = 0;
		refresh();
		const timer = setInterval( () => {
			if ( ! document.hidden ) {
				refresh();
			}
		}, REFRESH_INTERVAL );
		return () => clearInterval( timer );
	}, [ postId, liveblogId, refresh ] );

	const request = useCallback(
		async ( method, suffix, data ) => {
			changes.current++;
			try {
				const saved = await apiFetch( {
					path: path + suffix,
					method,
					data,
				} );
				window.dispatchEvent( new window.CustomEvent( CHANGE_EVENT ) );
				window.dispatchEvent(
					new window.CustomEvent( COMPETITION_EVENT )
				);
				return saved;
			} finally {
				changes.current++;
			}
		},
		[ path ]
	);

	// An entry can have another lap. The server says which one counts.
	const recount = useCallback(
		() => hasCount.current && refresh(),
		[ refresh ]
	);

	const saveEntry = useCallback(
		async ( data, id ) => {
			const entry = await request(
				id ? 'PUT' : 'POST',
				id ? '/entries/' + id : '/entries',
				data
			);
			mergeEntry( entry );
			recount();
			return entry;
		},
		[ request, mergeEntry, recount ]
	);

	const deleteEntry = useCallback(
		async ( id ) => {
			mergeEntry( await request( 'DELETE', '/entries/' + id ) );
			recount();
		},
		[ request, mergeEntry, recount ]
	);

	const restoreEntry = useCallback(
		async ( id ) => {
			mergeEntry(
				await request( 'POST', '/entries/' + id + '/restore' )
			);
			recount();
		},
		[ request, mergeEntry, recount ]
	);

	const updateState = useCallback(
		async ( data ) => {
			const saved = await request( 'PUT', '', data );
			setState( ( current ) => ( { ...current, ...saved } ) );
		},
		[ request ]
	);

	const fetchAll = useCallback(
		() => apiFetch( { path } ).then( ( data ) => data.entries ),
		[ path ]
	);

	return {
		...state,
		saveEntry,
		deleteEntry,
		restoreEntry,
		updateState,
		fetchAll,
	};
}
