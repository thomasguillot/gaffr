import { BlockControls, MediaReplaceFlow } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

/**
 * Turn an item from the media library into an image attribute.
 *
 * @param {Object} media Media item.
 * @return {Object|null} id, url and alt, or null while the file is uploading.
 */
export function toImage( media ) {
	if ( ! media?.id ) {
		return null;
	}
	return {
		id: media.id,
		url: media.sizes?.medium?.url ?? media.url,
		alt: media.alt ?? '',
	};
}

/**
 * Adds, replaces and removes an image, in the block toolbar.
 *
 * @param {Object}   props
 * @param {Object}   props.value    Image: id, url and alt.
 * @param {Function} props.onChange Called with the image, or an empty object.
 * @param {string}   props.addLabel Button text when there is no image.
 */
export default function ImageToolbar( {
	value,
	onChange,
	addLabel = __( 'Add image', 'gaffr' ),
} ) {
	return (
		<BlockControls group="other">
			<MediaReplaceFlow
				name={ value?.url ? __( 'Replace', 'gaffr' ) : addLabel }
				mediaId={ value?.id }
				mediaURL={ value?.url }
				allowedTypes={ [ 'image' ] }
				accept="image/*"
				onSelect={ ( media ) => {
					const image = toImage( media );
					if ( image ) {
						onChange( image );
					}
				} }
				onReset={ () => onChange( {} ) }
			/>
		</BlockControls>
	);
}
