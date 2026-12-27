import { store as blockEditorStore } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useEffect, useMemo, useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

import { findCompetition, useCompetitions } from './competitions';
import { getLineupSides, getPlayers, hasTypedMarks, toText } from './lineups';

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
	const { getBlockAttributes } = select( blockEditorStore );
	return getBlocksInPost( select, 'gaffr/liveblog' )
		.map( ( clientId ) => getBlockAttributes( clientId )?.liveblogId )
		.filter( Boolean );
}

function getBlocksInPost( select, name ) {
	const { getBlocksByName, getBlockParentsByBlockName } =
		select( blockEditorStore );
	const hasTemplate = getBlocksByName( 'core/post-content' ).length > 0;
	return getBlocksByName( name ).filter(
		( clientId ) =>
			! hasTemplate ||
			getBlockParentsByBlockName( clientId, 'core/post-content' ).length
	);
}

/**
 * Get the live blog that a scoreboard, timeline or lineup follows. Without a
 * choice that is the first one in the post.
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
 * Get the live blog that a lineup follows. Goals and cards entered by hand stay
 * until the live blog is chosen over them.
 *
 * Mirrors gaffr_get_lineup_followed_id() in PHP.
 *
 * @param {Object}   attributes Block attributes.
 * @param {string[]} ids        Live blogs in the post.
 * @return {string} Live blog ID, or an empty string.
 */
export const getLineupFollowedId = ( attributes, ids ) =>
	hasTypedMarks( attributes ) ? '' : getFollowedId( attributes, ids );

/**
 * Get the first scoreboard or timeline in the post that follows a live blog.
 *
 * Mirrors gaffr_find_follower() in PHP.
 *
 * @param {Function} select     The registry's select.
 * @param {string}   liveblogId Live blog ID.
 * @param {string}   name       "scoreboard" or "timeline".
 * @param {Function} isWanted   Gets a client ID, and returns whether it counts. Optional.
 * @return {string|undefined} Client ID.
 */
function findFollower( select, liveblogId, name, isWanted = () => true ) {
	const { getBlockAttributes, getBlockCount } = select( blockEditorStore );
	const ids = getLiveblogIds( select );
	return getBlocksInPost( select, 'gaffr/' + name ).find( ( clientId ) => {
		const attributes = getBlockAttributes( clientId );
		// Events typed by hand stay until the live blog is chosen over them.
		const isTyped =
			name === 'timeline' &&
			getBlockCount( clientId ) > 0 &&
			attributes.source !== 'liveblog';
		return (
			! isTyped &&
			getFollowedId( attributes, ids ) === liveblogId &&
			isWanted( clientId )
		);
	} );
}

/**
 * Get the block of one name, from another plugin, that follows a live blog.
 *
 * Mirrors gaffr_find_block_follower() in PHP.
 *
 * @param {Function} select     The registry's select.
 * @param {string}   liveblogId Live blog ID.
 * @param {string}   name       Block name.
 * @return {string|undefined} Client ID.
 */
export function findBlockFollower( select, liveblogId, name ) {
	const { getBlockAttributes } = select( blockEditorStore );
	const ids = getLiveblogIds( select );
	const followers = getBlocksInPost( select, name ).filter(
		( clientId ) =>
			ids.includes( liveblogId ) &&
			getFollowedId( getBlockAttributes( clientId ), ids ) === liveblogId
	);
	return (
		followers.find(
			( clientId ) => getBlockAttributes( clientId ).source === 'liveblog'
		) ?? followers[ 0 ]
	);
}

/**
 * Whether a block of another plugin in the post follows a live blog.
 *
 * @param {string} liveblogId Live blog ID.
 * @return {boolean} Whether one does.
 */
export const useHasBlockFollower = ( liveblogId ) =>
	useSelect(
		( select ) =>
			( window.gaffrEditor?.followers ?? [] ).some(
				( name ) => !! findBlockFollower( select, liveblogId, name )
			),
		[ liveblogId ]
	);

/**
 * Whether neither a block nor one around it is hidden, everywhere or on some screens.
 *
 * @param {Function} select   The registry's select.
 * @param {string}   clientId Client ID of the block.
 * @return {boolean} Whether all readers see it.
 */
function isVisible( select, clientId ) {
	const { getBlockAttributes, getBlockParents } = select( blockEditorStore );
	return [ clientId, ...getBlockParents( clientId ) ].every( ( id ) => {
		const visibility = getBlockAttributes( id )?.metadata?.blockVisibility;
		return (
			visibility !== false &&
			! Object.values( visibility?.viewport ?? {} ).includes( false )
		);
	} );
}

/**
 * Whether a timeline in the post shows the key events of a live blog to all readers.
 *
 * @param {string} liveblogId Live blog ID.
 * @return {boolean} Whether one does.
 */
export const useHasTimeline = ( liveblogId ) =>
	useSelect(
		( select ) =>
			!! findFollower( select, liveblogId, 'timeline', ( clientId ) =>
				isVisible( select, clientId )
			),
		[ liveblogId ]
	);

/**
 * Get the teams that a live blog in the post is about, from its competition.
 *
 * Mirrors gaffr_get_linked_teams() in PHP.
 *
 * @param {Function} select     The registry's select.
 * @param {string}   liveblogId Live blog ID.
 * @return {?{title: string, home: Object, away: Object}} Null when it says nothing, or while
 *         the competition is not loaded.
 */
export function getLinkedTeams( select, liveblogId ) {
	const { getBlockAttributes } = select( blockEditorStore );
	const { competition, homeTeam, awayTeam } =
		getBlocksInPost( select, 'gaffr/liveblog' )
			.map( ( clientId ) => getBlockAttributes( clientId ) )
			.find( ( attributes ) => attributes?.liveblogId === liveblogId ) ??
		{};
	const { title, teams = [] } = findCompetition( competition ) ?? {};
	const [ home, away ] = [ homeTeam, awayTeam ].map( ( id ) =>
		teams.find( ( team ) => team.id === id )
	);
	return home && away ? { title, home, away } : null;
}

/**
 * Get the competition of the first live blog in the post that has one. Blocks show it until
 * another one is chosen.
 *
 * Mirrors gaffr_get_block_competition() in PHP.
 *
 * @return {number} ID, or 0.
 */
export const useLiveblogCompetition = () =>
	useSelect(
		( select ) =>
			getBlocksInPost( select, 'gaffr/liveblog' )
				.map(
					( clientId ) =>
						select( blockEditorStore ).getBlockAttributes(
							clientId
						)?.competition
				)
				.find( Boolean ) ?? 0,
		[]
	);

const useHasCompetition = () =>
	useSelect(
		( select ) =>
			getBlocksInPost( select, 'gaffr/liveblog' ).some(
				( clientId ) =>
					select( blockEditorStore ).getBlockAttributes( clientId )
						?.competition
			),
		[]
	);

/**
 * Get the teams that a live blog in the post is about.
 *
 * @param {string} liveblogId Live blog ID.
 * @return {?{title: string, home: Object, away: Object}} See getLinkedTeams().
 */
export function useLinkedTeams( liveblogId ) {
	const competitions = useCompetitions( useHasCompetition() );
	const teams = useSelect(
		( select ) => JSON.stringify( getLinkedTeams( select, liveblogId ) ),
		[ liveblogId, competitions ]
	);
	return useMemo( () => JSON.parse( teams ), [ teams ] );
}

function getBoardNames( select, liveblogId ) {
	const linked = getLinkedTeams( select, liveblogId );
	if ( linked ) {
		return [ linked.home.name, linked.away.name ];
	}
	const board =
		findFollower( select, liveblogId, 'scoreboard' ) ??
		findFollower( select, liveblogId, 'timeline' );
	if ( ! board ) {
		return null;
	}
	const { homeName, awayName } =
		select( blockEditorStore ).getBlockAttributes( board );
	return [ toText( homeName ), toText( awayName ) ];
}

function getLineups( select, liveblogId ) {
	const { getBlockAttributes } = select( blockEditorStore );
	const ids = getLiveblogIds( select );
	const lineups = getBlocksInPost( select, 'gaffr/lineup' )
		.map( ( clientId ) => {
			const attributes = getBlockAttributes( clientId );
			const followedId = getLineupFollowedId( attributes, ids );
			return { clientId, attributes, followedId };
		} )
		.filter( ( { followedId } ) =>
			[ '', liveblogId ].includes( followedId )
		);
	const sides = getLineupSides(
		lineups.map( ( { attributes } ) => attributes ),
		getBoardNames( select, liveblogId ) ?? [ '', '' ]
	);
	return lineups.map( ( { clientId, attributes, followedId }, index ) => ( {
		clientId,
		side: sides[ index ],
		team: toText( attributes.teamName ),
		names: getPlayers( attributes ).map( ( player ) =>
			toText( player?.name )
		),
		isFollowing: followedId !== '',
	} ) );
}

/**
 * Get the lineups in the post, without those that follow another live blog.
 *
 * Mirrors gaffr_get_lineups() in PHP.
 *
 * @param {string} liveblogId Live blog ID.
 * @return {Object[]} Lineups: clientId, side, team, names and isFollowing.
 */
export function useLineups( liveblogId ) {
	// As text, which stays the same between renders.
	const competitions = useCompetitions( useHasCompetition() );
	const lineups = useSelect(
		( select ) =>
			liveblogId
				? JSON.stringify( getLineups( select, liveblogId ) )
				: '[]',
		[ liveblogId, competitions ]
	);
	return useMemo( () => JSON.parse( lineups ), [ lineups ] );
}

/**
 * Get the team names for a live blog, from the scoreboard that follows it, or
 * else the timeline, and what they leave empty from the lineups.
 *
 * @param {string} liveblogId Live blog ID.
 * @return {?{home: string, away: string}} Names, or null when nothing follows it.
 */
export function useTeams( liveblogId ) {
	const lineups = useLineups( liveblogId );
	const competitions = useCompetitions( useHasCompetition() );
	const names = useSelect(
		( select ) =>
			liveblogId
				? JSON.stringify( getBoardNames( select, liveblogId ) )
				: 'null',
		[ liveblogId, competitions ]
	);
	return useMemo( () => {
		const board = JSON.parse( names );
		const following = lineups.filter( ( { isFollowing } ) => isFollowing );
		if ( ! board && ! following.length ) {
			return null;
		}
		const [ home, away ] = board ?? [];
		const findTeam = ( key ) =>
			following.find( ( { side, team } ) => side === key && team )?.team;
		return {
			home: home || findTeam( 'home' ) || __( 'Home', 'gaffr' ),
			away: away || findTeam( 'away' ) || __( 'Away', 'gaffr' ),
		};
	}, [ names, lineups ] );
}

/**
 * Get the team names for a block that has none of its own: those of the scoreboard in
 * the post. With scoreboards of several matches, nobody can tell which it is.
 *
 * Mirrors gaffr_fill_team_names() in PHP.
 *
 * @return {{home: string, away: string}} Names, empty when not known.
 */
export function useScoreboardNames() {
	const competitions = useCompetitions( useHasCompetition() );
	// As text, which stays the same between renders.
	const names = useSelect(
		( select ) => {
			const { getBlockAttributes } = select( blockEditorStore );
			const ids = getLiveblogIds( select );
			const all = getBlocksInPost( select, 'gaffr/scoreboard' ).map(
				( clientId ) => {
					const attributes = getBlockAttributes( clientId );
					const { homeName, awayName } = attributes;
					const linked = getLinkedTeams(
						select,
						getFollowedId( attributes, ids )
					);
					if ( linked ) {
						return JSON.stringify( {
							home: linked.home.name,
							away: linked.away.name,
						} );
					}
					return JSON.stringify( {
						home: toText( homeName ),
						away: toText( awayName ),
					} );
				}
			);
			return new Set( all ).size === 1 ? all[ 0 ] : '';
		},
		[ competitions ]
	);
	return useMemo(
		() => ( names ? JSON.parse( names ) : { home: '', away: '' } ),
		[ names ]
	);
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
