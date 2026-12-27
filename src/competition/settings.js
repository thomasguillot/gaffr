import { InspectorControls } from '@wordpress/block-editor';
import {
	PanelBody,
	RadioControl,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import { CommittedText } from './match';
import { getRules } from '../shared/competitions';

const readPlaces = ( text ) => {
	const [ , from, to ] =
		text.match( /^\s*(\d+)\s*(?:[-–−]\s*(\d+))?\s*$/ ) ?? [];
	return from
		? {
				from: Number( from ),
				to: Math.max( Number( from ), Number( to ?? from ) ),
			}
		: null;
};

const writePlaces = ( { from, to } ) => {
	if ( ! from ) {
		return '';
	}
	return from === to ? String( from ) : from + '-' + to;
};

function Zone( { number, zone, onChange } ) {
	const [ typed, setTyped ] = useState( null );
	return (
		<div className="gaffr-zone-setting">
			<TextControl
				__next40pxDefaultSize
				label={ sprintf(
					/* translators: %d: number of the zone. */
					__( 'Zone %d', 'gaffr' ),
					number
				) }
				maxLength={ 60 }
				value={ zone.label ?? '' }
				onChange={ ( label ) => onChange( { ...zone, label } ) }
			/>
			<TextControl
				__next40pxDefaultSize
				label={ sprintf(
					/* translators: %d: number of the zone. */
					__( 'Places of zone %d', 'gaffr' ),
					number
				) }
				placeholder="1-4"
				value={ typed ?? writePlaces( zone ) }
				onChange={ ( text ) => {
					setTyped( text );
					const places = readPlaces( text );
					if ( places || ! text ) {
						const { from, to, ...rest } = zone;
						onChange( { ...rest, ...places } );
					}
				} }
				onBlur={ () => setTyped( null ) }
			/>
		</div>
	);
}

/**
 * Name of the round, and the rules of the competition.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Changes them.
 * @param {?Object}  props.data          See useCompetition().
 * @param {Function} props.onRename      Gets the new name of the round.
 */
export default function Settings( {
	attributes,
	setAttributes,
	data,
	onRename,
} ) {
	const { sport, rules: given, options, ties, zones } = attributes;
	const rules = getRules( sport );
	const sports = Object.keys( window.gaffrEditor?.rules ?? {} );
	const results = {
		win: __( 'Win', 'gaffr' ),
		draw: __( 'Draw', 'gaffr' ),
		loss: __( 'Loss', 'gaffr' ),
	};
	return (
		<InspectorControls>
			{ data?.number > 0 && (
				<PanelBody title={ __( 'Round', 'gaffr' ) }>
					<CommittedText
						label={ __( 'Name', 'gaffr' ) }
						help={ __(
							'Published at once. The next round starts by itself, when a live blog or a match has a later date.',
							'gaffr'
						) }
						maxLength={ 60 }
						value={ data.round }
						onChange={ onRename }
					/>
				</PanelBody>
			) }
			{ rules && (
				<PanelBody title={ __( 'Points', 'gaffr' ) }>
					<div className="gaffr-points-setting">
						{ Object.entries( results ).map( ( [ key, label ] ) => (
							<TextControl
								key={ key }
								__next40pxDefaultSize
								label={ label }
								inputMode="numeric"
								placeholder={ String( rules[ key ] ) }
								value={ String( given[ key ] ?? rules[ key ] ) }
								onFocus={ ( event ) => event.target.select() }
								onChange={ ( text ) =>
									setAttributes( {
										rules: {
											...given,
											[ key ]: Math.min(
												99,
												Number(
													text.replace( /\D/g, '' )
												)
											),
										},
									} )
								}
							/>
						) ) }
					</div>
					{ Object.entries( rules.options ).map(
						( [ key, label ] ) => (
							<ToggleControl
								key={ key }
								label={ label }
								checked={ options[ key ] ?? true }
								onChange={ ( isOn ) =>
									setAttributes( {
										options: { ...options, [ key ]: isOn },
									} )
								}
							/>
						)
					) }
					<p className="gaffr-hint">
						{ __(
							'For matches that are counted here. The starting table stays as it is.',
							'gaffr'
						) }
					</p>
				</PanelBody>
			) }
			{ rules && (
				<PanelBody title={ __( 'Teams Level on Points', 'gaffr' ) }>
					<RadioControl
						label={ __( 'Order', 'gaffr' ) }
						hideLabelFromVision
						selected={ ties }
						options={ [
							{ value: 'difference', label: rules.words.order },
							{
								value: 'hand',
								label: __(
									'By hand, for leagues that use head-to-head',
									'gaffr'
								),
							},
						] }
						onChange={ ( value ) =>
							setAttributes( { ties: value } )
						}
					/>
				</PanelBody>
			) }
			<PanelBody title={ __( 'Zones', 'gaffr' ) } initialOpen={ false }>
				{ [ 0, 1, 2, 3 ].map( ( index ) => (
					<Zone
						key={ index }
						number={ index + 1 }
						zone={ zones[ index ] ?? {} }
						onChange={ ( zone ) =>
							setAttributes( {
								zones: [ 0, 1, 2, 3 ].map( ( place ) =>
									place === index
										? zone
										: ( zones[ place ] ?? {} )
								),
							} )
						}
					/>
				) ) }
			</PanelBody>
			{ sports.length > 1 && (
				<PanelBody
					title={ __( 'Sport', 'gaffr' ) }
					initialOpen={ false }
				>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Sport', 'gaffr' ) }
						hideLabelFromVision
						help={ __(
							'It decides the columns and how points are counted.',
							'gaffr'
						) }
						value={ sport }
						options={ sports.map( ( slug ) => ( {
							value: slug,
							label:
								slug === 'soccer'
									? __( 'Soccer', 'gaffr' )
									: window.gaffrEditor.rules[ slug ].words
											.name || slug,
						} ) ) }
						onChange={ ( value ) =>
							setAttributes( {
								sport: value,
								rules: {},
								options: {},
							} )
						}
					/>
				</PanelBody>
			) }
		</InspectorControls>
	);
}
