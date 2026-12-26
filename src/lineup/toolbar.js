import { speak } from '@wordpress/a11y';
import { BlockControls } from '@wordpress/block-editor';
import {
	MenuGroup,
	MenuItem,
	Popover,
	TextControl,
	ToolbarButton,
	ToolbarGroup,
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
import ChoiceMenu from '../shared/choice-menu';

function FieldPopover( { anchor, onClose, variant, ...props } ) {
	return (
		<Popover
			className="gaffr-lineup-popover"
			placement="bottom"
			anchor={ anchor }
			offset={ 12 }
			variant={ variant }
			onClose={ onClose }
			shift
		>
			<form
				onSubmit={ ( event ) => {
					event.preventDefault();
					onClose();
				} }
			>
				<TextControl __next40pxDefaultSize { ...props } />
			</form>
		</Popover>
	);
}

/**
 * Changes the formation.
 *
 * @param {Object}   props
 * @param {string}   props.value    Numbers separated by hyphens.
 * @param {Function} props.onChange Called with the new formation.
 */
export function FormationMenu( { value, onChange } ) {
	const [ anchor, setAnchor ] = useState( null );
	const [ custom, setCustom ] = useState( null );
	const isCustom = ! FORMATIONS.includes( value );
	return (
		<>
			<BlockControls group="block">
				<ChoiceMenu
					toggleRef={ setAnchor }
					text={ value }
					label={ __( 'Change formation', 'gaffr' ) }
					value={ value }
					choices={ FORMATIONS.map( ( formation ) => ( {
						value: formation,
						label: formation,
					} ) ) }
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
 * @param {Object}        props.player    Player.
 * @param {boolean}       props.isCaptain Whether the player is the captain.
 * @param {Object|null}   props.previous  Player to swap with, if any.
 * @param {Object|null}   props.next      Player to swap with, if any.
 * @param {Function}      props.onSwap    Called with -1 or 1.
 * @param {Function}      props.onCaptain Gives or takes the captaincy.
 * @param {Function}      props.onNote    Called with the new note.
 * @param {Function|null} props.onAdd     Adds a substitute after this one.
 * @param {Function|null} props.onRemove  Removes this substitute.
 * @param {Element}       props.anchor    Element of the player.
 */
export function PlayerMenu( {
	player,
	isCaptain,
	previous,
	next,
	onSwap,
	onCaptain,
	onNote,
	onAdd,
	onRemove,
	anchor,
} ) {
	const [ isNoteOpen, setIsNoteOpen ] = useState( false );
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
					<ToolbarButton
						icon={ isRTL() ? chevronRight : chevronLeft }
						label={ __( 'Swap with previous player', 'gaffr' ) }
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
					<ToolbarButton
						icon={ captainIcon }
						label={ __( 'Captain', 'gaffr' ) }
						isPressed={ isCaptain }
						onClick={ toggleCaptain }
					/>
					<ToolbarButton
						icon={ comment }
						label={
							player.note
								? __( 'Edit note', 'gaffr' )
								: __( 'Add note', 'gaffr' )
						}
						aria-haspopup="dialog"
						aria-expanded={ isNoteOpen }
						onClick={ () => setIsNoteOpen( ! isNoteOpen ) }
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
			{ isNoteOpen && (
				<FieldPopover
					anchor={ anchor }
					onClose={ () => setIsNoteOpen( false ) }
					label={ __( 'Note', 'gaffr' ) }
					help={ __(
						'Such as the minute of a substitution.',
						'gaffr'
					) }
					value={ player.note ?? '' }
					onChange={ onNote }
				/>
			) }
		</>
	);
}
