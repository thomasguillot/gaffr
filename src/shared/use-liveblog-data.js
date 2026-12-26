import apiFetch from '@wordpress/api-fetch';
import { useEffect, useState } from '@wordpress/element';
import { addQueryArgs } from '@wordpress/url';

import { CHANGE_EVENT } from './follow';

const REFRESH_INTERVAL = 10000;
const NOT_LOADED = { data: null, error: '' };

/**
 * Loads a part of a live blog for a block that follows it, and keeps it up to date.
 *
 * @param {number}   postId     ID of the post that contains the block.
 * @param {string}   liveblogId Live blog ID, or an empty string to load nothing.
 * @param {Function} getArgs    Returns the query arguments. The same function in
 *                              every render.
 * @return {{data: ?Object, error: string}} The response, null until there is one,
 *                                          and the message of the last error.
 */
export default function useLiveblogData( postId, liveblogId, getArgs ) {
	const [ state, setState ] = useState( NOT_LOADED );

	useEffect( () => {
		setState( NOT_LOADED );
		if ( ! postId || ! liveblogId ) {
			return;
		}
		let isCurrent = true;
		const load = () =>
			apiFetch( {
				path: addQueryArgs(
					'/gaffr/v1/liveblogs/' + postId + '/' + liveblogId,
					getArgs()
				),
			} )
				.then( ( data ) => {
					if ( isCurrent ) {
						setState( { data, error: '' } );
					}
				} )
				.catch( ( failure ) => {
					if ( isCurrent ) {
						setState( ( { data } ) => ( {
							data,
							error: failure.message,
						} ) );
					}
				} );
		load();
		const timer = setInterval(
			() => ! document.hidden && load(),
			REFRESH_INTERVAL
		);
		window.addEventListener( CHANGE_EVENT, load );
		return () => {
			clearInterval( timer );
			window.removeEventListener( CHANGE_EVENT, load );
			isCurrent = false;
		};
	}, [ postId, liveblogId, getArgs ] );

	return state;
}
