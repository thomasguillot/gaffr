import {
	BlockControls,
	InspectorControls,
	useBlockProps,
} from '@wordpress/block-editor';
import { PanelBody, TextControl, ToolbarButton } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { getResults } from '../results';

export default function Edit( { attributes, setAttributes, context } ) {
	const { result, opponent, score } = attributes;
	const labels = context[ 'gaffr/resultLabels' ] ?? {};
	const results = getResults();
	const getLetter = ( key ) => labels[ key ] || results[ key ]?.[ 0 ] || '–';

	return (
		<li { ...useBlockProps( { className: 'gaffr-form-guide__result' } ) }>
			<BlockControls group="block">
				{ Object.entries( results ).map( ( [ key, [ , name ] ] ) => (
					<ToolbarButton
						key={ key }
						label={ labels[ key + 'Name' ] || name }
						isPressed={ key === result }
						onClick={ () => setAttributes( { result: key } ) }
					>
						{ getLetter( key ) }
					</ToolbarButton>
				) ) }
			</BlockControls>
			<InspectorControls>
				<PanelBody title={ __( 'Match', 'gaffr' ) }>
					<TextControl
						__next40pxDefaultSize
						label={ __( 'Opponent', 'gaffr' ) }
						value={ opponent }
						onChange={ ( value ) =>
							setAttributes( { opponent: value } )
						}
					/>
					<TextControl
						__next40pxDefaultSize
						label={ __( 'Score', 'gaffr' ) }
						value={ score }
						onChange={ ( value ) =>
							setAttributes( { score: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<span
				className={
					'gaffr-form-guide__chip' +
					( result ? ' gaffr-form-guide__chip--' + result : '' )
				}
			>
				{ getLetter( result ) }
			</span>
		</li>
	);
}
