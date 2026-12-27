import { speak } from '@wordpress/a11y';
import {
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis -- the layout picker of core blocks has no other name.
	__experimentalBlockVariationPicker as BlockVariationPicker,
	store as blockEditorStore,
	useBlockEditingMode,
	useBlockProps,
} from '@wordpress/block-editor';
import { useEvent, useMergeRefs, useRefEffect } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { useMemo, useRef, useState } from '@wordpress/element';
import { __, _n, _x, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';

import { DEFAULT_FORMATION, getLines, getPlaces } from './formation';
import { readTypedMarks, setMarks, typeMarks } from './marks';
import PlayerMarks from './player-marks';
import {
	findSaved,
	fitBench,
	fitPlayers,
	getCaptain,
	insertSubstitute,
	isEmptyPlayer,
	swapPlayers,
	toggleCaptain,
} from './players';
import Settings from './settings';
import { fillLineup, readTeamSheet } from './team-sheet';
import { FormationMenu, PlayerMenu, SideMenu } from './toolbar';
import variations from './variations';
import {
	getLineupFollowedId,
	useKeepWhenRemoved,
	useLineups,
	useTeams,
} from '../shared/follow';
import { lineupIcon } from '../shared/icons';
import {
	countMarks,
	getPlayers,
	getTypedMarks,
	toText,
} from '../shared/lineups';
import SourceMenu, { useLiveblogIds } from '../shared/source-menu';
import { getSport, SOCCER } from '../shared/sports';
import { Text } from '../shared/text';
import useActiveCell from '../shared/use-active-cell';
import useFocusAfterRender from '../shared/use-focus-after-render';
import useLiveblogData from '../shared/use-liveblog-data';
import useTabWithin from '../shared/use-tab-within';

const NO_MARKS = getTypedMarks();

/**
 * Get the goals and cards of a lineup, entered by hand or from the live blog.
 *
 * @param {Object}   props               Props of the block.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Changes them.
 * @param {string}   props.clientId      Client ID of the block.
 * @param {Object}   props.context       Block context.
 */
function useMarks( { attributes, setAttributes, clientId, context } ) {
	const ids = useLiveblogIds();
	const followedId = context.postId
		? getLineupFollowedId( attributes, ids )
		: '';
	const { data } = useLiveblogData( context.postId, followedId, 'counted' );
	const side =
		useLineups( followedId ).find(
			( lineup ) => lineup.clientId === clientId
		)?.side ?? attributes.side;
	const teams = useTeams( followedId );
	const marks = useMemo(
		() =>
			followedId
				? countMarks(
						data?.players ?? [],
						side,
						getPlayers( attributes ).map( ( player ) =>
							toText( player?.name )
						)
					)
				: readTypedMarks( attributes ),
		[ followedId, data, side, attributes ]
	);

	const latestAttributes = useRef();
	latestAttributes.current = attributes;
	const { __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );
	useKeepWhenRemoved( followedId, ids, ( left ) => {
		const change = ( changes ) => {
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( changes );
		};
		const typed = data
			? {
					...typeMarks( attributes, marks ),
					source: left.length ? 'manual' : '',
					liveblogId: '',
				}
			: { liveblogId: followedId };
		change( typed );
		return () => {
			const keys = Object.keys( typed );
			if (
				keys.every(
					( key ) => latestAttributes.current[ key ] === typed[ key ]
				)
			) {
				change(
					Object.fromEntries(
						keys.map( ( key ) => [ key, attributes[ key ] ] )
					)
				);
			}
		};
	} );

	return {
		ids,
		followedId,
		isLinked: ids.includes( followedId ),
		side,
		teams,
		marks,
		setSource: ( id ) =>
			setAttributes(
				id
					? {
							...typeMarks( attributes, {} ),
							source: '',
							// The first one needs no link, and stays the choice when the
							// live blog is replaced by another.
							liveblogId: id === ids[ 0 ] ? '' : id,
						}
					: {
							...typeMarks( attributes, marks ),
							source: 'manual',
							liveblogId: '',
						}
			),
	};
}

// Mirrors gaffr_minute() in includes/helpers.php.
const withPrime = ( note ) => note.replace( /(\p{Nd})['’](?!\p{L})/gu, '$1′' );

function PlayerFields( {
	player,
	place,
	isCaptain,
	marks,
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
			<PlayerMarks marks={ marks } />
		</>
	);
}

export default function Edit( props ) {
	const { attributes, setAttributes, isSelected } = props;
	const {
		sport: sportSlug,
		teamName,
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
	const isSoccer = sportSlug === SOCCER;
	const sport = getSport( sportSlug );
	const hasKeeper = isSoccer && attributes.hasKeeper;
	const formation =
		attributes.formation ||
		sport?.formations[ 0 ]?.value ||
		DEFAULT_FORMATION;
	const layout = sport?.formations.find(
		( { value } ) => value === formation
	);
	const canEditBench = useBlockEditingMode() === 'default';
	const { ids, followedId, isLinked, side, teams, marks, setSource } =
		useMarks( props );
	const { activeCell, setActiveCell, getCellProps } =
		useActiveCell( isSelected );
	const { createNotice } = useDispatch( noticesStore );
	const [ anchor, setAnchor ] = useState( null );
	const [ wrapperRef, focusAfterRender ] = useFocusAfterRender();
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	const size = getLines( formation, hasKeeper ).reduce(
		( sum, count ) => sum + count,
		0
	);
	const players = fitPlayers( attributes.players, size );
	const bench = fitBench( attributes.bench );
	const places = getPlaces(
		formation,
		hasKeeper,
		players.length,
		layout?.places
	);
	const everyone = [ ...players, ...( showBench ? bench : [] ) ];
	const captain = getCaptain( everyone );
	const getMarks = ( place ) =>
		findSaved( marks, place, players.length, attributes.players.length ) ??
		NO_MARKS;
	const swappable = showBench ? [ ...players, ...attributes.bench ] : players;

	const focusPlayer = ( place, field ) =>
		focusAfterRender(
			`[data-gaffr-player="${ place }"][data-gaffr-field="${ field }"]`
		);

	const changePlayer = ( place, change ) => {
		const update = ( list, index ) =>
			list.map( ( player, current ) =>
				current === index ? change( player ) : player
			);
		setAttributes(
			place < players.length
				? { players: update( players, place ) }
				: { bench: update( bench, place - players.length ) }
		);
	};
	const updatePlayer = ( place, changes ) =>
		changePlayer( place, ( player ) => ( { ...player, ...changes } ) );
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

	const onPaste = useEvent( ( event ) => {
		const { gaffrPlayer } = event.target.dataset ?? {};
		const sheet =
			gaffrPlayer &&
			readTeamSheet( event.clipboardData.getData( 'text/plain' ) );
		if ( ! sheet ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const { left, ...filled } = fillLineup(
			players,
			showBench ? bench : [],
			sheet,
			Number( gaffrPlayer ),
			showBench && canEditBench
		);
		setAttributes(
			showBench ? filled : { ...filled, bench: attributes.bench }
		);
		const count =
			[ ...sheet.players, ...sheet.bench ].filter( Boolean ).length -
			left;
		speak(
			sprintf(
				/* translators: %d: number of players. */
				_n( '%d player pasted.', '%d players pasted.', count, 'gaffr' ),
				count
			)
		);
		if ( left ) {
			createNotice(
				'warning',
				sprintf(
					/* translators: %d: number of players. */
					_n(
						'%d player of the team sheet did not fit in the lineup.',
						'%d players of the team sheet did not fit in the lineup.',
						left,
						'gaffr'
					),
					left
				),
				{ type: 'snackbar' }
			);
		}
	} );

	const ref = useMergeRefs( [
		wrapperRef,
		useTabWithin(),
		useRefEffect( ( node ) => {
			node.addEventListener( 'beforeinput', onBeforeInput, true );
			node.addEventListener( 'paste', onPaste, true );
			return () => {
				node.removeEventListener( 'beforeinput', onBeforeInput, true );
				node.removeEventListener( 'paste', onPaste, true );
			};
		}, [] ),
	] );
	const isNew =
		isSoccer && ! attributes.formation && ! attributes.players.length;
	const shapes = sport?.field.shapes;
	const isDrawn = pitch === 'field' && ( isSoccer || !! shapes );
	const drawnPitch = isDrawn ? sportSlug : 'plain';
	const blockProps = useBlockProps( {
		ref,
		className: 'has-pitch-' + ( pitch === 'field' ? drawnPitch : pitch ),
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
					formations={ sport?.formations }
					onChange={ set( 'formation' ) }
				/>
			) }
			<SourceMenu
				value={ isLinked ? followedId : '' }
				onChange={ setSource }
			/>
			{ isLinked && (
				<SideMenu
					value={ side }
					teams={ teams }
					onChange={ set( 'side' ) }
				/>
			) }
			{ activePlayer && (
				<PlayerMenu
					sport={ sportSlug }
					player={ activePlayer }
					isCaptain={ activeCell === captain }
					previous={
						swappable[ activeCell ] && swappable[ activeCell - 1 ]
					}
					next={ swappable[ activeCell + 1 ] }
					onSwap={
						canEditBench
							? ( offset ) => {
									const swapped = swapPlayers(
										players,
										attributes.bench,
										activeCell,
										activeCell + offset
									);
									setAttributes( swapped );
									setActiveCell( activeCell + offset );
								}
							: null
					}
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
					marks={ getMarks( activeCell ) }
					onMarks={ ( next ) =>
						changePlayer( activeCell, ( player ) =>
							setMarks( player, next )
						)
					}
					isFollowing={ !! followedId }
					onSource={
						ids.length
							? () => setSource( followedId ? '' : ids[ 0 ] )
							: null
					}
					onAdd={
						isSubstitute && canEditBench
							? () => addSubstitute( activeCell )
							: null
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
						<p className="gaffr-lineup__formation">
							{ layout?.label ?? formation }
						</p>
					) }
				</div>
				{ isLinked && ! side && ! isPreview && (
					<p className="gaffr-lineup__hint">
						{ __(
							'To show what the live blog says about these players, choose Home or Away in the toolbar.',
							'gaffr'
						) }
					</p>
				) }
				<div className="gaffr-lineup__pitch">
					{ isDrawn && (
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
							{ isSoccer ? (
								<>
									<path d="M0 190h300M75 380v-55h150v55M75 0v55h150V0M115 380v-20h70v20M115 0v20h70V0" />
									<circle cx="150" cy="190" r="38" />
								</>
							) : (
								<g
									dangerouslySetInnerHTML={ {
										__html: shapes,
									} }
								/>
							) }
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
									marks={ getMarks( index ) }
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
								placeholder={ __( 'Substitutes', 'gaffr' ) }
								value={
									benchLabel ||
									( isPreview
										? __( 'Substitutes', 'gaffr' )
										: '' )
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
											marks={ getMarks( place ) }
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
