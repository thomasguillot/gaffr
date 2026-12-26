import { registerBlockType } from '@wordpress/blocks';

import metadata from './block.json';
import Edit from './edit';
import { formIcon as icon } from '../../shared/icons';
import { getResults } from '../results';

registerBlockType( metadata.name, {
	icon,
	edit: Edit,
	save: () => null,
	__experimentalLabel: ( { result, opponent, score } ) =>
		[ getResults()[ result ]?.[ 1 ], opponent, score ]
			.filter( Boolean )
			.join( ' ' ),
} );
