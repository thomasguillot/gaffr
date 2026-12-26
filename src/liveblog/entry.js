import { Button, Notice } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { pencil, starEmpty, starFilled, trash } from '@wordpress/icons';

import EntryForm from './entry-form';
import { KindChip } from '../shared/kinds';

const FIELDS = [
	'minute',
	'kind',
	'content',
	'image',
	'imageUrl',
	'imageAlt',
	'version',
];
const pick = ( entry ) =>
	Object.fromEntries( FIELDS.map( ( field ) => [ field, entry[ field ] ] ) );

/**
 * An entry in the editor's feed.
 *
 * @param {Object}   props
 * @param {Object}   props.entry      Entry.
 * @param {Object}   props.labels     Replacement kind labels.
 * @param {boolean}  props.showKinds  Whether to show the chip.
 * @param {string}   props.timeFormat "label" or "clock".
 * @param {Function} props.onEdit     Called when editing starts.
 * @param {Function} props.onSave     Saves changed fields and resolves to the saved entry.
 * @param {Function} props.onDelete   Deletes the entry.
 */
export default function Entry( {
	entry,
	labels,
	showKinds,
	timeFormat,
	onEdit,
	onSave,
	onDelete,
} ) {
	const id = useInstanceId( Entry, 'gaffr-entry' );
	const [ draft, setDraft ] = useState( null );
	const [ conflict, setConflict ] = useState( null );
	const [ error, setError ] = useState( '' );
	const [ isBusy, setIsBusy ] = useState( false );
	const editButton = useRef();
	const contentRef = useRef();
	const wasEditing = useRef( false );
	const isEditing = draft !== null;

	useEffect( () => {
		if ( isEditing && ! wasEditing.current ) {
			contentRef.current?.focus();
		} else if ( ! isEditing && wasEditing.current ) {
			editButton.current?.focus();
		}
		wasEditing.current = isEditing;
	}, [ isEditing ] );

	const close = () => {
		setDraft( null );
		setConflict( null );
		setError( '' );
	};

	const save = async ( version = draft.version ) => {
		if ( isBusy ) {
			return;
		}
		setIsBusy( true );
		setError( '' );
		try {
			const { minute, kind, content, image } = draft;
			const saved = await onSave( {
				minute,
				kind,
				content,
				image,
				version,
			} );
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
					onSubmit={ () => save() }
					onCancel={ close }
					label={ __( 'Edit entry', 'gaffr' ) }
					submitLabel={ __( 'Save Entry', 'gaffr' ) }
					isBusy={ isBusy }
					labels={ labels }
					contentRef={ contentRef }
				>
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ close }
					>
						{ __( 'Cancel', 'gaffr' ) }
					</Button>
				</EntryForm>
			</li>
		);
	}

	const time =
		timeFormat === 'clock' || ! entry.minute ? entry.clock : entry.minute;

	return (
		<li
			className={
				'gaffr-liveblog__entry' + ( entry.pinned ? ' is-pinned' : '' )
			}
			data-entry={ entry.id }
		>
			<div className="gaffr-liveblog__meta">
				<span className="gaffr-liveblog__minute">{ time }</span>
				{ showKinds && (
					<KindChip slug={ entry.kind } labels={ labels } />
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
				{ entry.imageUrl && (
					<img
						className="gaffr-liveblog__image"
						src={ entry.imageUrl }
						alt={ entry.imageAlt }
					/>
				) }
			</div>
			<div className="gaffr-liveblog__actions">
				<Button
					ref={ editButton }
					size="small"
					icon={ pencil }
					label={ __( 'Edit entry', 'gaffr' ) }
					aria-describedby={ id }
					className="gaffr-liveblog__edit"
					onClick={ () => {
						onEdit();
						setDraft( pick( entry ) );
					} }
				/>
				<Button
					size="small"
					icon={ entry.pinned ? starFilled : starEmpty }
					label={ __( 'Pin as key event', 'gaffr' ) }
					aria-pressed={ entry.pinned }
					aria-describedby={ id }
					onClick={ () =>
						onSave( { pinned: ! entry.pinned } ).catch(
							( failure ) => setError( failure.message )
						)
					}
				/>
				<Button
					size="small"
					icon={ trash }
					label={ __( 'Delete entry', 'gaffr' ) }
					aria-describedby={ id }
					onClick={ onDelete }
				/>
			</div>
			{ error && (
				<Notice status="error" onRemove={ () => setError( '' ) }>
					{ error }
				</Notice>
			) }
		</li>
	);
}
