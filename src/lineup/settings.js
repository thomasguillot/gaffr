import { SelectControl, ToggleControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { SettingsItem, SettingsPanel } from '../shared/settings-panel';
import { getSport, SOCCER } from '../shared/sports';

export default function Settings( { attributes, setAttributes } ) {
	const isSoccer = attributes.sport === SOCCER;
	const fieldLabel = getSport( attributes.sport )?.field.label;
	const toggles = [
		isSoccer && [
			'hasKeeper',
			__( 'Goalkeeper', 'gaffr' ),
			__( 'Count the goalkeeper separately', 'gaffr' ),
			__(
				'The first player is not part of the formation numbers.',
				'gaffr'
			),
		],
		[
			'showFormation',
			__( 'Formation', 'gaffr' ),
			__( 'Show formation', 'gaffr' ),
		],
		[
			'showBench',
			__( 'Substitutes', 'gaffr' ),
			__( 'Show substitutes', 'gaffr' ),
		],
		[ 'showCoach', __( 'Coach', 'gaffr' ), __( 'Show coach', 'gaffr' ) ],
	].filter( Boolean );
	return (
		<SettingsPanel
			attributes={ attributes }
			setAttributes={ setAttributes }
		>
			{ toggles.map( ( [ attribute, name, label, help ] ) => (
				<SettingsItem
					key={ attribute }
					attribute={ attribute }
					label={ name }
				>
					<ToggleControl
						label={ label }
						help={ help }
						checked={ attributes[ attribute ] }
						onChange={ ( value ) =>
							setAttributes( { [ attribute ]: value } )
						}
					/>
				</SettingsItem>
			) ) }
			<SettingsItem attribute="pitch" label={ __( 'Pitch', 'gaffr' ) }>
				<SelectControl
					__next40pxDefaultSize
					label={ __( 'Pitch', 'gaffr' ) }
					help={ __(
						'On small screens the players are always a list.',
						'gaffr'
					) }
					value={ attributes.pitch }
					options={ [
						{
							value: 'field',
							label: isSoccer
								? __( 'Soccer markings', 'gaffr' )
								: fieldLabel || __( 'Markings', 'gaffr' ),
						},
						{ value: 'plain', label: __( 'No markings', 'gaffr' ) },
						{ value: 'none', label: __( 'Plain list', 'gaffr' ) },
					] }
					onChange={ ( pitch ) => setAttributes( { pitch } ) }
				/>
			</SettingsItem>
		</SettingsPanel>
	);
}
