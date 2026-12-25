import { store as blockEditorStore } from '@wordpress/block-editor';
import { SelectControl } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';

/**
 * Get the IDs of the live blogs in the post.
 *
 * @return {string[]} Live blog IDs.
 */
export function useLiveblogIds() {
	const ids = useSelect( ( select ) => {
		const { getBlocksByName, getBlockAttributes } =
			select( blockEditorStore );
		return getBlocksByName( 'gaffr/liveblog' )
			.map( ( id ) => getBlockAttributes( id )?.liveblogId )
			.filter( Boolean )
			.join();
	}, [] );
	return ids ? ids.split( ',' ) : [];
}

/**
 * Picks a live blog for a block to follow.
 *
 * @param {Object} props
 * @param {string} props.value    Live blog ID, or an empty string.
 * @param {Object} props.onChange Called with the new ID.
 */
export default function LiveblogSelect( { value, onChange, ...props } ) {
	const ids = useLiveblogIds();
	return (
		<SelectControl
			__next40pxDefaultSize
			value={ value }
			options={ [
				{ value: '', label: __( 'Typed here', 'gaffr' ) },
				...ids.map( ( id, index ) => ( {
					value: id,
					label:
						ids.length > 1
							? sprintf(
									/* translators: %d: which live blog in the post. */
									__( 'Live blog %d', 'gaffr' ),
									index + 1
								)
							: __( 'Live blog', 'gaffr' ),
				} ) ),
			] }
			onChange={ onChange }
			{ ...props }
		/>
	);
}
