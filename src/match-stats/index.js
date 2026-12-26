import { InnerBlocks } from '@wordpress/block-editor';
import { registerBlockType } from '@wordpress/blocks';
import { __ } from '@wordpress/i18n';

import metadata from './block.json';
import Edit from './edit';
import { statsIcon as icon } from '../shared/icons';
import './style.scss';
import './editor.scss';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => <InnerBlocks.Content />,
	template: [
		__( 'Possession', 'gaffr' ),
		__( 'Shots', 'gaffr' ),
		__( 'Shots on target', 'gaffr' ),
	].map( ( label ) => [ 'gaffr/match-stat', { label } ] ),
} );
