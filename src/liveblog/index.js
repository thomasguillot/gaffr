import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import { liveblogIcon as icon } from '../shared/icons';
import useFollower from '../shared/use-follower';
import './style.scss';
import './editor.scss';

// For the blocks of other plugins that follow a live blog.
window.gaffr = { ...window.gaffr, useFollower };

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
} );
