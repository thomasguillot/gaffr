import {
	DropdownMenu,
	Icon,
	MenuGroup,
	MenuItem,
	Notice,
	VisuallyHidden,
} from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import {
	moreVertical,
	pencil,
	starEmpty,
	starFilled,
	trash,
} from '@wordpress/icons';

import EntryForm from './entry-form';
import getWho from './who';
import { KindChip, hasPoints } from '../shared/kinds';
import { getPlayerProblem } from '../shared/lineups';
import { getTimeLabel } from '../shared/sports';

const FIELDS = [
	'minute',
	'kind',
	'content',
	'image',
	'imageUrl',
	'imageAlt',
	'pinned',
	'team',
	'player',
	'playerOff',
	'value',
	'date',
	'version',
];
const pick = ( entry ) =>
	Object.fromEntries( FIELDS.map( ( field ) => [ field, entry[ field ] ] ) );

/**
 * Say why something in an entry is not shown elsewhere in the post.
 *
 * @param {Object}   entry   Entry.
 * @param {?Object}  teams   Names for home and away, if known.
 * @param {Object[]} lineups Lineups in the post.
 * @return {string|undefined} Hint.
 */
function getHint( entry, teams, lineups ) {
	if ( teams && hasPoints( entry.kind ) && ! entry.team ) {
		return __(
			'Not in the score. Edit the entry to choose a team.',
			'gaffr'
		);
	}
	const hints = {
		team: __(
			'Not in the lineup. Edit the entry to choose a team.',
			'gaffr'
		),
		nobody: __(
			'Not in the lineup, which has no player with this name.',
			'gaffr'
		),
		several: __(
			'Not shown in the lineup: more than one player has this name. Edit the entry to add a first name.',
			'gaffr'
		),
	};
	return hints[
		getPlayerProblem(
			entry,
			lineups.filter( ( { isFollowing } ) => isFollowing )
		)
	];
}

/**
 * An entry in the editor's feed.
 *
 * @param {Object}   props
 * @param {Object}   props.entry       Entry.
 * @param {Object}   props.labels      Replacement kind labels.
 * @param {string}   props.sport       Slug of the sport.
 * @param {Object}   props.unit        What the live blog counts in place of minutes.
 * @param {?Object}  props.teams       Names for home and away, if known.
 * @param {Object[]} props.lineups     Lineups in the post.
 * @param {?Array}   props.players     What an entry can be about. See EntryForm.
 * @param {string}   props.problem     Why the entry changes nothing in a block that follows.
 * @param {Object[]} props.entries     Published entries.
 * @param {boolean}  props.showKinds   Whether to show the chip.
 * @param {string}   props.timeFormat  "label" or "clock".
 * @param {Function} props.onEdit      Called when editing starts.
 * @param {Function} props.onSave      Saves changed fields and resolves to the saved entry.
 * @param {Function} props.onDelete    Deletes the entry.
 * @param {Function} props.onEditEnd   Called when editing ends.
 * @param {boolean}  props.isDeleted   Whether someone else deleted it during editing.
 * @param {Function} props.onRestore   Brings the deleted entry back.
 * @param {Function} props.onRepublish Publishes the text as a new entry.
 */
export default function Entry( {
	entry,
	labels,
	sport,
	unit,
	teams,
	lineups,
	players,
	problem,
	entries,
	showKinds,
	timeFormat,
	onEdit,
	onSave,
	onDelete,
	onEditEnd,
	isDeleted,
	onRestore,
	onRepublish,
} ) {
	const id = useInstanceId( Entry, 'gaffr-entry' );
	const [ draft, setDraft ] = useState( null );
	const [ conflict, setConflict ] = useState( null );
	const [ error, setError ] = useState( '' );
	const [ isBusy, setIsBusy ] = useState( false );
	const optionsButton = useRef();
	const contentRef = useRef();
	const wasEditing = useRef( false );
	const latest = useRef();
	latest.current = draft;
	const isEditing = draft !== null;

	useEffect( () => {
		if ( isEditing && ! wasEditing.current ) {
			contentRef.current?.focus();
		} else if ( ! isEditing && wasEditing.current ) {
			optionsButton.current?.focus();
		}
		wasEditing.current = isEditing;
	}, [ isEditing ] );

	const close = () => {
		setDraft( null );
		setConflict( null );
		setError( '' );
	};

	const run = async ( action ) => {
		if ( isBusy ) {
			return;
		}
		setIsBusy( true );
		setError( '' );
		try {
			await action();
		} catch ( failure ) {
			setError( failure.message );
		}
		setIsBusy( false );
	};

	const republish = () =>
		run( async () => {
			const { version, date, imageUrl, imageAlt, ...data } = draft;
			await onRepublish( data );
			onEditEnd();
		} );

	const save = async ( version = draft.version ) => {
		if ( isBusy ) {
			return;
		}
		setIsBusy( true );
		setError( '' );
		try {
			const { imageUrl, imageAlt, date, ...data } = draft;
			const saved = await onSave( {
				...data,
				...( date !== entry.date && { date } ),
				version,
			} );
			if ( latest.current === draft ) {
				onEditEnd();
			}
			// What was typed during the request is not saved yet: keep it open.
			setDraft( ( current ) =>
				current === null || current === draft
					? null
					: { ...current, version: saved.version }
			);
			setConflict( null );
		} catch ( failure ) {
			if ( failure.code === 'gaffr_entry_changed' ) {
				setConflict( failure.data.entry );
			}
			setError( failure.message );
		}
		setIsBusy( false );
	};

	if ( isEditing ) {
		return (
			<li className="gaffr-liveblog__entry is-editing">
				{ isDeleted && (
					<Notice
						status="warning"
						isDismissible={ false }
						actions={ [
							{
								label: __( 'Restore Entry', 'gaffr' ),
								onClick: () =>
									run( async () => {
										await onRestore();
										contentRef.current?.focus();
									} ),
							},
						] }
					>
						{ __(
							'Someone else deleted this entry. Restore it to save your changes, or publish them as a new entry.',
							'gaffr'
						) }
					</Notice>
				) }
				{ error && (
					<Notice
						status={ conflict ? 'warning' : 'error' }
						isDismissible={ false }
						actions={
							conflict
								? [
										{
											label: __( 'Keep Mine', 'gaffr' ),
											onClick: () =>
												save( conflict.version ),
										},
										{
											label: __( 'Use Theirs', 'gaffr' ),
											onClick: () => {
												setDraft( pick( conflict ) );
												setConflict( null );
												setError( '' );
												contentRef.current?.focus();
											},
										},
									]
								: []
						}
					>
						{ error }
					</Notice>
				) }
				<EntryForm
					value={ draft }
					onChange={ ( changes ) =>
						// Undo sends whole entries, with the version they had then.
						setDraft(
							( current ) =>
								current && {
									...current,
									...changes,
									version: current.version,
								}
						)
					}
					onSubmit={ isDeleted ? republish : () => save() }
					onCancel={ () => {
						close();
						onEditEnd();
					} }
					label={ __( 'Edit entry', 'gaffr' ) }
					submitLabel={
						isDeleted
							? __( 'Publish as New Entry', 'gaffr' )
							: __( 'Save Entry', 'gaffr' )
					}
					isBusy={ isBusy }
					labels={ labels }
					sport={ sport }
					unit={ unit }
					teams={ teams }
					lineups={ lineups }
					players={ players }
					entries={ entries.filter(
						( { id: other } ) => other !== entry.id
					) }
					contentRef={ contentRef }
				/>
			</li>
		);
	}

	const hint = problem || getHint( entry, teams, lineups );
	const who = getWho( entry, teams );
	const time =
		timeFormat === 'clock' ? entry.clock : getTimeLabel( entry, unit );

	return (
		<li
			className={
				'gaffr-liveblog__entry' + ( entry.pinned ? ' is-pinned' : '' )
			}
			data-entry={ entry.id }
		>
			<div className="gaffr-liveblog__meta">
				<span className="gaffr-liveblog__minute">{ time }</span>
				{ who ? (
					<span className="gaffr-liveblog__labels">
						{ showKinds && (
							<KindChip slug={ entry.shown } labels={ labels } />
						) }
						<span className="gaffr-liveblog__who">{ who }</span>
					</span>
				) : (
					showKinds && (
						<KindChip slug={ entry.shown } labels={ labels } />
					)
				) }
				{ entry.pinned && (
					<span className="gaffr-liveblog__pin">
						<Icon icon={ starFilled } className="gaffr-icon" />
						<VisuallyHidden>
							{ __( 'Key event', 'gaffr' ) }
						</VisuallyHidden>
					</span>
				) }
			</div>
			<div className="gaffr-liveblog__content" id={ id }>
				{ entry.content && (
					// The links are for readers: following one here would
					// replace the editor.
					// eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
					<div
						className="gaffr-liveblog__text"
						onClick={ ( event ) => event.preventDefault() }
						dangerouslySetInnerHTML={ { __html: entry.content } }
					/>
				) }
				{ hint && <div className="gaffr-liveblog__hint">{ hint }</div> }
				{ entry.imageUrl && (
					<img
						className="gaffr-liveblog__image"
						src={ entry.imageUrl }
						alt={ entry.imageAlt }
					/>
				) }
			</div>
			<DropdownMenu
				className="gaffr-liveblog__options"
				icon={ moreVertical }
				label={ __( 'Options', 'gaffr' ) }
				popoverProps={ { placement: 'bottom-end' } }
				toggleProps={ {
					ref: optionsButton,
					size: 'small',
					// On a touch screen, the first tap would only show it.
					showTooltip: false,
					'aria-describedby': id,
				} }
			>
				{ ( { onClose } ) => (
					<>
						<MenuGroup>
							<MenuItem
								icon={ pencil }
								iconPosition="left"
								onClick={ () => {
									onClose();
									onEdit();
									setDraft( pick( entry ) );
								} }
							>
								{ __( 'Edit', 'gaffr' ) }
							</MenuItem>
							<MenuItem
								icon={ entry.pinned ? starEmpty : starFilled }
								iconPosition="left"
								onClick={ () => {
									onClose();
									onSave( { pinned: ! entry.pinned } ).catch(
										( failure ) =>
											setError( failure.message )
									);
								} }
							>
								{ entry.pinned
									? __( 'Remove from key events', 'gaffr' )
									: __( 'Mark as key event', 'gaffr' ) }
							</MenuItem>
						</MenuGroup>
						<MenuGroup>
							<MenuItem
								icon={ trash }
								iconPosition="left"
								isDestructive
								onClick={ () => {
									onClose();
									onDelete();
								} }
							>
								{ __( 'Delete', 'gaffr' ) }
							</MenuItem>
						</MenuGroup>
					</>
				) }
			</DropdownMenu>
			{ error && (
				<Notice status="error" onRemove={ () => setError( '' ) }>
					{ error }
				</Notice>
			) }
		</li>
	);
}
