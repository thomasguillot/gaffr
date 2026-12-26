import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import { statsIcon as icon } from '../../shared/icons';
import { getLabel } from '../../shared/label';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	__experimentalLabel: getLabel( ( { value, label } ) => [ value, label ] ),
} );
