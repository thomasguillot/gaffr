import { registerBlockType } from '@wordpress/blocks';
import { decodeEntities } from '@wordpress/html-entities';

import metadata from './block.json';
import Edit from './edit';
import { playerIcon as icon } from '../../shared/icons';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	__experimentalLabel: ( { label, value } ) =>
		decodeEntities( [ value, label ].filter( Boolean ).join( ' ' ) ),
} );
