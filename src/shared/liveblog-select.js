import { SelectControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

import { useLiveblogIds } from './source-menu';

export { useLiveblogIds };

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
