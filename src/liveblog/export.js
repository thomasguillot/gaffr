import { createBlock } from '@wordpress/blocks';
import { escapeHTML } from '@wordpress/escape-html';
import { __ } from '@wordpress/i18n';

import getWho, { getLine } from './who';
import { getKindLabel } from '../shared/kinds';
import { getTimeLabel, getUnit } from '../shared/sports';

export const timeOf = ( entry, timeFormat, unit ) =>
	timeFormat === 'clock' ? entry.clock : getTimeLabel( entry, unit );

/**
 * Turn entries into core blocks: a heading and a list for the key events, then
 * a paragraph for each entry, and an image block for an entry's image.
 *
 * @param {Object[]} entries    Entries, newest first.
 * @param {Object}   attributes Block attributes.
 * @param {Object}   labels     Replacement kind labels.
 * @param {?Object}  teams      Names for home and away, if known.
 * @return {Object[]} Blocks.
 */
export default function toBlocks( entries, attributes, labels, teams ) {
	const { order, timeFormat, showKinds, showKeyEvents } = attributes;
	const unit = getUnit( attributes.sport, attributes.unit );
	const blocks = [];
	const oldestFirst = [ ...entries ].reverse();

	const lead = ( entry, withKind = false, who = '' ) => {
		const kind = withKind ? getKindLabel( entry.shown, labels ) : '';
		const text = [ timeOf( entry, timeFormat, unit ), kind, who ]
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
							lead( entry ) +
							' ' +
							escapeHTML( getLine( entry, labels, teams ) ),
					} )
				)
			)
		);
	}

	( order === 'asc' ? oldestFirst : entries ).forEach( ( entry ) => {
		blocks.push(
			createBlock( 'core/paragraph', {
				content:
					lead(
						entry,
						showKinds || ! entry.content,
						getWho( entry, teams )
					) + ( entry.content ? ' ' + entry.content : '' ),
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
