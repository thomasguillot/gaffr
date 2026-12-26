import { InnerBlocks } from '@wordpress/block-editor';
import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';

import metadata from './block.json';
import Edit from './edit';
import transforms from './transforms';
import { playerIcon as icon } from '../shared/icons';
import getFullWidth from '../shared/wide-only';
import './style.scss';
import './editor.scss';

const save = () => <InnerBlocks.Content />;

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save,
	deprecated: [ getFullWidth( metadata, save ) ],
	transforms,
	template: [
		__( 'Games', 'gaffr' ),
		__( 'Goals', 'gaffr' ),
		__( 'Assists', 'gaffr' ),
	].map( ( label ) => [ 'gaffr/player-stat', { label } ] ),
} );
