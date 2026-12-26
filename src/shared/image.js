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
