import apiFetch from '@wordpress/api-fetch';
import { Button } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';

import { getText } from './unsent';
import { getKindLabel } from '../shared/kinds';

/**
 * Lists the entries that were deleted last, to bring them back.
 *
 * @param {Object}   props
 * @param {number}   props.postId     ID of the post that contains the block.
 * @param {string}   props.liveblogId Live blog ID.
 * @param {number}   props.count      Number of entries. The list is loaded again when it changes.
 * @param {Object}   props.labels     Replacement kind labels.
 * @param {Function} props.onRestore  Brings an entry back, by ID. Resolves to whether it worked.
 */
export default function DeletedEntries( {
	postId,
	liveblogId,
	count,
	labels,
	onRestore,
} ) {
	const id = useInstanceId( DeletedEntries, 'gaffr-deleted' );
	const [ entries, setEntries ] = useState( [] );
	const [ isOpen, setIsOpen ] = useState( false );

	useEffect( () => {
		let isCurrent = true;
		apiFetch( {
			path: addQueryArgs(
				`/gaffr/v1/liveblogs/${ postId }/${ liveblogId }/entries`,
				{ deleted: true }
			),
		} ).then(
			( list ) => isCurrent && setEntries( list ),
			// The list is an extra: without it, the block works as before.
			() => {}
		);
		return () => {
			isCurrent = false;
		};
	}, [ postId, liveblogId, count ] );

	if ( ! entries.length ) {
		return null;
	}

	const describe = ( entry ) =>
		[
			entry.label,
			getKindLabel( entry.kind, labels ),
			getText( entry.content ) || entry.summary || entry.imageAlt,
		]
			.filter( Boolean )
			.join( ' ' );

	return (
		<div className="gaffr-ui gaffr-liveblog__deleted">
			<Button
				__next40pxDefaultSize
				variant="tertiary"
				aria-expanded={ isOpen }
				aria-controls={ id }
				onClick={ () => setIsOpen( ! isOpen ) }
			>
				{ __( 'Recently Deleted', 'gaffr' ) }
			</Button>
			<ul id={ id } hidden={ ! isOpen }>
				{ entries.map( ( entry ) => (
					<li key={ entry.id }>
						<span>{ describe( entry ) }</span>
						<Button
							size="compact"
							variant="secondary"
							aria-label={ sprintf(
								/* translators: %s: start of an entry. */
								__( 'Restore: %s', 'gaffr' ),
								describe( entry )
							) }
							onClick={ async () => {
								if ( await onRestore( entry.id ) ) {
									setEntries( ( list ) =>
										list.filter(
											( item ) => item !== entry
										)
									);
								}
							} }
						>
							{ __( 'Restore', 'gaffr' ) }
						</Button>
					</li>
				) ) }
			</ul>
		</div>
	);
}
