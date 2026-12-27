import apiFetch from '@wordpress/api-fetch';
import { useEffect, useMemo, useState } from '@wordpress/element';

import { COMPETITION_EVENT } from './competitions';

const REFRESH_INTERVAL = 10000;
const DELAY = 300;

/**
 * Get a block as the server prints it, and keep it up to date.
 *
 * @param {string}  name       Block name.
 * @param {Object}  attributes Attributes that matter for what is in the block.
 * @param {number}  postId     Post that the block is in.
 * @param {boolean} isActive   Whether to ask at all.
 * @return {{element: ?Element, isLoading: boolean, error: string}} The outer element, null when the block prints nothing.
 */
export default function useServerHTML(
	name,
	attributes,
	postId,
	isActive = true
) {
	const [ state, setState ] = useState( {
		html: '',
		isLoading: true,
		error: '',
	} );
	const body = JSON.stringify( {
		attributes,
		...( postId && { post_id: postId } ),
	} );
	useEffect( () => {
		if ( ! isActive ) {
			return;
		}
		let latest = 0;
		const load = async () => {
			const request = ++latest;
			let next;
			try {
				const { rendered } = await apiFetch( {
					path: '/wp/v2/block-renderer/' + name + '?context=edit',
					method: 'POST',
					data: JSON.parse( body ),
				} );
				next = { html: rendered, isLoading: false, error: '' };
			} catch ( { message } ) {
				next = { isLoading: false, error: message };
			}
			if ( request === latest ) {
				setState( ( current ) => ( { ...current, ...next } ) );
			}
		};
		const start = setTimeout( load, DELAY );
		const timer = setInterval( () => {
			if ( ! document.hidden ) {
				load();
			}
		}, REFRESH_INTERVAL );
		window.addEventListener( COMPETITION_EVENT, load );
		return () => {
			latest = -1;
			clearTimeout( start );
			clearInterval( timer );
			window.removeEventListener( COMPETITION_EVENT, load );
		};
	}, [ name, body, isActive ] );

	const element = useMemo(
		() =>
			new window.DOMParser().parseFromString( state.html, 'text/html' )
				.body.firstElementChild,
		[ state.html ]
	);
	return { ...state, element };
}
