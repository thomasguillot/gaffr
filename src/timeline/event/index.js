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
	__experimentalLabel: ( { metadata: meta, ...event }, { context } ) => {
		if ( context === 'visual' ) {
			return undefined;
		}
		return (
			( context !== 'accessibility' && meta?.name ) ||
			decodeEntities(
				[ event.minute, getKindLabel( event.kind ), event.text ]
					.filter( Boolean )
					.join( ' ' )
			)
		);
	},
} );
