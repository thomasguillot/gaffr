import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	Button,
	CheckboxControl,
	PanelBody,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useRef } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';

import { sortRows } from './sort';
import { ImageField, Rows, RowSelect, Text } from '../shared/fields';
import useTabWithin from '../shared/use-tab-within';

// Mirrors gaffr_get_standings_columns() in includes/blocks/standings.php.
const getColumns = () => [
	[ 'played', _x( 'P', 'played', 'gaffr' ), __( 'Played', 'gaffr' ) ],
	[ 'won', _x( 'W', 'won', 'gaffr' ), __( 'Won', 'gaffr' ) ],
	[ 'drawn', _x( 'D', 'drawn', 'gaffr' ), __( 'Drawn', 'gaffr' ) ],
	[ 'lost', _x( 'L', 'lost', 'gaffr' ), __( 'Lost', 'gaffr' ) ],
	[
		'goals',
		_x( 'G', 'goals', 'gaffr' ),
		__( 'Goals for and against', 'gaffr' ),
	],
	[
		'difference',
		_x( 'GD', 'goal difference', 'gaffr' ),
		__( 'Goal difference', 'gaffr' ),
	],
	[ 'points', _x( 'Pts', 'points', 'gaffr' ), __( 'Points', 'gaffr' ) ],
];

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const { caption, rows, labels, hiddenColumns, zones } = attributes;
	const addRef = useRef();
	const allColumns = getColumns();
	const columns = allColumns.filter(
		( [ key ] ) => ! hiddenColumns.includes( key )
	);
	const setLabel = ( key ) => ( value ) =>
		setAttributes( { labels: { ...labels, [ key ]: value } } );
	const zoneNumber = ( slug ) =>
		zones.findIndex( ( zone ) => zone.slug === slug && zone.label ) + 1;

	return (
		<div { ...useBlockProps( { ref: useTabWithin() } ) }>
			<InspectorControls>
				<PanelBody title={ __( 'Zones', 'gaffr' ) }>
					<p>
						{ __(
							'Name the parts of the table to mark, such as Promotion or Relegation. Then pick a zone in each team’s row.',
							'gaffr'
						) }
					</p>
					{ zones.map( ( zone, index ) => (
						<TextControl
							__next40pxDefaultSize
							key={ zone.slug }
							label={ sprintf(
								/* translators: %d: zone number. */
								__( 'Zone %d', 'gaffr' ),
								index + 1
							) }
							value={ zone.label }
							onChange={ ( label ) =>
								setAttributes( {
									zones: zones.map( ( item ) =>
										item === zone
											? { ...item, label }
											: item
									),
								} )
							}
						/>
					) ) }
				</PanelBody>
				<PanelBody
					title={ __( 'Columns', 'gaffr' ) }
					initialOpen={ false }
				>
					{ allColumns.map( ( [ key, short, full ] ) => (
						<div key={ key }>
							<ToggleControl
								label={ labels[ key + 'Name' ] || full }
								checked={ ! hiddenColumns.includes( key ) }
								onChange={ ( isShown ) =>
									setAttributes( {
										hiddenColumns: isShown
											? hiddenColumns.filter(
													( item ) => item !== key
												)
											: [ ...hiddenColumns, key ],
									} )
								}
							/>
							{ ! hiddenColumns.includes( key ) && (
								<>
									<TextControl
										__next40pxDefaultSize
										label={ __( 'Heading', 'gaffr' ) }
										placeholder={ short }
										value={ labels[ key ] ?? '' }
										onChange={ setLabel( key ) }
									/>
									<TextControl
										__next40pxDefaultSize
										label={ __(
											'Full name, for screen readers',
											'gaffr'
										) }
										placeholder={ full }
										value={ labels[ key + 'Name' ] ?? '' }
										onChange={ setLabel( key + 'Name' ) }
									/>
								</>
							) }
						</div>
					) ) }
				</PanelBody>
			</InspectorControls>

			<div className="gaffr-standings__scroll">
				<div className="gaffr-standings__caption">
					<Text
						label={ __( 'Table title', 'gaffr' ) }
						placeholder={ __( 'Standings', 'gaffr' ) }
						value={ caption }
						onChange={ ( value ) =>
							setAttributes( { caption: value } )
						}
					/>
				</div>
				<table className="gaffr-standings__table">
					<thead>
						<tr>
							<th className="gaffr-standings__position">
								<span className="gaffr-visually-hidden">
									{ __( 'Position', 'gaffr' ) }
								</span>
							</th>
							<th className="gaffr-standings__team">
								<Text
									label={ __( 'Heading for teams', 'gaffr' ) }
									placeholder={ __( 'Team', 'gaffr' ) }
									value={ labels.team ?? '' }
									onChange={ setLabel( 'team' ) }
								/>
							</th>
							{ columns.map( ( [ key, short ] ) => (
								<th
									key={ key }
									className={ 'gaffr-standings__' + key }
								>
									{ labels[ key ] || short }
								</th>
							) ) }
							{ isSelected && (
								<th>
									<span className="gaffr-visually-hidden">
										{ __( 'Actions', 'gaffr' ) }
									</span>
								</th>
							) }
						</tr>
					</thead>
					<Rows
						as="tbody"
						itemAs="tr"
						actionsAs="td"
						hasAddButton={ false }
						fallbackRef={ addRef }
						rows={ rows }
						onChange={ ( value ) =>
							setAttributes( { rows: value } )
						}
						isActive={ isSelected }
						itemProps={ ( row ) => ( {
							className: [
								'gaffr-standings__row',
								zoneNumber( row.zone ) &&
									'gaffr-standings__row--zone-' +
										zoneNumber( row.zone ),
								row.highlight && 'is-highlighted',
							]
								.filter( Boolean )
								.join( ' ' ),
						} ) }
					>
						{ ( row, update, index ) => (
							<TeamCells
								row={ row }
								update={ update }
								index={ index }
								columns={ columns }
								zones={ zones }
								isSelected={ isSelected }
							/>
						) }
					</Rows>
				</table>
			</div>
			{ isSelected && (
				<div className="gaffr-standings__tools">
					<Button
						ref={ addRef }
						size="compact"
						variant="secondary"
						onClick={ ( event ) => {
							const wrapper = event.currentTarget.closest(
								'.wp-block-gaffr-standings'
							);
							setAttributes( {
								rows: [ ...rows, { team: '' } ],
							} );
							setTimeout( () =>
								wrapper
									.querySelector(
										'tbody tr:last-child [contenteditable]'
									)
									?.focus()
							);
						} }
					>
						{ __( 'Add Team', 'gaffr' ) }
					</Button>
					<Button
						size="compact"
						variant="secondary"
						disabled={ rows.length < 2 }
						accessibleWhenDisabled
						onClick={ () =>
							setAttributes( { rows: sortRows( rows ) } )
						}
					>
						{ __( 'Sort by Points', 'gaffr' ) }
					</Button>
				</div>
			) }
			{ zones.some( ( zone ) => zone.label ) && (
				<ul className="gaffr-standings__legend">
					{ zones.map(
						( zone, index ) =>
							zone.label && (
								<li
									key={ zone.slug }
									className={
										'gaffr-standings__zone gaffr-standings__zone--' +
										( index + 1 )
									}
								>
									{ zone.label }
								</li>
							)
					) }
				</ul>
			) }
		</div>
	);
}

function TeamCells( { row, update, index, columns, zones, isSelected } ) {
	return (
		<>
			<td className="gaffr-standings__position">{ index + 1 }</td>
			<th scope="row" className="gaffr-standings__team">
				<span className="gaffr-standings__team-inner">
					<ImageField
						className="gaffr-standings__crest"
						label={ __( 'Crest', 'gaffr' ) }
						value={ row.crest }
						onChange={ ( crest ) => update( { crest } ) }
						isActive={ isSelected }
					/>
					<Text
						label={ __( 'Team', 'gaffr' ) }
						value={ row.team }
						onChange={ ( team ) => update( { team } ) }
					/>
				</span>
				{ isSelected && (
					<span className="gaffr-ui gaffr-standings__row-tools">
						<RowSelect
							label={ __( 'Zone', 'gaffr' ) }
							value={ row.zone ?? '' }
							options={ [
								[ '', __( 'No zone', 'gaffr' ) ],
								...zones
									.filter( ( zone ) => zone.label )
									.map( ( zone ) => [
										zone.slug,
										zone.label,
									] ),
							] }
							onChange={ ( zone ) => update( { zone } ) }
						/>
						<CheckboxControl
							label={ __( 'Highlight', 'gaffr' ) }
							checked={ !! row.highlight }
							onChange={ ( highlight ) =>
								update( { highlight } )
							}
						/>
					</span>
				) }
			</th>
			{ columns.map( ( [ key, , full ] ) => (
				<td key={ key } className={ 'gaffr-standings__' + key }>
					<Text
						label={ full }
						placeholder="–"
						value={ row[ key ] ?? '' }
						onChange={ ( value ) => update( { [ key ]: value } ) }
					/>
				</td>
			) ) }
		</>
	);
}
