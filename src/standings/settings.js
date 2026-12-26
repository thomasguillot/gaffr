import { TextControl, ToggleControl } from '@wordpress/components';
import { __, sprintf } from '@wordpress/i18n';

import { getColumns } from './columns';
import { getFormColumn } from './form';
import { getDefaultZones } from './zones';
import { LabelSettings } from '../shared/label-settings';
import { SettingsItem, SettingsPanel } from '../shared/settings-panel';

const setZoneLabel = ( zones, slug, label ) =>
	zones.map( ( zone ) => ( zone.slug === slug ? { ...zone, label } : zone ) );

export default function Settings( { attributes, setAttributes, setLabel } ) {
	const { labels, hiddenColumns, showForm, showMovement, zones } = attributes;
	const [ , , formName ] = getFormColumn();
	const columns = getColumns( attributes.sport );
	const defaultLabels = Object.fromEntries(
		getDefaultZones().map( ( { slug, label } ) => [ slug, label ] )
	);
	return (
		<>
			<SettingsPanel
				label={ __( 'Columns', 'gaffr' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
			>
				<SettingsItem
					attribute="showMovement"
					label={ __( 'Movement', 'gaffr' ) }
				>
					<ToggleControl
						label={ __( 'Movement', 'gaffr' ) }
						help={ __(
							'Up, down or unchanged since the last round.',
							'gaffr'
						) }
						checked={ showMovement }
						onChange={ ( isShown ) =>
							setAttributes( { showMovement: isShown } )
						}
					/>
				</SettingsItem>
				{ columns.map( ( [ key, , full ] ) => (
					<SettingsItem
						key={ key }
						label={ full }
						hasValue={ ( current ) =>
							current.hiddenColumns.includes( key )
						}
						reset={ ( current ) => ( {
							hiddenColumns: current.hiddenColumns.filter(
								( item ) => item !== key
							),
						} ) }
					>
						<ToggleControl
							label={ full }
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
					</SettingsItem>
				) ) }
				<SettingsItem attribute="showForm" label={ formName }>
					<ToggleControl
						label={ formName }
						help={ __( 'The last five results.', 'gaffr' ) }
						checked={ showForm }
						onChange={ ( isShown ) =>
							setAttributes( { showForm: isShown } )
						}
					/>
				</SettingsItem>
			</SettingsPanel>
			<SettingsPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			>
				<SettingsItem
					attribute="showUpdated"
					label={ __( 'Last updated', 'gaffr' ) }
				>
					<ToggleControl
						label={ __( 'Last updated', 'gaffr' ) }
						help={ __(
							'When a team or a number in the table last changed.',
							'gaffr'
						) }
						checked={ attributes.showUpdated }
						onChange={ ( showUpdated ) =>
							setAttributes( { showUpdated } )
						}
					/>
				</SettingsItem>
			</SettingsPanel>
			<SettingsPanel
				label={ __( 'Zones', 'gaffr' ) }
				attributes={ attributes }
				setAttributes={ setAttributes }
			>
				{ zones.map( ( { slug, label }, index ) => {
					const name = sprintf(
						/* translators: %d: zone number. */
						__( 'Zone %d', 'gaffr' ),
						index + 1
					);
					return (
						<SettingsItem
							key={ slug }
							label={ name }
							hasValue={ ( current ) =>
								( current.zones.find(
									( zone ) => zone.slug === slug
								)?.label ?? '' ) !== defaultLabels[ slug ]
							}
							reset={ ( current ) => ( {
								zones: setZoneLabel(
									current.zones,
									slug,
									defaultLabels[ slug ] ?? ''
								),
							} ) }
						>
							<TextControl
								__next40pxDefaultSize
								label={ name }
								value={ label }
								onChange={ ( value ) =>
									setAttributes( {
										zones: setZoneLabel(
											zones,
											slug,
											value
										),
									} )
								}
							/>
						</SettingsItem>
					);
				} ) }
			</SettingsPanel>
			<LabelSettings
				title={ __( 'Column names for screen readers', 'gaffr' ) }
				fields={ columns.map( ( [ key, , full ] ) => ( {
					key,
					label: full,
					placeholder: full,
					value: labels[ key + 'Name' ] ?? '',
					onChange: setLabel( key + 'Name' ),
				} ) ) }
			/>
		</>
	);
}
