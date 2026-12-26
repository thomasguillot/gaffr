import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import variations from './variations';
import { lineupIcon as icon } from '../shared/icons';
import getFullWidth from '../shared/wide-only';
import './style.scss';
import './editor.scss';

const save = () => null;

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save,
	deprecated: [ getFullWidth( metadata, save ) ],
	variations,
} );
