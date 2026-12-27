import apiFetch from '@wordpress/api-fetch';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import { useEffect, useRef, useState } from '@wordpress/element';

import { findBlockFollower, getFollowedId, useKeepWhenRemoved } from './follow';
import { refresh } from './liveblog-loader';
import { getServerTime } from './server-time';
import { useLiveblogIds } from './source-menu';
import { getSport } from './sports';
import useLiveblogData, { getPath } from './use-liveblog-data';

const NONE = {};

// What was put into a block after the end, by client ID: what showed, and the time that
// the block has since. Not in the block, which is mounted again when it moves.
const keptStates = new Map();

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
 * @param {Function} props.keep       Gets the attributes that show now, to save them in
 *                                    the block: when the live blog has ended, or is
 *                                    removed from the post. Returns a function that takes
 *                                    that back.
 * @param {Function} props.isEditing  Whether there are changes that are not published yet.
 *                                    What shows is not saved in the block meanwhile. Gets
 *                                    an object with `liveblogId`, `status`, `state` and
 *                                    `isKept`, as this returns them. Optional.
 * @return {Object} `liveblogs`: IDs of the live blogs in the post. `liveblogId`: the one
 *                  that the block follows, or an empty string. `status` of that live blog,
 *                  empty until it is known. `state`: attributes, before, version, asOf,
 *                  isUpdated and isSaved, or null until the post is saved. `error`: message.
 *                  `isPublishing`: whether a request is running.
 *                  `follow( id )`: follow a live blog, or none with an empty string. The
 *                  block then keeps what it shows.
 *                  `publish( attributes, from, isForced )`: publish attributes without
 *                  saving the post. `from` is the state that they are based on: entries
 *                  after it change them. Resolves to null, or to the error, with the code
 *                  "gaffr_follower_changed" when somebody else was faster and it is not
 *                  forced.
 *                  `kept`: "post" when the saved post has what shows now, "block" when the
 *                  block has it and the post has to be saved, or an empty string.
 *                  `isKept`: whether the block has something that was put there after the
 *                  end, maybe from before the last change.
 *                  `unit`: slug of what the live blog counts, such as "lap", or an empty
 *                  string for minutes. `count`: the number that it is at, or 0.
 *                  `correction`: what a corrected entry from before the end would make of
 *                  the block, as attributes, and isEdited when that would replace changes by
 *                  hand. Null when there is nothing to ask.
 *                  `answerCorrection( isWanted )`: put that into the block, or keep what
 *                  is there.
 *                  `keepNow()`: put what shows now into the block. After the end of the
 *                  live blog this happens by itself, except in a post that is opened later.
 */
export default function useFollower( {
	name,
	clientId,
	postId,
	attributes,
	keep,
	isEditing = () => false,
} ) {
	const registry = useRegistry();
	const {
		updateBlockAttributes,
		__unstableMarkLastChangeAsPersistent: endUndoStep,
	} = useDispatch( blockEditorStore );
	const liveblogs = useLiveblogIds();
	const wantedId = postId ? getFollowedId( attributes, liveblogs ) : '';
	const isFollowing = useSelect(
		( select ) =>
			!! wantedId &&
			findBlockFollower( select, wantedId, name ) === clientId,
		[ wantedId, name, clientId ]
	);
	const liveblogId = isFollowing ? wantedId : '';
	const { sport, unit = '' } = useSelect(
		( select ) => {
			const { getBlockAttributes, getBlocksByName } =
				select( blockEditorStore );
			return (
				getBlocksByName( 'gaffr/liveblog' )
					.map( getBlockAttributes )
					.find( ( other ) => other?.liveblogId === liveblogId ) ??
				NONE
			);
		},
		[ liveblogId ]
	);
	const { data, error } = useLiveblogData( postId, liveblogId, 'counted' );
	const state = data?.followers?.[ name ] ?? null;
	const [ isPublishing, setIsPublishing ] = useState( false );

	useKeepWhenRemoved( liveblogId, liveblogs, () =>
		state ? keep( state.attributes ) : () => {}
	);

	const status = data?.status ?? '';
	const shown = state && JSON.stringify( state.attributes );
	const corrected =
		state?.correction && JSON.stringify( state.correction.attributes );
	const lastKept = keptStates.get( clientId );
	const isKept =
		!! lastKept?.time && lastKept.time === attributes.followsSince;
	let kept = '';
	if ( status === 'ended' && state ) {
		if ( isKept && state.written !== lastKept.time ) {
			// Not saved yet. Something else can have happened since.
			kept = lastKept.shown === shown ? 'block' : '';
		} else if ( state.isSaved ) {
			kept = 'post';
		}
	}
	const isAsked =
		!! corrected && ! ( isKept && lastKept.corrected === corrected );

	const isAnswering = useRef( false );
	// The server remembers what the table is made of before it goes into the block. From
	// then on no correction is lost, whatever the editor does next.
	const answer = async ( value ) => {
		if ( isAnswering.current ) {
			return;
		}
		isAnswering.current = true;
		const path = getPath( postId, liveblogId );
		try {
			const { final, followers } = await apiFetch( {
				path,
				method: 'PUT',
				data: { follower: { name, answer: value } },
			} );
			if ( value !== 'keep' ) {
				keptStates.set( clientId, {
					shown,
					time: final.followsSince,
					corrected: value === 'update' ? corrected : undefined,
				} );
				registry.batch( () => {
					keep( final.attributes );
					updateBlockAttributes( clientId, {
						followsSince: final.followsSince,
					} );
					endUndoStep();
				} );
			}
			refresh( path, { followers } );
		} finally {
			isAnswering.current = false;
		}
	};
	const keepNow = () => answer( '' );
	const latest = useRef();
	latest.current = keepNow;

	const hasRun = useRef( false );
	const isWaiting = isEditing( { liveblogId, status, state, isKept } );
	useEffect( () => {
		if ( ! shown || ! status ) {
			return;
		}
		if ( status !== 'ended' ) {
			hasRun.current = true;
			return;
		}
		if ( ! hasRun.current && ! keptStates.has( clientId ) ) {
			// Opening a post is not a reason to change it.
			keptStates.set( clientId, { shown, time: 0 } );
		}
		if (
			! kept &&
			! isWaiting &&
			// What shows then lacks the later entries. They count once it works again.
			! state.error &&
			keptStates.get( clientId )?.shown !== shown
		) {
			// Tried again with the next answer from the server.
			latest.current().catch( () => {} );
		}
	}, [ clientId, status, state, shown, kept, isWaiting ] );

	const isSaving = useSelect(
		( select ) => !! select( 'core/editor' )?.isSavingPost?.(),
		[]
	);
	const wasSaving = useRef( false );
	useEffect( () => {
		if ( wasSaving.current && ! isSaving && liveblogId ) {
			refresh( getPath( postId, liveblogId ) );
		}
		wasSaving.current = isSaving;
	}, [ isSaving, postId, liveblogId ] );

	const follow = ( id ) => {
		if ( id === liveblogId ) {
			return;
		}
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
			if ( ! id && state ) {
				keep( state.attributes );
			}
			others.forEach( ( other ) =>
				updateBlockAttributes( other, { source: 'manual' } )
			);
			updateBlockAttributes( clientId, {
				source: id ? 'liveblog' : 'manual',
				liveblogId: id === liveblogs[ 0 ] ? '' : id,
				// What it shows now has the entries until now in it.
				followsSince: id ? getServerTime() : 0,
			} );
		} );
	};

	const publish = async ( values, from = state, isForced = false ) => {
		const path = getPath( postId, liveblogId );
		setIsPublishing( true );
		try {
			const { followers } = await apiFetch( {
				path,
				method: 'PUT',
				data: {
					follower: {
						name,
						attributes: values,
						version: isForced ? null : from.version,
						asOf: from.asOf,
					},
				},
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
		status,
		state,
		unit: unit || Object.keys( getSport( sport )?.units ?? {} )[ 0 ] || '',
		count: data?.count?.number ?? 0,
		kept,
		isKept,
		keepNow,
		correction: isAsked ? state.correction : null,
		answerCorrection: ( isWanted ) =>
			answer( isWanted ? 'update' : 'keep' ),
		error,
		isPublishing,
		follow,
		publish,
	};
}
