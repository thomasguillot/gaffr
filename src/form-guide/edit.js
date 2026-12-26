import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { PanelBody, TextControl } from '@wordpress/components';
import { __, _x } from '@wordpress/i18n';

import { Rows, RowSelect, Text } from '../shared/fields';
import useTabWithin from '../shared/use-tab-within';

const getResults = () => ( {
	win: [ _x( 'W', 'win', 'gaffr' ), __( 'Win', 'gaffr' ) ],
	draw: [ _x( 'D', 'draw', 'gaffr' ), __( 'Draw', 'gaffr' ) ],
	loss: [ _x( 'L', 'loss', 'gaffr' ), __( 'Loss', 'gaffr' ) ],
} );

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const { teamName, results, labels } = attributes;
	const defaults = getResults();
	const setLabel = ( key ) => ( value ) =>
		setAttributes( { labels: { ...labels, [ key ]: value } } );

	return (
		<div { ...useBlockProps( { ref: useTabWithin() } ) }>
			<InspectorControls>
				<PanelBody
					title={ __( 'Result labels', 'gaffr' ) }
					initialOpen={ false }
				>
					{ Object.entries( defaults ).map(
						( [ key, [ letter, name ] ] ) => (
							<div key={ key }>
								<TextControl
									__next40pxDefaultSize
									label={ name }
									placeholder={ name }
									value={ labels[ key + 'Name' ] ?? '' }
									onChange={ setLabel( key + 'Name' ) }
								/>
								<TextControl
									__next40pxDefaultSize
									label={ __( 'Letter', 'gaffr' ) }
									placeholder={ letter }
									maxLength={ 3 }
									value={ labels[ key ] ?? '' }
									onChange={ setLabel( key ) }
								/>
							</div>
						)
					) }
				</PanelBody>
			</InspectorControls>
			{ ( isSelected || teamName ) && (
				<Text
					className="gaffr-form-guide__team"
					label={ __( 'Team', 'gaffr' ) }
					value={ teamName }
					onChange={ ( value ) =>
						setAttributes( { teamName: value } )
					}
				/>
			) }
			{ ! isSelected && ! results.length && (
				<p className="gaffr-ui">
					{ __(
						'Select this block to add results, oldest first.',
						'gaffr'
					) }
				</p>
			) }
			<Rows
				as="ol"
				className={
					'gaffr-form-guide__results' +
					( isSelected ? ' is-editing' : '' )
				}
				rows={ results }
				onChange={ ( value ) => setAttributes( { results: value } ) }
				newRow={ { result: 'win', opponent: '', score: '' } }
				addLabel={ __( 'Add Result', 'gaffr' ) }
				isActive={ isSelected }
				itemProps={ () => ( {
					className: 'gaffr-form-guide__result',
				} ) }
			>
				{ ( row, update ) => (
					<>
						<span
							className={
								'gaffr-form-guide__chip gaffr-form-guide__chip--' +
								row.result
							}
						>
							{ labels[ row.result ] ||
								defaults[ row.result ]?.[ 0 ] }
						</span>
						{ isSelected && (
							<>
								<RowSelect
									label={ __( 'Result', 'gaffr' ) }
									value={ row.result }
									options={ Object.entries( defaults ).map(
										( [ key, [ , name ] ] ) => [
											key,
											labels[ key + 'Name' ] || name,
										]
									) }
									onChange={ ( result ) =>
										update( { result } )
									}
								/>
								<Text
									label={ __( 'Opponent', 'gaffr' ) }
									value={ row.opponent }
									onChange={ ( opponent ) =>
										update( { opponent } )
									}
								/>
								<Text
									label={ __( 'Score', 'gaffr' ) }
									value={ row.score }
									onChange={ ( score ) =>
										update( { score } )
									}
								/>
							</>
						) }
					</>
				) }
			</Rows>
		</div>
	);
}
