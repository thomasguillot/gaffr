import { registerBlockType } from '@wordpress/blocks';
import { decodeEntities } from '@wordpress/html-entities';

import metadata from './block.json';
import Edit from './edit';
import { timelineIcon as icon } from '../../shared/icons';
import { getKindLabel } from '../../shared/kinds';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	__experimentalLabel: ( { minute, kind, text } ) =>
		decodeEntities(
			[ minute, getKindLabel( kind ), text ].filter( Boolean ).join( ' ' )
		),
} );
