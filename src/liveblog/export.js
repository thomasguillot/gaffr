import { createBlock } from '@wordpress/blocks';
import { escapeHTML } from '@wordpress/escape-html';
import { __ } from '@wordpress/i18n';

import { getKindLabel } from '../shared/kinds';

const textOf = ( entry ) => entry.content || escapeHTML( entry.player );

const timeOf = ( entry, timeFormat ) =>
	timeFormat === 'clock' || ! entry.minute ? entry.clock : entry.minute;

/**
 * Turn entries into core blocks: a heading and a list for the key events, then
 * a paragraph for each entry, and an image block for an entry's image.
 *
 * @param {Object[]} entries    Entries, newest first.
 * @param {Object}   attributes Block attributes.
 * @param {Object}   labels     Replacement kind labels.
 * @return {Object[]} Blocks.
 */
export default function toBlocks( entries, attributes, labels ) {
	const { order, timeFormat, showKinds, showKeyEvents } = attributes;
	const blocks = [];
	const oldestFirst = [ ...entries ].reverse();

	const lead = ( entry, withKind ) => {
		const kind = withKind ? getKindLabel( entry.kind, labels ) : '';
		const text = [ timeOf( entry, timeFormat ), kind ]
			.filter( Boolean )
			.join( ' · ' );
		return '<strong>' + escapeHTML( text ) + '</strong>';
	};

	const pinned = oldestFirst.filter( ( entry ) => entry.pinned );
	if ( showKeyEvents && pinned.length ) {
		blocks.push(
			createBlock( 'core/heading', {
				content: __( 'Key events', 'gaffr' ),
				level: 2,
			} ),
			createBlock(
				'core/list',
				{},
				pinned.map( ( entry ) =>
					createBlock( 'core/list-item', {
						content:
							lead( entry, ! entry.content ) +
							( textOf( entry ) ? ' ' + textOf( entry ) : '' ),
					} )
				)
			)
		);
	}

	( order === 'asc' ? oldestFirst : entries ).forEach( ( entry ) => {
		blocks.push(
			createBlock( 'core/paragraph', {
				content:
					lead( entry, showKinds || ! entry.content ) +
					( textOf( entry ) ? ' ' + textOf( entry ) : '' ),
			} )
		);
		if ( entry.imageUrl ) {
			blocks.push(
				createBlock( 'core/image', {
					id: entry.image,
					url: entry.imageUrl,
					alt: entry.imageAlt,
					sizeSlug: 'large',
					linkDestination: 'none',
				} )
			);
		}
	} );

	return blocks;
}
