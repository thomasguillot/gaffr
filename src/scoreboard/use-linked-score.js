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

/**
 * Loads and saves the score kept with a live blog.
 *
 * Changes stay in the editor until save() is called, so that readers do not see
 * half a name. Meanwhile, changes by others are not loaded over them.
 *
 * @param {number} postId     ID of the post that contains the block.
 * @param {string} liveblogId Live blog ID, or an empty string when not linked.
 * @param {Object} fallback   Score to start from when none was saved.
 */
export default function useLinkedScore( postId, liveblogId, fallback ) {
	const [ score, setScore ] = useState( { ...EMPTY, ...fallback } );
	const [ status, setStatus ] = useState( 'not-started' );
	const [ isDirty, setIsDirty ] = useState( false );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ error, setError ] = useState( '' );
	const edits = useRef( 0 );
	const path = '/gaffr/v1/liveblogs/' + postId + '/' + liveblogId;

	useEffect( () => {
		if ( ! postId || ! liveblogId ) {
			return;
		}
		let isCurrent = true;
		const load = async () => {
			const before = edits.current;
			try {
				const data = await apiFetch( {
					// Only the score is needed, not the entries.
					path: addQueryArgs( path, {
						since: Math.floor( Date.now() / 1000 ),
					} ),
				} );
				if ( ! isCurrent ) {
					return;
				}
				setStatus( data.status );
				setError( '' );
				if ( data.score && before === edits.current && ! before ) {
					setScore( { ...EMPTY, ...data.score } );
				}
			} catch ( failure ) {
				if ( isCurrent ) {
					setError( failure.message );
				}
			}
		};
		load();
		const timer = setInterval(
			() => ! document.hidden && load(),
			REFRESH_INTERVAL
		);
		return () => {
			isCurrent = false;
			clearInterval( timer );
		};
	}, [ postId, liveblogId, path ] );

	const change = useCallback( ( changes ) => {
		edits.current++;
		setIsDirty( true );
		setScore( ( current ) => ( { ...current, ...changes } ) );
	}, [] );

	const save = async () => {
		const before = edits.current;
		setIsSaving( true );
		setError( '' );
		try {
			await apiFetch( { path, method: 'PUT', data: { score } } );
			if ( before === edits.current ) {
				edits.current = 0;
				setIsDirty( false );
			}
		} catch ( failure ) {
			setError( failure.message );
		}
		setIsSaving( false );
	};

	return { score, status, change, save, isDirty, isSaving, error };
}
