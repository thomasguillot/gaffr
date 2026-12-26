import apiFetch from '@wordpress/api-fetch';
import { useCallback, useState } from '@wordpress/element';

import { EMPTY, mergeScore } from './score';
import { refresh } from '../shared/liveblog-loader';
import useLiveblogData, { getPath } from '../shared/use-liveblog-data';

const NOT_COUNTED = { ...EMPTY, state: 'scheduled', late: '' };
const getInitialState = ( path ) => ( {
	path,
	changes: {},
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
	const path = getPath( postId, liveblogId );
	const { data, error: loadError } = useLiveblogData(
		postId,
		liveblogId,
		'counted'
	);
	const edited = data?.score ?? null;
	const counted = data?.counted ?? NOT_COUNTED;
	const isLoaded = !! data;

	const [ stored, setStored ] = useState( () => getInitialState( path ) );
	const state = stored.path === path ? stored : getInitialState( path );
	const { changes, isSaving } = state;
	const error = state.error || loadError;
	const { score, manual } = mergeScore( { counted, typed, edited, changes } );
	const isDirty = Object.keys( changes ).length > 0;

	const update = useCallback(
		( getChanges ) =>
			setStored( ( latest ) => {
				const current =
					latest.path === path ? latest : getInitialState( path );
				return { ...current, ...getChanges( current ) };
			} ),
		[ path ]
	);
	// Does nothing once the block follows another live blog.
	const finish = ( getChanges ) =>
		setStored( ( current ) =>
			current.path === path
				? { ...current, ...getChanges( current ) }
				: current
		);

	const change = useCallback(
		( changed ) =>
			update( ( current ) => ( {
				changes: { ...current.changes, ...changed },
			} ) ),
		[ update ]
	);

	const reload = () => {
		update( () => ( { error: '' } ) );
		refresh( path );
	};

	// Resolves to whether the values were saved.
	const send = async ( values ) => {
		if ( ! isLoaded || isSaving ) {
			return false;
		}
		let isSaved = false;
		update( () => ( { isSaving: true, error: '' } ) );
		try {
			const saved = await apiFetch( {
				path,
				method: 'PUT',
				data: { score: values },
			} );
			refresh( path, { score: saved.score } );
			finish( ( current ) => ( {
				changes: Object.fromEntries(
					Object.entries( current.changes ).filter(
						( [ key, value ] ) =>
							value !== changes[ key ] || ! ( key in values )
					)
				),
			} ) );
			isSaved = true;
		} catch ( failure ) {
			finish( () => ( { error: failure.message } ) );
		}
		finish( () => ( { isSaving: false } ) );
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
