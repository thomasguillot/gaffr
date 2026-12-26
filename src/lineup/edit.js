import {
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- the layout picker of core blocks has no other name.
	__experimentalBlockVariationPicker as BlockVariationPicker,
	store as blockEditorStore,
	useBlockEditingMode,
	useBlockProps,
} from '@wordpress/block-editor';
import { useEvent, useMergeRefs, useRefEffect } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';

import { DEFAULT_FORMATION, getLines, getPlaces } from './formation';
import {
	fitBench,
	fitPlayers,
	getCaptain,
	insertSubstitute,
	isEmptyPlayer,
	swapPlayers,
	toggleCaptain,
} from './players';
import Settings from './settings';
import { FormationMenu, PlayerMenu } from './toolbar';
import variations from './variations';
import { lineupIcon } from '../shared/icons';
import { Text } from '../shared/text';
import useActiveCell from '../shared/use-active-cell';
import useFocusAfterRender from '../shared/use-focus-after-render';
import useTabWithin from '../shared/use-tab-within';

// Mirrors gaffr_minute() in includes/helpers.php.
const withPrime = ( note ) => note.replace( /(\d)['’](?!\p{L})/gu, '$1′' );

function PlayerFields( {
	player,
	place,
	isCaptain,
	labels,
	placeholder,
	update,
	onRemove,
} ) {
	const getProps = ( key ) => ( {
		identifier: `player.${ place }.${ key }`,
		'data-gaffr-player': place,
		'data-gaffr-field': key,
		label: labels[ key ],
		value: player[ key ],
		onChange: ( value ) => update( { [ key ]: value } ),
		onRemove,
	} );
	return (
		<>
			<Text
				{ ...getProps( 'number' ) }
				className="gaffr-lineup__number"
				placeholder={ placeholder }
			/>
			<span className="gaffr-lineup__name">
				<Text
					{ ...getProps( 'name' ) }
					className={
						isCaptain ? 'gaffr-lineup__captain' : undefined
					}
					placeholder={ __( 'Name', 'gaffr' ) }
				/>
				{ isCaptain && (
					<span className="gaffr-lineup__armband">
						<span aria-hidden="true">
							{ _x(
								'C',
								'captain, one letter in a badge',
								'gaffr'
							) }
						</span>
						<span className="gaffr-visually-hidden">
							{ __( 'Captain', 'gaffr' ) }
						</span>
					</span>
				) }
				{ player.note && (
					<span className="gaffr-lineup__note">
						{ ' ' + withPrime( player.note ) }
					</span>
				) }
			</span>
		</>
	);
}

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const {
		teamName,
		hasKeeper,
		showFormation,
		pitch,
		benchLabel,
		coach,
		coachLabel,
	} = attributes;
	// Previews leave out placeholders, so they show what the page prints.
	const isPreview = useSelect(
		( select ) => select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);
	const showBench =
		attributes.showBench && ( ! isPreview || attributes.bench.length > 0 );
	const showCoach = attributes.showCoach && ( ! isPreview || !! coach );
	const formation = attributes.formation || DEFAULT_FORMATION;
	const canEditBench = useBlockEditingMode() === 'default';
	const { activeCell, setActiveCell, getCellProps } =
		useActiveCell( isSelected );
	const [ anchor, setAnchor ] = useState( null );
	const [ wrapperRef, focusAfterRender ] = useFocusAfterRender();
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	const size = getLines( formation, hasKeeper ).reduce(
		( sum, count ) => sum + count,
		0
	);
	const players = fitPlayers( attributes.players, size );
	const bench = fitBench( attributes.bench );
	const places = getPlaces( formation, hasKeeper, players.length );
	const everyone = [ ...players, ...( showBench ? bench : [] ) ];
	const captain = getCaptain( everyone );
	const swappable = showBench ? [ ...players, ...attributes.bench ] : players;

	const focusPlayer = ( place, field ) =>
		focusAfterRender(
			`[data-gaffr-player="${ place }"][data-gaffr-field="${ field }"]`
		);

	const updatePlayer = ( place, changes ) => {
		const update = ( list, index ) =>
			list.map( ( player, current ) =>
				current === index ? { ...player, ...changes } : player
			);
		setAttributes(
			place < players.length
				? { players: update( players, place ) }
				: { bench: update( bench, place - players.length ) }
		);
	};
	const addSubstitute = ( place ) => {
		setAttributes( {
			bench: insertSubstitute( bench, place - players.length + 1 ),
		} );
		focusPlayer( place + 1, 'number' );
	};
	const removeSubstitute = ( place ) => {
		setAttributes( {
			bench: bench.filter(
				( player, index ) => index !== place - players.length
			),
		} );
		focusPlayer( Math.max( players.length, place - 1 ), 'name' );
	};

	const onBeforeInput = useEvent( ( event ) => {
		const { gaffrPlayer } = event.target.dataset ?? {};
		if ( ! gaffrPlayer || event.inputType !== 'insertParagraph' ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const place = Number( gaffrPlayer );
		if ( place >= players.length && canEditBench ) {
			addSubstitute( place );
		} else if ( place + 1 < everyone.length ) {
			focusPlayer( place + 1, 'number' );
		}
	} );

	const ref = useMergeRefs( [
		wrapperRef,
		useTabWithin(),
		useRefEffect( ( node ) => {
			node.addEventListener( 'beforeinput', onBeforeInput, true );
			return () =>
				node.removeEventListener( 'beforeinput', onBeforeInput, true );
		}, [] ),
	] );
	const isNew = ! attributes.formation && ! attributes.players.length;
	const blockProps = useBlockProps( {
		ref,
		className: 'has-pitch-' + pitch,
	} );

	if ( isNew ) {
		return (
			<div { ...blockProps }>
				<BlockVariationPicker
					icon={ lineupIcon }
					label={ __( 'Lineup', 'gaffr' ) }
					instructions={ __( 'Select a formation:', 'gaffr' ) }
					variations={ variations }
					allowSkip
					onSelect={ ( variation ) => {
						setAttributes(
							variation?.attributes ?? {
								formation: DEFAULT_FORMATION,
							}
						);
						focusAfterRender( '.gaffr-lineup__team' );
					} }
				/>
			</div>
		);
	}

	const activePlayer = everyone[ activeCell ];
	const isSubstitute = activeCell >= players.length;
	const getItemProps = ( place ) => ( {
		...getCellProps( place ),
		ref: place === activeCell ? setAnchor : undefined,
	} );

	return (
		<>
			{ canEditBench && (
				<FormationMenu
					value={ formation }
					onChange={ set( 'formation' ) }
				/>
			) }
			{ activePlayer && canEditBench && (
				<PlayerMenu
					player={ activePlayer }
					isCaptain={ activeCell === captain }
					previous={
						swappable[ activeCell ] && swappable[ activeCell - 1 ]
					}
					next={ swappable[ activeCell + 1 ] }
					onSwap={ ( offset ) => {
						const swapped = swapPlayers(
							players,
							attributes.bench,
							activeCell,
							activeCell + offset
						);
						setAttributes( swapped );
						setActiveCell( activeCell + offset );
					} }
					onCaptain={ () =>
						setAttributes(
							toggleCaptain(
								players,
								isSubstitute ? bench : attributes.bench,
								activeCell
							)
						)
					}
					onNote={ ( note ) => updatePlayer( activeCell, { note } ) }
					onAdd={
						isSubstitute ? () => addSubstitute( activeCell ) : null
					}
					onRemove={
						isSubstitute && attributes.bench.length
							? () => removeSubstitute( activeCell )
							: null
					}
					anchor={ anchor }
				/>
			) }
			<Settings
				attributes={ attributes }
				setAttributes={ setAttributes }
			/>
			<div { ...blockProps }>
				<div
					className="gaffr-lineup__header"
					{ ...getCellProps( 'header' ) }
				>
					<Text
						identifier="teamName"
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
						{ players.map( ( player, index ) => (
							<li
								key={ index }
								className="gaffr-lineup__player"
								style={ {
									'--gaffr-x': places[ index ].x + '%',
									'--gaffr-y': places[ index ].y + '%',
								} }
								{ ...getItemProps( index ) }
							>
								<PlayerFields
									player={ player }
									place={ index }
									isCaptain={ index === captain }
									labels={ {
										number: sprintf(
											/* translators: %d: place in the lineup. */
											__( 'Player %d: number', 'gaffr' ),
											index + 1
										),
										name: sprintf(
											/* translators: %d: place in the lineup. */
											__( 'Player %d: name', 'gaffr' ),
											index + 1
										),
									} }
									placeholder={ String( index + 1 ) }
									update={ ( changes ) =>
										updatePlayer( index, changes )
									}
								/>
							</li>
						) ) }
					</ol>
				</div>
				{ showBench && (
					<div className="gaffr-lineup__bench">
						<div { ...getCellProps( 'bench' ) }>
							<Text
								identifier="benchLabel"
								tagName="p"
								className="gaffr-lineup__bench-title"
								label={ __(
									'Heading for substitutes',
									'gaffr'
								) }
								placeholder={ __( 'Bench', 'gaffr' ) }
								value={
									benchLabel ||
									( isPreview ? __( 'Bench', 'gaffr' ) : '' )
								}
								onChange={ set( 'benchLabel' ) }
							/>
						</div>
						<ul className="gaffr-lineup__substitutes">
							{ bench.map( ( player, index ) => {
								const place = players.length + index;
								return (
									<li
										key={ index }
										className="gaffr-lineup__substitute"
										{ ...getItemProps( place ) }
									>
										<PlayerFields
											player={ player }
											place={ place }
											isCaptain={ place === captain }
											labels={ {
												number: sprintf(
													/* translators: %d: place on the bench. */
													__(
														'Substitute %d: number',
														'gaffr'
													),
													index + 1
												),
												name: sprintf(
													/* translators: %d: place on the bench. */
													__(
														'Substitute %d: name',
														'gaffr'
													),
													index + 1
												),
											} }
											placeholder={ String( place + 1 ) }
											update={ ( changes ) =>
												updatePlayer( place, changes )
											}
											onRemove={
												canEditBench &&
												bench.length > 1 &&
												isEmptyPlayer( player )
													? () =>
															removeSubstitute(
																place
															)
													: undefined
											}
										/>
									</li>
								);
							} ) }
						</ul>
					</div>
				) }
				{ showCoach && (
					<p
						className="gaffr-lineup__coach"
						{ ...getCellProps( 'coach' ) }
					>
						<Text
							identifier="coachLabel"
							className="gaffr-lineup__coach-label"
							label={ __( 'Label for the coach', 'gaffr' ) }
							placeholder={ __( 'Coach', 'gaffr' ) }
							value={
								coachLabel ||
								( isPreview ? __( 'Coach', 'gaffr' ) : '' )
							}
							onChange={ set( 'coachLabel' ) }
						/>{ ' ' }
						<Text
							identifier="coach"
							label={ __( 'Coach’s name', 'gaffr' ) }
							placeholder={ __( 'Name', 'gaffr' ) }
							value={ coach }
							onChange={ set( 'coach' ) }
						/>
					</p>
				) }
			</div>
		</>
	);
}
