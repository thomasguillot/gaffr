import apiFetch from '@wordpress/api-fetch';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

const REFRESH_INTERVAL = 10000;
const EMPTY = {
	homeScore: '',
	awayScore: '',
	status: '',
	homeScorers: [],
	awayScorers: [],
};

const getInitialState = ( path ) => ( {
	path,
	server: null,
	changes: {},
	status: 'not-started',
	isLoaded: false,
	isSaving: false,
	error: '',
} );

/**
 * Loads and saves the score kept with a live blog.
 *
 * Changes stay in the editor until save() is called, so that readers do not see
 * half a name. Meanwhile, changes by others to the same fields are not loaded
 * over them.
 *
 * @param {number} postId     ID of the post that contains the block.
 * @param {string} liveblogId Live blog ID, or an empty string when not linked.
 * @param {Object} fallback   Score to start from when none was saved.
 */
export default function useLinkedScore( postId, liveblogId, fallback ) {
	const path = '/gaffr/v1/liveblogs/' + postId + '/' + liveblogId;
	const [ stored, setStored ] = useState( () => getInitialState( path ) );
	const state = stored.path === path ? stored : getInitialState( path );
	const { server, changes, status, isLoaded, isSaving, error } = state;
	const score = { ...EMPTY, ...( server ?? fallback ), ...changes };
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
					} ),
				} );
				if ( isCurrent && before === saves.current ) {
					update( () => ( {
						server: data.score,
						status: data.status,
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
		return () => {
			isCurrent = false;
			clearInterval( timer );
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

	// Resolves to whether the changes were saved.
	const save = async () => {
		if ( ! isLoaded || ! isDirty || isSaving ) {
			return false;
		}
		let isSaved = false;
		saves.current++;
		update( () => ( { isSaving: true, error: '' } ) );
		try {
			const saved = await apiFetch( {
				path,
				method: 'PUT',
				data: { score },
			} );
			update( ( current ) => ( {
				server: saved.score,
				changes: Object.fromEntries(
					Object.entries( current.changes ).filter(
						( [ key, value ] ) => value !== changes[ key ]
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

	return {
		score,
		status,
		change,
		save,
		reload,
		isLoaded,
		isDirty,
		isSaving,
		error,
	};
}
