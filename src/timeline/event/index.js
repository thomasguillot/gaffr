import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import { timelineIcon as icon } from '../../shared/icons';
import { getLabel } from '../../shared/label';
import { getKindLabel } from '../../shared/kinds';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	__experimentalLabel: getLabel( ( { minute, kind, text } ) => [
		minute,
		getKindLabel( kind ),
		text,
	] ),
} );
