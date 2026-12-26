import { store as blockEditorStore } from '@wordpress/block-editor';
import { useRegistry } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';

import { getLiveblogIds } from '../shared/follow';

/**
 * Says what happens to the entries when the block is removed.
 *
 * @param {number} postId     ID of the post that contains the block.
 * @param {string} liveblogId Live blog ID.
 * @param {number} count      Number of entries.
 * @return {Object} Ref. Set it to true when the entries stay in the post.
 */
export default function useRemovalNotice( postId, liveblogId, count ) {
	const registry = useRegistry();
	const isKept = useRef( false );
	const latestCount = useRef();
	latestCount.current = count;

	useEffect(
		() => () => {
			// The block also goes from the screen in the code editor, or when
			// another post is opened. Then it is still there, or its post is not.
			setTimeout( () => {
				const { select, dispatch } = registry;
				if (
					isKept.current ||
					! latestCount.current ||
					select( 'core/editor' )?.getCurrentPostId() !== postId ||
					! select( blockEditorStore ).getBlockCount() ||
					getLiveblogIds( select ).includes( liveblogId )
				) {
					return;
				}
				dispatch( noticesStore ).createNotice(
					'info',
					sprintf(
						/* translators: %d: number of entries. */
						_n(
							'Live blog removed. Its %d entry leaves the page when you save. To keep it as text, undo this and choose Convert to blocks.',
							'Live blog removed. Its %d entries leave the page when you save. To keep them as text, undo this and choose Convert to blocks.',
							latestCount.current,
							'gaffr'
						),
						latestCount.current
					),
					{
						id: 'gaffr-liveblog-removed',
						type: 'snackbar',
						explicitDismiss: true,
						actions: [
							{
								label: __( 'Undo', 'gaffr' ),
								onClick: () => dispatch( 'core/editor' ).undo(),
							},
						],
					}
				);
			}, 0 );
		},
		[ registry, postId, liveblogId ]
	);
	return isKept;
}
