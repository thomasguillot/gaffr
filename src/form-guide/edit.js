import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import { __, sprintf } from '@wordpress/i18n';

import { getResults } from '../shared/results';
import getGapStyle from '../shared/gap';
import { LabelSettings } from '../shared/label-settings';
import { Text } from '../shared/text';
import useTabWithin from '../shared/use-tab-within';

const DEFAULT_BLOCK = { name: 'gaffr/form-result' };

export default function Edit( { attributes, setAttributes } ) {
	const { teamName, labels } = attributes;
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'gaffr-form-guide__results' },
		{
			defaultBlock: DEFAULT_BLOCK,
			directInsert: true,
			orientation: 'horizontal',
		}
	);
	const getField = ( key, label, placeholder ) => ( {
		key,
		label,
		placeholder,
		value: labels[ key ] ?? '',
		onChange: ( value ) =>
			setAttributes( { labels: { ...labels, [ key ]: value } } ),
	} );

	return (
		<div
			{ ...useBlockProps( {
				ref: useTabWithin(),
				style: getGapStyle( attributes ),
			} ) }
		>
			<LabelSettings
				title={ __( 'Result labels', 'gaffr' ) }
				fields={ Object.entries( getResults() ).flatMap(
					( [ key, [ letter, name ] ] ) => [
						getField( key + 'Name', name, name ),
						{
							...getField(
								key,
								sprintf(
									/* translators: %s: result, such as "Win". */
									__( 'Letter for %s', 'gaffr' ),
									name
								),
								letter
							),
							maxLength: 3,
						},
					]
				) }
			/>
			<Text
				identifier="teamName"
				className="gaffr-form-guide__team"
				label={ __( 'Team', 'gaffr' ) }
				value={ teamName }
				onChange={ ( value ) => setAttributes( { teamName: value } ) }
			/>
			<ol { ...innerBlocksProps } />
		</div>
	);
}
