import { useBlockProps } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

import { getShare } from '../share';
import { Text, useRemoveWhenEmpty } from '../../shared/text';

export default function Edit( { attributes, setAttributes, clientId } ) {
	const { label, home, away } = attributes;
	const onRemove = useRemoveWhenEmpty( clientId, [ label, home, away ] );
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	return (
		<li { ...useBlockProps( { className: 'gaffr-match-stats__row' } ) }>
			<div className="gaffr-match-stats__values">
				<Text
					identifier="home"
					className="gaffr-match-stats__value"
					label={ __( 'Home value', 'gaffr' ) }
					placeholder="0"
					value={ home }
					onChange={ set( 'home' ) }
					onRemove={ onRemove }
				/>
				<Text
					identifier="label"
					className="gaffr-match-stats__label"
					label={ __( 'Stat', 'gaffr' ) }
					value={ label }
					onChange={ set( 'label' ) }
					onRemove={ onRemove }
				/>
				<Text
					identifier="away"
					className="gaffr-match-stats__value"
					label={ __( 'Away value', 'gaffr' ) }
					placeholder="0"
					value={ away }
					onChange={ set( 'away' ) }
					onRemove={ onRemove }
				/>
			</div>
			<div
				className="gaffr-match-stats__bar"
				style={ { '--gaffr-share': getShare( home, away ) + '%' } }
			/>
		</li>
	);
}
