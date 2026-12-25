import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import {
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';

import { FORMATIONS, getLines, getPlaces } from './formation';
import { Rows, Text } from '../shared/fields';
import useTabWithin from '../shared/use-tab-within';

const EMPTY = { number: '', name: '', note: '' };

function PlayerFields( { player, update } ) {
	return (
		<>
			<Text
				className="gaffr-lineup__number"
				label={ __( 'Number', 'gaffr' ) }
				placeholder="0"
				value={ player.number }
				onChange={ ( number ) => update( { number } ) }
			/>
			<span className="gaffr-lineup__name">
				<Text
					label={ __( 'Name', 'gaffr' ) }
					value={ player.name }
					onChange={ ( name ) => update( { name } ) }
				/>
				{ player.note && (
					<span className="gaffr-lineup__note">
						{ ' ' + player.note }
					</span>
				) }
			</span>
		</>
	);
}

function Notes( { rows, onChange } ) {
	return rows.map(
		( player, index ) =>
			player.name && (
				<TextControl
					__next40pxDefaultSize
					key={ index }
					label={ decodeEntities( player.name ) }
					placeholder={ __( 'C, 65’', 'gaffr' ) }
					value={ player.note ?? '' }
					onChange={ ( note ) =>
						onChange(
							rows.map( ( row, current ) =>
								current === index ? { ...row, note } : row
							)
						)
					}
				/>
			)
	);
}

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const {
		teamName,
		formation,
		hasKeeper,
		showFormation,
		pitch,
		players,
		bench,
		benchLabel,
		coach,
		coachLabel,
	} = attributes;
	const [ isCustom, setIsCustom ] = useState(
		! FORMATIONS.includes( formation )
	);
	const [ custom, setCustom ] = useState( formation );
	useEffect( () => setCustom( formation ), [ formation ] );
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	const size = getLines( formation, hasKeeper ).reduce(
		( sum, count ) => sum + count,
		0
	);
	const shown = [ ...players ];
	while ( shown.length < Math.min( size, 30 ) ) {
		shown.push( EMPTY );
	}
	const places = getPlaces( formation, hasKeeper, shown.length );

	const setPlayer = ( index, changes ) =>
		setAttributes( {
			players: shown.map( ( player, current ) =>
				current === index ? { ...player, ...changes } : player
			),
		} );

	return (
		<div
			{ ...useBlockProps( {
				ref: useTabWithin(),
				className: 'has-pitch-' + pitch,
			} ) }
		>
			<InspectorControls>
				<PanelBody title={ __( 'Formation', 'gaffr' ) }>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Formation', 'gaffr' ) }
						value={ isCustom ? 'custom' : formation }
						options={ [
							...FORMATIONS.map( ( value ) => ( {
								value,
								label: value,
							} ) ),
							{
								value: 'custom',
								label: __( 'Custom', 'gaffr' ),
							},
						] }
						onChange={ ( value ) => {
							setIsCustom( value === 'custom' );
							if ( value !== 'custom' ) {
								setAttributes( { formation: value } );
							}
						} }
					/>
					{ isCustom && (
						<TextControl
							__next40pxDefaultSize
							label={ __( 'Players per line', 'gaffr' ) }
							help={ sprintf(
								/* translators: %s: example formation. */
								__(
									'From the back to the front, separated by hyphens: %s.',
									'gaffr'
								),
								'2-1-2'
							) }
							value={ custom }
							onChange={ ( value ) => {
								setCustom( value );
								if (
									/^\d{1,2}(-\d{1,2}){0,6}$/.test( value )
								) {
									setAttributes( { formation: value } );
								}
							} }
						/>
					) }
					<ToggleControl
						label={ __( 'First player stands alone', 'gaffr' ) }
						help={ __(
							'For a goalkeeper, who is not part of the formation numbers.',
							'gaffr'
						) }
						checked={ hasKeeper }
						onChange={ set( 'hasKeeper' ) }
					/>
					<ToggleControl
						label={ __( 'Show the formation', 'gaffr' ) }
						checked={ showFormation }
						onChange={ set( 'showFormation' ) }
					/>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Pitch', 'gaffr' ) }
						help={ __(
							'On small screens the players are always a list.',
							'gaffr'
						) }
						value={ pitch }
						options={ [
							{
								value: 'soccer',
								label: __( 'Soccer markings', 'gaffr' ),
							},
							{
								value: 'plain',
								label: __( 'No markings', 'gaffr' ),
							},
							{
								value: 'none',
								label: __( 'Plain list', 'gaffr' ),
							},
						] }
						onChange={ set( 'pitch' ) }
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'Player notes', 'gaffr' ) }
					initialOpen={ false }
				>
					<p>
						{ __(
							'A short note after the name, such as C for the captain or the minute of a substitution.',
							'gaffr'
						) }
					</p>
					<Notes rows={ players } onChange={ set( 'players' ) } />
					<Notes rows={ bench } onChange={ set( 'bench' ) } />
				</PanelBody>
			</InspectorControls>

			<div className="gaffr-lineup__header">
				<Text
					tagName="p"
					className="gaffr-lineup__team"
					label={ __( 'Team', 'gaffr' ) }
					value={ teamName }
					onChange={ set( 'teamName' ) }
				/>
				{ showFormation && (
					<p className="gaffr-lineup__formation">{ formation }</p>
				) }
			</div>
			<div className="gaffr-lineup__pitch">
				{ pitch === 'soccer' && (
					<svg
						className="gaffr-lineup__markings"
						viewBox="0 0 300 380"
						preserveAspectRatio="none"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.5"
						aria-hidden="true"
						focusable="false"
					>
						<path d="M0 190h300M75 380v-55h150v55M75 0v55h150V0M115 380v-20h70v20M115 0v20h70V0" />
						<circle cx="150" cy="190" r="38" />
					</svg>
				) }
				<ol
					className="gaffr-lineup__players"
					aria-label={ __( 'Starting lineup', 'gaffr' ) }
				>
					{ shown.map( ( player, index ) => (
						<li
							key={ index }
							className="gaffr-lineup__player"
							style={ {
								'--gaffr-x': places[ index ].x + '%',
								'--gaffr-y': places[ index ].y + '%',
							} }
						>
							<PlayerFields
								player={ player }
								update={ ( changes ) =>
									setPlayer( index, changes )
								}
							/>
						</li>
					) ) }
				</ol>
			</div>
			{ ( isSelected || bench.length > 0 ) && (
				<div className="gaffr-lineup__bench">
					<Text
						tagName="p"
						className="gaffr-lineup__bench-title"
						label={ __( 'Bench', 'gaffr' ) }
						value={ benchLabel }
						onChange={ set( 'benchLabel' ) }
					/>
					<Rows
						className="gaffr-lineup__substitutes"
						rows={ bench }
						onChange={ set( 'bench' ) }
						newRow={ EMPTY }
						addLabel={ __( 'Add Substitute', 'gaffr' ) }
						isActive={ isSelected }
						itemProps={ () => ( {
							className: 'gaffr-lineup__substitute',
						} ) }
					>
						{ ( player, update ) => (
							<PlayerFields player={ player } update={ update } />
						) }
					</Rows>
				</div>
			) }
			{ ( isSelected || coach ) && (
				<p className="gaffr-lineup__coach">
					<Text
						className="gaffr-lineup__coach-label"
						label={ __( 'Label for the coach', 'gaffr' ) }
						placeholder={ __( 'Coach', 'gaffr' ) }
						value={ coachLabel }
						onChange={ set( 'coachLabel' ) }
					/>{ ' ' }
					<Text
						label={ __( 'Coach’s name', 'gaffr' ) }
						value={ coach }
						onChange={ set( 'coach' ) }
					/>
				</p>
			) }
		</div>
	);
}
