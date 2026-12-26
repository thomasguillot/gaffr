import { store as blockEditorStore } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useEffect, useMemo, useRef } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';

/**
 * Sent on the window after a change to a live blog, so that what follows it does
 * not wait for its next refresh.
 */
export const CHANGE_EVENT = 'gaffr-liveblog-changed';

/**
 * Get the IDs of the live blogs in the post, in order.
 *
 * One in the template around the post does not count: its entries are not public.
 *
 * @param {Function} select The registry's select.
 * @return {string[]} Live blog IDs.
 */
export function getLiveblogIds( select ) {
	const { getBlocksByName, getBlockAttributes, getBlockParentsByBlockName } =
		select( blockEditorStore );
	const hasTemplate = getBlocksByName( 'core/post-content' ).length > 0;
	return getBlocksByName( 'gaffr/liveblog' )
		.filter(
			( clientId ) =>
				! hasTemplate ||
				getBlockParentsByBlockName( clientId, 'core/post-content' )
					.length
		)
		.map( ( clientId ) => getBlockAttributes( clientId )?.liveblogId )
		.filter( Boolean );
}

/**
 * Get the live blog that a scoreboard or timeline follows. Without a choice that
 * is the first one in the post.
 *
 * Mirrors gaffr_get_followed_id() in PHP.
 *
 * @param {Object}   attributes Block attributes.
 * @param {string[]} ids        Live blogs in the post.
 * @return {string} Live blog ID, or an empty string.
 */
export const getFollowedId = ( attributes, ids ) =>
	attributes.source === 'manual'
		? ''
		: attributes.liveblogId || ids[ 0 ] || '';

/**
 * Get the team names for a live blog, from the scoreboard that follows it, or
 * else the timeline.
 *
 * @param {string} liveblogId Live blog ID.
 * @return {?{home: string, away: string}} Names, or null when nothing follows it.
 */
export function useTeams( liveblogId ) {
	// As text, which stays the same between renders.
	const names = useSelect(
		( select ) => {
			const { getBlocksByName, getBlockAttributes, getBlockCount } =
				select( blockEditorStore );
			const ids = getLiveblogIds( select );
			const follows = ( clientId ) =>
				getFollowedId( getBlockAttributes( clientId ), ids ) ===
				liveblogId;
			const follower =
				getBlocksByName( 'gaffr/scoreboard' ).find( follows ) ??
				getBlocksByName( 'gaffr/timeline' ).find(
					( clientId ) =>
						follows( clientId ) &&
						( getBlockAttributes( clientId ).source ===
							'liveblog' ||
							! getBlockCount( clientId ) )
				);
			if ( ! liveblogId || ! follower ) {
				return '';
			}
			const { homeName, awayName } = getBlockAttributes( follower );
			return JSON.stringify( [ homeName, awayName ] );
		},
		[ liveblogId ]
	);
	return useMemo( () => {
		if ( ! names ) {
			return null;
		}
		const [ home, away ] = JSON.parse( names ).map( ( name ) =>
			decodeEntities( name ).trim()
		);
		return {
			home: home || __( 'Home', 'gaffr' ),
			away: away || __( 'Away', 'gaffr' ),
		};
	}, [ names ] );
}

/**
 * Lets a block keep what it showed when its live blog is removed from the post,
 * and follow again when the live blog comes back, as when it is cut and pasted.
 *
 * @param {string}   followedId Live blog that the block follows.
 * @param {string[]} ids        Live blogs in the post.
 * @param {Function} keep       Saves what is shown in the block. Gets the live blogs
 *                              that are left, and returns a function that takes
 *                              it back.
 */
export function useKeepWhenRemoved( followedId, ids, keep ) {
	const last = useRef( null );
	const kept = useRef( null );

	useEffect( () => {
		if ( kept.current && ids.includes( kept.current.id ) ) {
			kept.current.takeBack();
			kept.current = null;
		}
		if ( ids.includes( followedId ) ) {
			last.current = { id: followedId, keep };
		} else if ( last.current ) {
			const { id } = last.current;
			if ( ! ids.includes( id ) ) {
				kept.current = { id, takeBack: last.current.keep( ids ) };
			}
			last.current = null;
		}
	} );
}
