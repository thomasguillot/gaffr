import { registerBlockType } from '@wordpress/blocks';
import { decodeEntities } from '@wordpress/html-entities';

import metadata from './block.json';
import Edit from './edit';
import { statsIcon as icon } from '../../shared/icons';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	__experimentalLabel: ( { metadata: meta, label }, { context } ) => {
		if ( context === 'visual' ) {
			return undefined;
		}
		return (
			( context !== 'accessibility' && meta?.name ) ||
			decodeEntities( label )
		);
	},
} );
