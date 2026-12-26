import { useBlockProps } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

import { Text, useRemoveWhenEmpty } from '../../shared/text';

export default function Edit( { attributes, setAttributes, clientId } ) {
	const { label, value } = attributes;
	const onRemove = useRemoveWhenEmpty( clientId, [ label, value ] );

	return (
		<div { ...useBlockProps( { className: 'gaffr-player-card__stat' } ) }>
			<Text
				identifier="label"
				className="gaffr-player-card__stat-label"
				label={ __( 'Stat', 'gaffr' ) }
				value={ label }
				onChange={ ( text ) => setAttributes( { label: text } ) }
				onRemove={ onRemove }
			/>
			<Text
				identifier="value"
				className="gaffr-player-card__stat-value"
				label={ __( 'Value', 'gaffr' ) }
				placeholder="0"
				value={ value }
				onChange={ ( text ) => setAttributes( { value: text } ) }
				onRemove={ onRemove }
			/>
		</div>
	);
}
