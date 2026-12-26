import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import variations from './variations';
import { lineupIcon as icon } from '../shared/icons';
import './style.scss';
import './editor.scss';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	variations,
} );
