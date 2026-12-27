import apiFetch from '@wordpress/api-fetch';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';

import { findBlockFollower, getFollowedId, useKeepWhenRemoved } from './follow';
import { refresh } from './liveblog-loader';
import { useLiveblogIds } from './source-menu';
import useLiveblogData, { getPath } from './use-liveblog-data';

/**
 * Lets a block of another plugin follow a live blog in the editor. Public, as
 * window.gaffr.useFollower().
 *
 * The block has to be in the gaffr_followers filter in PHP.
 *
 * @param {Object}   props
 * @param {string}   props.name       Block name.
 * @param {string}   props.clientId   Client ID of the block.
 * @param {number}   props.postId     ID of the post, from the context of the block.
 * @param {Object}   props.attributes Block attributes.
 * @param {Function} props.keep       Gets the attributes that show now, when the live blog
 *                                    is removed from the post, to save them in the block.
 *                                    Returns a function that takes that back.
 * @return {Object} `liveblogs`: IDs of the live blogs in the post. `liveblogId`: the one
 *                  that the block follows, or an empty string. `status` of that live blog,
 *                  empty until it is known. `state`: attributes, before, version and
 *                  isUpdated, or null until the post is saved. `error`: message.
 *                  `isPublishing`: whether a request is running.
 *                  `follow( id )`: follow a live blog, or none with an empty string.
 *                  `publish( attributes, version )`: publish attributes without saving
 *                  the post. Resolves to null, or to the error, with the code
 *                  "gaffr_follower_changed" when somebody else was faster.
 */
export default function useFollower( {
	name,
	clientId,
	postId,
	attributes,
	keep,
} ) {
	const registry = useRegistry();
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const liveblogs = useLiveblogIds();
	const wantedId = postId ? getFollowedId( attributes, liveblogs ) : '';
	const isFollowing = useSelect(
		( select ) =>
			!! wantedId &&
			findBlockFollower( select, wantedId, name ) === clientId,
		[ wantedId, name, clientId ]
	);
	const liveblogId = isFollowing ? wantedId : '';
	const { data, error } = useLiveblogData( postId, liveblogId, 'counted' );
	const state = data?.followers?.[ name ] ?? null;
	const [ isPublishing, setIsPublishing ] = useState( false );

	useKeepWhenRemoved( liveblogId, liveblogs, () =>
		state ? keep( state.attributes ) : () => {}
	);

	const follow = ( id ) => {
		const { getBlockAttributes, getBlocksByName } =
			registry.select( blockEditorStore );
		const others = id
			? getBlocksByName( name ).filter(
					( other ) =>
						other !== clientId &&
						getFollowedId(
							getBlockAttributes( other ),
							liveblogs
						) === id
				)
			: [];
		registry.batch( () => {
			others.forEach( ( other ) =>
				updateBlockAttributes( other, { source: 'manual' } )
			);
			updateBlockAttributes( clientId, {
				source: id ? 'liveblog' : 'manual',
				liveblogId: id === liveblogs[ 0 ] ? '' : id,
				// What it shows now has the entries until now in it.
				followsSince: id ? Math.floor( Date.now() / 1000 ) : 0,
			} );
		} );
	};

	const publish = async ( values, version ) => {
		const path = getPath( postId, liveblogId );
		setIsPublishing( true );
		try {
			const { followers } = await apiFetch( {
				path,
				method: 'PUT',
				data: { follower: { name, attributes: values, version } },
			} );
			refresh( path, { followers } );
			return null;
		} catch ( failure ) {
			refresh( path );
			return failure;
		} finally {
			setIsPublishing( false );
		}
	};

	return {
		liveblogs,
		liveblogId,
		status: data?.status ?? '',
		state,
		error,
		isPublishing,
		follow,
		publish,
	};
}
