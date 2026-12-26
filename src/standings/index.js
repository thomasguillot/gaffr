import {
	createBlock,
	registerBlockType,
	store as blocksStore,
} from '@wordpress/blocks';
import { select } from '@wordpress/data';
import { escapeHTML } from '@wordpress/escape-html';

import metadata from './block.json';
import { getSoccerColumns } from './columns';
import getDeprecated from './deprecated';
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

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	deprecated: getDeprecated( metadata ),
	transforms: {
		from: [
			{
				type: 'block',
				blocks: [ 'core/table' ],
				isMatch: ( attributes ) =>
					hasTeams( readTableBlock( attributes ) ),
				transform: ( attributes ) => {
					const rows = fillRows( [], readTableBlock( attributes ), {
						allColumns: [ ...getSoccerColumns(), getFormColumn() ],
					} );
					return createBlock( metadata.name, {
						align: attributes.align,
						anchor: attributes.anchor,
						caption: escapeHTML( htmlToText( attributes.caption ) ),
						...changeRows( [], rows ),
						showForm: rows.some( ( { form } ) => form ),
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
