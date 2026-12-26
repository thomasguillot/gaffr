import { speak } from '@wordpress/a11y';
import { BlockControls } from '@wordpress/block-editor';
import {
	Button,
	Flex,
	FlexBlock,
	MenuGroup,
	MenuItem,
	Popover,
	SelectControl,
	TextControl,
	ToolbarButton,
	ToolbarGroup,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalNumberControl as NumberControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __, isRTL, sprintf } from '@wordpress/i18n';
import {
	check,
	chevronLeft,
	chevronRight,
	comment,
	plus,
	trash,
} from '@wordpress/icons';

import { FORMATIONS } from './formation';
import { captainIcon } from './icons';
import { describeMarks } from './marks';
import ChoiceMenu from '../shared/choice-menu';
import { getKindIcon } from '../shared/kinds';
import { hasMarks } from '../shared/lineups';
import { getSportKinds, SOCCER } from '../shared/sports';

function FormPopover( { offset = 12, onClose, children, ...props } ) {
	return (
		<Popover
			className="gaffr-lineup-popover"
			placement="bottom"
			offset={ offset }
			onClose={ onClose }
			shift
			{ ...props }
		>
			<form
				onSubmit={ ( event ) => {
					event.preventDefault();
					onClose();
				} }
			>
				{ children }
			</form>
		</Popover>
	);
}

function FieldPopover( { anchor, onClose, variant, ...props } ) {
	return (
		<FormPopover anchor={ anchor } onClose={ onClose } variant={ variant }>
			<TextControl __next40pxDefaultSize { ...props } />
		</FormPopover>
	);
}

/**
 * Enters the goals, card and substitutions of a player, or shows those of the live blog.
 *
 * @param {Object}        props
 * @param {string}        props.sport       Slug of the sport.
 * @param {Element}       props.anchor      Element of the player.
 * @param {Function}      props.onClose     Closes the popover.
 * @param {Object}        props.marks       See getTypedMarks().
 * @param {Function}      props.onChange    Called with the new marks.
 * @param {boolean}       props.isFollowing Whether they come from the live blog.
 * @param {Function|null} props.onSource    Changes between the two. Null without a
 *                                          live blog in the post.
 */
function MarksPopover( {
	sport,
	anchor,
	onClose,
	marks,
	onChange,
	isFollowing,
	onSource,
} ) {
	const getNumber = ( key, label, value, change ) => (
		<FlexBlock key={ key }>
			<NumberControl
				__next40pxDefaultSize
				label={ label }
				min={ 0 }
				max={ 99 }
				spinControls="custom"
				value={ value }
				onChange={ ( next ) =>
					change( Math.min( 99, parseInt( next, 10 ) || 0 ) )
				}
			/>
		</FlexBlock>
	);
	const getGoals = ( key, label ) =>
		getNumber( key, label, marks[ key ], ( value ) =>
			onChange( { ...marks, [ key ]: value } )
		);
	const others = getSportKinds( sport ).filter( ( { lineup } ) => lineup );
	const getMinute = ( key, label ) => (
		<FlexBlock>
			<TextControl
				__next40pxDefaultSize
				label={ label }
				placeholder={ __( '64’', 'gaffr' ) }
				maxLength={ 20 }
				value={ marks[ key ] ?? '' }
				onChange={ ( value ) =>
					onChange( { ...marks, [ key ]: value || null } )
				}
			/>
		</FlexBlock>
	);
	return (
		// Below the goals and cards on the pitch, which change with it.
		<FormPopover anchor={ anchor } onClose={ onClose } offset={ 32 }>
			<VStack spacing={ 4 } alignment="stretch">
				{ isFollowing ? (
					<div>
						<p>
							{ hasMarks( marks )
								? sprintf(
										/* translators: %s: such as "2 goals, yellow card". */
										__(
											'From the live blog: %s.',
											'gaffr'
										),
										describeMarks( marks )
									)
								: __(
										'Nothing in the live blog about this player.',
										'gaffr'
									) }
						</p>
						<p className="gaffr-lineup-popover__help">
							{ __(
								'If you enter them manually, this lineup no longer follows the live blog.',
								'gaffr'
							) }
						</p>
					</div>
				) : (
					<>
						{ sport === SOCCER && (
							<Flex gap={ 3 }>
								{ getGoals( 'goals', __( 'Goals', 'gaffr' ) ) }
								{ getGoals(
									'ownGoals',
									__( 'Own goals', 'gaffr' )
								) }
							</Flex>
						) }
						{ others.map( ( { slug, label } ) =>
							getNumber(
								slug,
								label,
								marks.others?.[ slug ] ?? 0,
								( value ) =>
									onChange( {
										...marks,
										others: {
											...marks.others,
											[ slug ]: value,
										},
									} )
							)
						) }
						<SelectControl
							__next40pxDefaultSize
							label={ __( 'Card', 'gaffr' ) }
							value={ marks.card }
							options={ [
								{ value: '', label: __( 'None', 'gaffr' ) },
								{
									value: 'yellow',
									label: __( 'Yellow card', 'gaffr' ),
								},
								{
									value: 'second-yellow',
									label: __( 'Second yellow card', 'gaffr' ),
								},
								{
									value: 'red',
									label: __( 'Red card', 'gaffr' ),
								},
								{
									value: 'yellow-red',
									label: __(
										'Yellow card and red card',
										'gaffr'
									),
								},
							] }
							onChange={ ( card ) =>
								onChange( { ...marks, card } )
							}
						/>
						<Flex gap={ 3 }>
							{ getMinute( 'on', __( 'Came on', 'gaffr' ) ) }
							{ getMinute( 'off', __( 'Went off', 'gaffr' ) ) }
						</Flex>
					</>
				) }
				{ onSource && (
					<div>
						<Button
							__next40pxDefaultSize
							variant="secondary"
							onClick={ () => {
								onSource();
								speak(
									isFollowing
										? __( 'Entered manually.', 'gaffr' )
										: __(
												'The lineup follows the live blog.',
												'gaffr'
											)
								);
							} }
						>
							{ isFollowing
								? __( 'Enter Manually', 'gaffr' )
								: __( 'Use Live Blog', 'gaffr' ) }
						</Button>
					</div>
				) }
			</VStack>
		</FormPopover>
	);
}

/**
 * Corrects which team of the live blog a lineup is.
 *
 * @param {Object}   props
 * @param {string}   props.value    "home", "away", or an empty string.
 * @param {?Object}  props.teams    Names for home and away.
 * @param {Function} props.onChange Called with the new side.
 */
export function SideMenu( { value, teams, onChange } ) {
	const labels = {
		home: __( 'Home', 'gaffr' ),
		away: __( 'Away', 'gaffr' ),
	};
	return (
		<BlockControls group="block">
			<ChoiceMenu
				text={ labels[ value ] ?? __( 'Side', 'gaffr' ) }
				label={ __( 'Change side', 'gaffr' ) }
				value={ value }
				choices={ Object.entries( labels ).map(
					( [ side, label ] ) => ( {
						value: side,
						label,
						info:
							teams?.[ side ] === label
								? undefined
								: teams?.[ side ],
					} )
				) }
				onChange={ onChange }
			/>
		</BlockControls>
	);
}

/**
 * Changes the formation.
 *
 * @param {Object}   props
 * @param {string}   props.value      Numbers separated by hyphens.
 * @param {Object[]} props.formations Those of another sport: value and label. Optional.
 * @param {Function} props.onChange   Called with the new formation.
 */
export function FormationMenu( { value, formations = [], onChange } ) {
	const [ anchor, setAnchor ] = useState( null );
	const [ custom, setCustom ] = useState( null );
	const choices = formations.length
		? formations.map( ( formation ) => ( {
				value: formation.value,
				label: formation.label,
			} ) )
		: FORMATIONS.map( ( formation ) => ( {
				value: formation,
				label: formation,
			} ) );
	const current = choices.find( ( choice ) => choice.value === value );
	const isCustom = ! current;
	return (
		<>
			<BlockControls group="block">
				<ChoiceMenu
					toggleRef={ setAnchor }
					text={ current?.label ?? value }
					label={ __( 'Change formation', 'gaffr' ) }
					value={ value }
					choices={ choices }
					onChange={ onChange }
				>
					{ ( onClose ) => (
						<MenuGroup>
							<MenuItem
								role="menuitemradio"
								isSelected={ isCustom }
								icon={ isCustom ? check : null }
								onClick={ () => {
									onClose();
									setCustom( value );
								} }
							>
								{ __( 'Custom…', 'gaffr' ) }
							</MenuItem>
						</MenuGroup>
					) }
				</ChoiceMenu>
			</BlockControls>
			{ custom !== null && (
				<FieldPopover
					anchor={ anchor }
					variant="toolbar"
					onClose={ () => setCustom( null ) }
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
					onChange={ ( next ) => {
						setCustom( next );
						if ( /^\d{1,2}(-\d{1,2}){0,6}$/.test( next ) ) {
							onChange( next );
						}
					} }
				/>
			) }
		</>
	);
}

/**
 * Acts on the player that has focus.
 *
 * @param {Object}        props
 * @param {string}        props.sport       Slug of the sport.
 * @param {Object}        props.player      Player.
 * @param {boolean}       props.isCaptain   Whether the player is the captain.
 * @param {Object|null}   props.previous    Player to swap with, if any.
 * @param {Object|null}   props.next        Player to swap with, if any.
 * @param {Function|null} props.onSwap      Called with -1 or 1. Null when players keep their place.
 * @param {Function}      props.onCaptain   Gives or takes the captaincy.
 * @param {Function}      props.onNote      Called with the new note.
 * @param {Object}        props.marks       Goals, own goals and card.
 * @param {Function}      props.onMarks     Called with the new ones.
 * @param {boolean}       props.isFollowing Whether they come from the live blog.
 * @param {Function|null} props.onSource    See MarksPopover().
 * @param {Function|null} props.onAdd       Adds a substitute after this one.
 * @param {Function|null} props.onRemove    Removes this substitute.
 * @param {Element}       props.anchor      Element of the player.
 */
export function PlayerMenu( {
	sport,
	player,
	isCaptain,
	previous,
	next,
	onSwap,
	onCaptain,
	onNote,
	marks,
	onMarks,
	isFollowing,
	onSource,
	onAdd,
	onRemove,
	anchor,
} ) {
	const isSoccer = sport === SOCCER;
	const scoring = getSportKinds( sport ).find( ( { points } ) => points );
	const [ openPopover, setOpenPopover ] = useState( '' );
	const closePopover = () => setOpenPopover( '' );
	const getToggleProps = ( name ) => ( {
		'aria-haspopup': 'dialog',
		'aria-expanded': openPopover === name,
		onClick: () => setOpenPopover( openPopover === name ? '' : name ),
	} );
	const swap = ( offset, other ) => {
		onSwap( offset );
		speak(
			other.name
				? sprintf(
						/* translators: %s: player name. */
						__( 'Swapped with %s.', 'gaffr' ),
						decodeEntities( other.name )
					)
				: __( 'Player moved.', 'gaffr' )
		);
	};
	const toggleCaptain = () => {
		onCaptain();
		if ( isCaptain ) {
			speak( __( 'Captain removed.', 'gaffr' ) );
			return;
		}
		speak(
			player.name
				? sprintf(
						/* translators: %s: player name. */
						__( '%s is now the captain.', 'gaffr' ),
						decodeEntities( player.name )
					)
				: __( 'Captain selected.', 'gaffr' )
		);
	};
	return (
		<>
			<BlockControls group="other">
				<ToolbarGroup>
					{ onSwap && (
						<>
							<ToolbarButton
								icon={ isRTL() ? chevronRight : chevronLeft }
								label={ __(
									'Swap with previous player',
									'gaffr'
								) }
								disabled={ ! previous }
								accessibleWhenDisabled
								onClick={ () => swap( -1, previous ) }
							/>
							<ToolbarButton
								icon={ isRTL() ? chevronLeft : chevronRight }
								label={ __( 'Swap with next player', 'gaffr' ) }
								disabled={ ! next }
								accessibleWhenDisabled
								onClick={ () => swap( 1, next ) }
							/>
						</>
					) }
					<ToolbarButton
						icon={ captainIcon }
						label={ __( 'Captain', 'gaffr' ) }
						isPressed={ isCaptain }
						onClick={ toggleCaptain }
					/>
					<ToolbarButton
						icon={ getKindIcon(
							isSoccer ? 'goal' : scoring?.slug
						) }
						label={
							isSoccer
								? __(
										'Goals, cards, and substitutions',
										'gaffr'
									)
								: __(
										'Scores, cards, and substitutions',
										'gaffr'
									)
						}
						{ ...getToggleProps( 'marks' ) }
					/>
					<ToolbarButton
						icon={ comment }
						label={
							player.note
								? __( 'Edit note', 'gaffr' )
								: __( 'Add note', 'gaffr' )
						}
						{ ...getToggleProps( 'note' ) }
					/>
				</ToolbarGroup>
				{ onAdd && (
					<ToolbarGroup>
						<ToolbarButton
							icon={ plus }
							label={ __( 'Add substitute', 'gaffr' ) }
							onClick={ onAdd }
						/>
						<ToolbarButton
							icon={ trash }
							label={ __( 'Delete substitute', 'gaffr' ) }
							disabled={ ! onRemove }
							accessibleWhenDisabled
							onClick={ () => {
								onRemove();
								speak( __( 'Substitute deleted.', 'gaffr' ) );
							} }
						/>
					</ToolbarGroup>
				) }
			</BlockControls>
			{ openPopover === 'marks' && (
				<MarksPopover
					sport={ sport }
					anchor={ anchor }
					onClose={ closePopover }
					marks={ marks }
					onChange={ onMarks }
					isFollowing={ isFollowing }
					onSource={ onSource }
				/>
			) }
			{ openPopover === 'note' && (
				<FieldPopover
					anchor={ anchor }
					onClose={ closePopover }
					label={ __( 'Note', 'gaffr' ) }
					help={ __( 'Such as an injury or a position.', 'gaffr' ) }
					value={ player.note ?? '' }
					onChange={ onNote }
				/>
			) }
		</>
	);
}
