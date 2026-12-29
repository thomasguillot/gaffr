import {
	MediaUpload,
	MediaUploadCheck,
	RichText,
} from '@wordpress/block-editor';
import {
	Button,
	TextControl,
	VisuallyHidden,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalToggleGroupControl as ToggleGroupControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { speak } from '@wordpress/a11y';
import { useInstanceId } from '@wordpress/compose';
import { useCallback, useRef } from '@wordpress/element';
import { __, _x, sprintf } from '@wordpress/i18n';
import {
	image as imageIcon,
	starEmpty,
	starFilled,
	trash,
} from '@wordpress/icons';
import { displayShortcut, isKeyboardEvent } from '@wordpress/keycodes';

import PlayerField from './player-field';
import PublishTime from './publish-time';
import { getExtraFields, hasTeam } from '../shared/kinds';
import { isSecondYellow } from '../shared/lineups';
import { isKeyKind } from '../shared/sports';
import { TypeDropdown } from '../shared/type-menu';
import useArrowSteps from '../shared/use-arrow-steps';

const FORMATS = [ 'core/bold', 'core/italic', 'core/link' ];

/**
 * Get the players to suggest: those of the team, and for a goal the others as
 * scorers of an own goal, and those of the team from the penalty spot.
 *
 * @param {Object}   entry      Entry.
 * @param {string}   entry.kind Kind slug.
 * @param {string}   entry.team "home", "away" or an empty string.
 * @param {?Object}  teams      Names for home and away.
 * @param {Object[]} lineups    Lineups in the post: side and names.
 * @return {Object[]} What to fill in, and a label when that is not enough.
 */
function getSuggestions( { kind, team }, teams, lineups ) {
	const getNames = ( isSide ) => [
		...new Set(
			lineups
				.filter( ( { side } ) => side && isSide( side ) )
				.flatMap( ( { names } ) => names )
				.filter( Boolean )
		),
	];
	if ( ! team ) {
		return [];
	}
	const abbreviation = _x( 'OG', 'own goal, abbreviated', 'gaffr' );
	const own = getNames( ( side ) => side === team );
	const others = kind === 'goal' ? getNames( ( side ) => side !== team ) : [];
	return [
		...own.map( ( value ) => ( { value } ) ),
		...others.map( ( name ) => ( {
			value: name + ' (' + abbreviation.toLowerCase() + ')',
			label: sprintf(
				/* translators: %s: team name. */
				__( 'Own goal by %s', 'gaffr' ),
				teams?.[ team === 'home' ? 'away' : 'home' ] ?? ''
			),
		} ) ),
		...( kind === 'goal' ? own : [] ).map( ( name ) => ( {
			value:
				name +
				' (' +
				_x( 'pen', 'penalty, abbreviated', 'gaffr' ) +
				')',
			label: __( 'Penalty', 'gaffr' ),
		} ) ),
	];
}

/**
 * The fields of an entry, for the composer and for editing in place.
 *
 * @param {Object}   props
 * @param {Object}   props.value       Entry: minute, kind, content, image, imageUrl, imageAlt, pinned, team, player, playerOff and date.
 * @param {Function} props.onChange    Called with the changed fields.
 * @param {Function} props.onSubmit    Called to publish or save. Returns false when nothing was sent.
 * @param {Function} props.onCancel    Called on Escape. Optional.
 * @param {string}   props.submitLabel Submit button label.
 * @param {string}   props.label       Accessible name of the form.
 * @param {boolean}  props.isBusy      Whether a request is running.
 * @param {Object}   props.labels      Replacement kind labels.
 * @param {string}   props.sport       Slug of the sport.
 * @param {Object}   props.unit        What the live blog counts in place of minutes. Undefined for minutes.
 * @param {string}   props.lastNumber  Latest lap, or what else it counts, to start from.
 * @param {?Object}  props.teams       Names for home and away. Null when no scoreboard or timeline needs them.
 * @param {Object[]} props.lineups     Lineups in the post, to suggest players from.
 * @param {?Array}   props.players     What an entry can be about, from a block of another plugin that follows. Null without one.
 * @param {Object[]} props.entries     Published entries, without this one.
 * @param {Object}   props.contentRef  Ref for the text field.
 */
export default function EntryForm( {
	value,
	onChange: onValueChange,
	onSubmit: onFormSubmit,
	onCancel,
	submitLabel,
	label,
	isBusy,
	labels,
	sport,
	unit,
	lastNumber = '',
	teams,
	lineups,
	players,
	entries,
	contentRef,
} ) {
	const id = useInstanceId( EntryForm, 'gaffr-entry-form' );
	const imageButton = useRef();

	// The entry is not part of the post, so the editor's undo does not cover it.
	const history = useRef( { past: [], future: [], time: 0 } );
	const wasUsed = useRef(
		!! (
			( value.minute && value.minute !== lastNumber ) ||
			value.kind ||
			value.content ||
			value.image
		)
	);

	const onChange = ( changes ) => {
		wasUsed.current = true;
		const now = Date.now();
		if ( now - history.current.time > 600 ) {
			history.current.past.push( value );
		}
		history.current.time = now;
		history.current.future = [];
		onValueChange( changes );
	};

	const step = ( from, to ) => {
		const previous = history.current[ from ].pop();
		if ( previous ) {
			history.current[ to ].push( value );
			history.current.time = 0;
			onValueChange( previous );
		}
	};

	// Goals, and what sends a player off, belong in the timeline, which shows the key
	// events. In an entry that is published already, only once its team is known.
	const changeEvent = ( changes ) => {
		const next = { ...value, ...changes };
		const isKeyEvent = ( entry ) =>
			( ! onCancel || !! entry.team || ! hasTeam( entry.kind ) ) &&
			( isKeyKind( entry.kind ) || isSecondYellow( entry, entries ) );
		const isKey = isKeyEvent( next );
		const hasChanged = isKey !== isKeyEvent( value );
		if ( hasChanged && ( onCancel ? isKey : teams ) ) {
			next.pinned = isKey;
		}
		onChange( { ...changes, pinned: next.pinned } );
	};

	const latestStep = useRef();
	latestStep.current = ( by ) => {
		const text = value.minute.trim() || lastNumber;
		if ( ! /^\d{0,4}$/.test( text ) ) {
			return false;
		}
		const next = String( Math.max( 1, Number( text ) + by ) );
		onChange( { minute: next, hasMinute: true } );
		speak(
			unit.text.replace( '%s', () => next ),
			'assertive'
		);
	};
	const onStep = useCallback( ( by ) => latestStep.current( by ), [] );
	const ref = useArrowSteps(
		unit && onStep,
		'.gaffr-entry-form__minute input'
	);
	const minuteHelp =
		unit?.help ||
		__(
			'A number is a minute. Any other text, such as Lap 34, is shown as typed.',
			'gaffr'
		);
	const isSubstitution = value.kind === 'substitution';
	const suggestions = getSuggestions( value, teams, lineups );
	const extra = getExtraFields( value.kind );
	const hasPlayer = extra.player && ( players || value.player );
	const hasValue = extra.value && ( players || value.value );

	const onSubmit = () => {
		if ( onFormSubmit() !== false ) {
			history.current = { past: [], future: [], time: 0 };
		}
	};

	const onKeyDown = ( event ) => {
		// React also sends keys pressed in popovers, such as the link one.
		if ( ! event.currentTarget.contains( event.target ) ) {
			return;
		}
		// Until something is entered, undo is for what came before, such as adding
		// the block.
		if ( ! wasUsed.current && event.key.toLowerCase() === 'z' ) {
			return;
		}
		// Escape closes the suggestions first.
		if (
			event.key === 'Escape' &&
			event.target.getAttribute( 'aria-expanded' ) === 'true'
		) {
			return;
		}
		if ( isKeyboardEvent.primary( event, 'Enter' ) ) {
			event.preventDefault();
			event.stopPropagation();
			onSubmit();
		} else if ( isKeyboardEvent.primary( event, 'z' ) ) {
			event.preventDefault();
			event.stopPropagation();
			step( 'past', 'future' );
		} else if ( isKeyboardEvent.primaryShift( event, 'z' ) ) {
			event.preventDefault();
			event.stopPropagation();
			step( 'future', 'past' );
		} else if ( event.key === 'Escape' && onCancel ) {
			event.preventDefault();
			event.stopPropagation();
			onCancel();
		}
	};

	return (
		<div
			ref={ ref }
			className="gaffr-ui gaffr-entry-form"
			role="group"
			aria-label={ label }
			onKeyDownCapture={ onKeyDown }
		>
			<div className="gaffr-entry-form__fields">
				<TextControl
					__next40pxDefaultSize
					className="gaffr-entry-form__minute"
					label={
						unit
							? sprintf(
									/* translators: %s: what is counted, such as Lap. */
									__( '%s or time', 'gaffr' ),
									unit.label
								)
							: __( 'Minute or time', 'gaffr' )
					}
					hideLabelFromVision
					placeholder={ unit?.label || __( 'Minute', 'gaffr' ) }
					title={ minuteHelp }
					help={
						<VisuallyHidden as="span">
							{ minuteHelp }
						</VisuallyHidden>
					}
					maxLength={ 20 }
					value={ value.minute }
					onChange={ ( text ) =>
						onChange( { minute: text, hasMinute: true } )
					}
				/>
				<div className="gaffr-entry-form__content">
					<RichText
						ref={ contentRef }
						identifier={ id }
						tagName="div"
						className="gaffr-entry-form__text"
						aria-label={ __( 'Entry text', 'gaffr' ) }
						placeholder={ __( 'Write an entry…', 'gaffr' ) }
						allowedFormats={ FORMATS }
						value={ value.content }
						onChange={ ( content ) => onChange( { content } ) }
					/>
					{ value.imageUrl && (
						<img
							className="gaffr-entry-form__image"
							src={ value.imageUrl }
							alt={ value.imageAlt }
						/>
					) }
				</div>
			</div>
			<div className="gaffr-entry-form__actions">
				<TypeDropdown
					value={ value.kind }
					onChange={ ( kind ) => changeEvent( { kind } ) }
					labels={ labels }
					sport={ sport }
				/>
				{ hasPlayer && (
					<PlayerField
						label={ extra.player }
						value={ value.player }
						onChange={ ( player ) => onChange( { player } ) }
						suggestions={ players ?? [] }
					/>
				) }
				{ hasValue && (
					<TextControl
						__next40pxDefaultSize
						className="gaffr-entry-form__value"
						label={ extra.value }
						hideLabelFromVision
						placeholder={ extra.value }
						maxLength={ 80 }
						autoComplete="off"
						value={ value.value ?? '' }
						onChange={ ( text ) => onChange( { value: text } ) }
					/>
				) }
				{ hasTeam( value.kind ) && ( teams || value.team ) && (
					<>
						<ToggleGroupControl
							__next40pxDefaultSize
							isBlock
							hideLabelFromVision
							label={ __( 'Team', 'gaffr' ) }
							value={ value.team || undefined }
							onChange={ ( team = '' ) =>
								changeEvent( { team } )
							}
						>
							<ToggleGroupControlOption
								value="home"
								label={ teams?.home ?? __( 'Home', 'gaffr' ) }
							/>
							<ToggleGroupControlOption
								value="away"
								label={ teams?.away ?? __( 'Away', 'gaffr' ) }
							/>
						</ToggleGroupControl>
						<PlayerField
							label={
								isSubstitution
									? __( 'Player on', 'gaffr' )
									: __( 'Player', 'gaffr' )
							}
							prefix={
								isSubstitution && _x( 'On', 'player', 'gaffr' )
							}
							value={ value.player }
							onChange={ ( player ) => changeEvent( { player } ) }
							suggestions={ suggestions }
						/>
						{ isSubstitution && (
							<PlayerField
								label={ __( 'Player off', 'gaffr' ) }
								prefix={ _x( 'Off', 'player', 'gaffr' ) }
								value={ value.playerOff ?? '' }
								onChange={ ( playerOff ) =>
									onChange( { playerOff } )
								}
								suggestions={ suggestions }
							/>
						) }
					</>
				) }
				<MediaUploadCheck>
					<MediaUpload
						allowedTypes={ [ 'image' ] }
						value={ value.image }
						onSelect={ ( media ) =>
							onChange( {
								image: media.id,
								imageUrl: media.sizes?.large?.url ?? media.url,
								imageAlt: media.alt ?? '',
							} )
						}
						onClose={ () => imageButton.current?.focus() }
						render={ ( { open } ) => (
							<Button
								ref={ imageButton }
								__next40pxDefaultSize
								icon={ imageIcon }
								label={
									value.image
										? __( 'Replace image', 'gaffr' )
										: __( 'Add image', 'gaffr' )
								}
								onClick={ open }
							/>
						) }
					/>
				</MediaUploadCheck>
				{ !! value.image && (
					<Button
						__next40pxDefaultSize
						icon={ trash }
						label={ __( 'Remove image', 'gaffr' ) }
						onClick={ () => {
							onChange( {
								image: 0,
								imageUrl: '',
								imageAlt: '',
							} );
							(
								imageButton.current ?? contentRef.current
							).focus();
						} }
					/>
				) }
				<Button
					__next40pxDefaultSize
					icon={ value.pinned ? starFilled : starEmpty }
					label={ __( 'Mark as key event', 'gaffr' ) }
					isPressed={ !! value.pinned }
					onClick={ () => onChange( { pinned: ! value.pinned } ) }
				/>
				{ onCancel && !! value.date && (
					<PublishTime
						value={ value.date }
						onChange={ ( date ) => onChange( { date } ) }
					/>
				) }
				<div className="gaffr-entry-form__submit">
					{ onCancel && (
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ onCancel }
						>
							{ __( 'Cancel', 'gaffr' ) }
						</Button>
					) }
					<Button
						__next40pxDefaultSize
						variant="primary"
						isBusy={ isBusy }
						disabled={ isBusy }
						accessibleWhenDisabled
						shortcut={ displayShortcut.primary( 'Enter' ) }
						onClick={ onSubmit }
						aria-keyshortcuts="Meta+Enter Control+Enter"
					>
						{ submitLabel }
					</Button>
				</div>
			</div>
		</div>
	);
}
