import {
	BlockControls,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';

import ChoiceMenu from './choice-menu';
import { liveblogIcon } from './icons';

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
 * Picks what a block shows: what is entered in it, or a live blog in the post.
 *
 * Adds itself to the block toolbar. Not shown when there is nothing to pick.
 *
 * @param {Object}   props
 * @param {string}   props.value    Live blog ID, or an empty string.
 * @param {Function} props.onChange Called with the new ID.
 */
export default function SourceMenu( { value, onChange } ) {
	const ids = useLiveblogIds();
	if ( ! ids.length && ! value ) {
		return null;
	}
	return (
		<BlockControls group="block">
			<ChoiceMenu
				icon={ liveblogIcon }
				label={ __( 'Change source', 'gaffr' ) }
				value={ value }
				choices={ [
					{ value: '', label: __( 'Entered manually', 'gaffr' ) },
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
			/>
		</BlockControls>
	);
}
