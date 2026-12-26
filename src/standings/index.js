import {
	createBlock,
	registerBlockType,
	store as blocksStore,
} from '@wordpress/blocks';
import { select } from '@wordpress/data';
import { escapeHTML } from '@wordpress/escape-html';

import metadata from './block.json';
import { getSoccerColumns } from './columns';
import Edit from './edit';
import { getFormColumn } from './form';
import { fillRows, hasTeams, htmlToText } from './paste';
import changeRows from './updated';
import { getNamedZones } from './zones';
import { standingsIcon as icon } from '../shared/icons';
import './style.scss';
import './editor.scss';

const readTableBlock = ( { head = [], body = [], foot = [] } ) =>
	[ ...head, ...body, ...foot ].map( ( { cells } ) =>
		cells.map( ( { content } ) => htmlToText( content ) )
	);

function readRows( attributes ) {
	const cells = readTableBlock( attributes );
	return (
		hasTeams( cells ) &&
		fillRows( [], cells, {
			allColumns: [ ...getSoccerColumns(), getFormColumn() ],
			withMovement: true,
		} )
	);
}

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	transforms: {
		from: [
			{
				type: 'block',
				blocks: [ 'core/table' ],
				isMatch: ( attributes ) => !! readRows( attributes ),
				transform: ( attributes ) => {
					const rows = readRows( attributes );
					return createBlock( metadata.name, {
						align: attributes.align,
						anchor: attributes.anchor,
						caption: escapeHTML( htmlToText( attributes.caption ) ),
						...changeRows( [], rows ),
						showForm: rows.some( ( { form } ) => form ),
						showMovement: rows.some( ( { movement } ) => movement ),
						zones: getNamedZones(
							select( blocksStore ).getDefaultBlockVariation(
								metadata.name
							)?.attributes?.zones
						),
					} );
				},
			},
		],
	},
} );
