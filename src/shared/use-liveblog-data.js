import { useCallback, useSyncExternalStore } from '@wordpress/element';

import { getState, NOT_LOADED, subscribe } from './liveblog-loader';

export const getPath = ( postId, liveblogId ) =>
	'/gaffr/v1/liveblogs/' + postId + '/' + liveblogId;

/**
 * Loads a part of a live blog for a block that follows it, and keeps it up to date.
 * Blocks that show the same part share its requests.
 *
 * @param {number} postId     ID of the post that contains the block.
 * @param {string} liveblogId Live blog ID, or an empty string to load nothing.
 * @param {string} part       "counted" or "pinned".
 * @return {{data: ?Object, error: string}} See getState().
 */
export default function useLiveblogData( postId, liveblogId, part ) {
	const path = postId && liveblogId ? getPath( postId, liveblogId ) : '';
	return useSyncExternalStore(
		useCallback(
			( listener ) =>
				path ? subscribe( path, part, listener ) : () => {},
			[ path, part ]
		),
		() => ( path ? getState( path, part ) : NOT_LOADED )
	);
}
