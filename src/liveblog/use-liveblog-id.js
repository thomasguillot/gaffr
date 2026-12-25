import { store as blockEditorStore } from '@wordpress/block-editor';
import { useDispatch, useRegistry } from '@wordpress/data';
import { useEffect } from '@wordpress/element';

const owners = new Map();
const assigned = new Map();

function createId() {
	const bytes = window.crypto.getRandomValues( new Uint8Array( 10 ) );
	return Array.from( bytes, ( byte ) =>
		byte.toString( 16 ).padStart( 2, '0' )
	).join( '' );
}

/**
 * Gives the block an ID, and a new one when it is a copy of a block that is
 * still in the editor. The first block to use an ID keeps it, so a copy pasted
 * above the original does not take over its entries, and a block that is cut
 * and pasted keeps its own.
 *
 * @param {string}  clientId   Block client ID.
 * @param {string}  liveblogId Current live blog ID.
 * @param {boolean} isDisabled Whether to leave the block as it is.
 */
export default function useLiveblogId( clientId, liveblogId, isDisabled ) {
	const registry = useRegistry();
	const { updateBlockAttributes, __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );

	useEffect( () => {
		if ( isDisabled ) {
			return;
		}
		const { getBlock } = registry.select( blockEditorStore );
		const owner = owners.get( liveblogId );
		const isCopy =
			owner &&
			owner !== clientId &&
			getBlock( owner )?.attributes.liveblogId === liveblogId;

		if ( liveblogId && ! isCopy ) {
			owners.set( liveblogId, clientId );
			return;
		}
		// Undo can take the ID away again. Entries hang on it, so give it back.
		const id = ( ! liveblogId && assigned.get( clientId ) ) || createId();
		assigned.set( clientId, id );
		owners.set( id, clientId );
		__unstableMarkNextChangeAsNotPersistent();
		updateBlockAttributes( clientId, { liveblogId: id } );
	}, [
		clientId,
		liveblogId,
		isDisabled,
		registry,
		updateBlockAttributes,
		__unstableMarkNextChangeAsNotPersistent,
	] );
}
