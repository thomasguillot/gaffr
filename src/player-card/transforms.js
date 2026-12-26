import { createBlock, isUnmodifiedDefaultBlock } from '@wordpress/blocks';
import { escapeHTML } from '@wordpress/escape-html';

const ALIGNMENTS = [ 'wide', 'full' ];

const createCard = ( { align, anchor }, photo, name = '' ) =>
	createBlock( 'gaffr/player-card', {
		align: ALIGNMENTS.includes( align ) ? align : undefined,
		anchor,
		name,
		photo: photo.url ? photo : {},
	} );

const getPlainText = ( content ) =>
	escapeHTML( content.toPlainText().replace( /\s+/g, ' ' ).trim() );

export default {
	from: [
		{
			type: 'block',
			blocks: [ 'core/media-text' ],
			isMatch: ( { mediaType, mediaUrl, useFeaturedImage } ) =>
				! useFeaturedImage && ( ! mediaUrl || mediaType === 'image' ),
			transform: ( attributes, innerBlocks ) => {
				const {
					mediaId: id,
					mediaUrl: url,
					mediaAlt: alt,
				} = attributes;
				const heading = innerBlocks.find(
					( { name } ) => name === 'core/heading'
				);
				return [
					createCard(
						attributes,
						{ id, url, alt },
						heading && getPlainText( heading.attributes.content )
					),
					...innerBlocks.filter(
						( block ) =>
							block !== heading &&
							! isUnmodifiedDefaultBlock( block )
					),
				];
			},
		},
		{
			type: 'block',
			blocks: [ 'core/image' ],
			transform: ( attributes ) => {
				const { id, url, alt } = attributes;
				return createCard( attributes, { id, url, alt } );
			},
		},
	],
};
