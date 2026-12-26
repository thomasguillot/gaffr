import apiFetch from '@wordpress/api-fetch';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

import { EMPTY, mergeScore } from './score';
import { CHANGE_EVENT } from '../shared/follow';

const REFRESH_INTERVAL = 10000;
const getInitialState = ( path ) => ( {
	path,
	edited: null,
	counted: { ...EMPTY, state: 'scheduled' },
	changes: {},
	isLoaded: false,
	isSaving: false,
	error: '',
} );

/**
 * Loads the score counted from a live blog, and saves what is set by hand.
 *
 * Changes stay in the editor until save() is called, so that readers do not see
 * half a name. Meanwhile, changes by others to the same fields are not loaded
 * over them.
 *
 * @param {number} postId     ID of the post that contains the block.
 * @param {string} liveblogId Live blog ID, or an empty string when not linked.
 * @param {Object} typed      What was typed into the scoreboard.
 */
export default function useLinkedScore( postId, liveblogId, typed ) {
	const path = '/gaffr/v1/liveblogs/' + postId + '/' + liveblogId;
	const [ stored, setStored ] = useState( () => getInitialState( path ) );
	const state = stored.path === path ? stored : getInitialState( path );
	const { edited, counted, changes, isLoaded, isSaving, error } = state;
	const { score, manual } = mergeScore( { counted, typed, edited, changes } );
	const isDirty = Object.keys( changes ).length > 0;
	// Counts the starts and ends of saves, so that a load which overlaps one
	// does not put the old score back.
	const saves = useRef( 0 );
	const loadRef = useRef();

	// Does nothing once the block follows another live blog.
	const update = useCallback(
		( getChanges ) =>
			setStored( ( current ) =>
				current.path === path
					? { ...current, ...getChanges( current ) }
					: current
			),
		[ path ]
	);

	useEffect( () => {
		setStored( ( current ) =>
			current.path === path ? current : getInitialState( path )
		);
		if ( ! postId || ! liveblogId ) {
			return;
		}
		let isCurrent = true;
		const load = async () => {
			const before = saves.current;
			try {
				const data = await apiFetch( {
					// Only the score is needed, not the entries.
					path: addQueryArgs( path, {
						since: Math.floor( Date.now() / 1000 ),
						counted: 1,
					} ),
				} );
				if ( isCurrent && before === saves.current ) {
					update( () => ( {
						edited: data.score,
						counted: data.counted,
						isLoaded: true,
						error: '',
					} ) );
				}
			} catch ( failure ) {
				if ( isCurrent ) {
					update( () => ( { error: failure.message } ) );
				}
			}
		};
		loadRef.current = load;
		load();
		const timer = setInterval(
			() => ! document.hidden && load(),
			REFRESH_INTERVAL
		);
		window.addEventListener( CHANGE_EVENT, load );
		return () => {
			isCurrent = false;
			clearInterval( timer );
			window.removeEventListener( CHANGE_EVENT, load );
		};
	}, [ postId, liveblogId, path, update ] );

	const change = useCallback(
		( changed ) =>
			update( ( current ) => ( {
				changes: { ...current.changes, ...changed },
			} ) ),
		[ update ]
	);

	const reload = () => {
		update( () => ( { error: '' } ) );
		loadRef.current?.();
	};

	// Resolves to whether the values were saved.
	const send = async ( values ) => {
		if ( ! isLoaded || isSaving ) {
			return false;
		}
		let isSaved = false;
		saves.current++;
		update( () => ( { isSaving: true, error: '' } ) );
		try {
			const saved = await apiFetch( {
				path,
				method: 'PUT',
				data: { score: values },
			} );
			update( ( current ) => ( {
				edited: saved.score,
				changes: Object.fromEntries(
					Object.entries( current.changes ).filter(
						( [ key, value ] ) =>
							value !== changes[ key ] || ! ( key in values )
					)
				),
			} ) );
			isSaved = true;
		} catch ( failure ) {
			update( () => ( { error: failure.message } ) );
		}
		saves.current++;
		update( () => ( { isSaving: false } ) );
		return isSaved;
	};

	const save = async () => isDirty && send( changes );

	const followAgain = () =>
		send(
			Object.fromEntries( manual.map( ( key ) => [ key, EMPTY[ key ] ] ) )
		);

	return {
		score,
		manual,
		counted,
		hasScore: !! edited || counted.homeScore !== '',
		change,
		save,
		followAgain,
		reload,
		isLoaded,
		isDirty,
		isSaving,
		error,
	};
}
