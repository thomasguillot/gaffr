import {
	MediaUpload,
	MediaUploadCheck,
	RichText,
} from '@wordpress/block-editor';
import { Button, SelectControl, TextControl } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useRef } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { displayShortcut, isKeyboardEvent } from '@wordpress/keycodes';

import { getKindLabel, getOfferedKinds } from '../shared/kinds';

const FORMATS = [ 'core/bold', 'core/italic', 'core/link' ];

/**
 * The fields of an entry, for the composer and for editing in place.
 *
 * @param {Object}   props
 * @param {Object}   props.value       Entry: minute, kind, content, image, imageUrl and imageAlt.
 * @param {Function} props.onChange    Called with the changed fields.
 * @param {Function} props.onSubmit    Called to publish or save.
 * @param {Function} props.onCancel    Called on Escape. Optional.
 * @param {string}   props.submitLabel Submit button label.
 * @param {string}   props.label       Accessible name of the form.
 * @param {boolean}  props.isBusy      Whether a request is running.
 * @param {Object}   props.labels      Replacement kind labels.
 * @param {Object}   props.contentRef  Ref for the text field.
 * @param {Object}   props.children    Extra buttons.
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
	contentRef,
	children,
} ) {
	const id = useInstanceId( EntryForm, 'gaffr-entry-form' );

	// The entry is not part of the post, so the editor's undo does not cover it.
	const history = useRef( { past: [], future: [], time: 0 } );

	const onChange = ( changes ) => {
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

	const onSubmit = () => {
		history.current = { past: [], future: [], time: 0 };
		onFormSubmit();
	};

	const onKeyDown = ( event ) => {
		// React also sends keys pressed in popovers, such as the link one.
		if ( ! event.currentTarget.contains( event.target ) ) {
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
			className="gaffr-ui gaffr-entry-form"
			role="group"
			aria-label={ label }
			onKeyDownCapture={ onKeyDown }
		>
			<div className="gaffr-entry-form__row">
				<TextControl
					__next40pxDefaultSize
					className="gaffr-entry-form__minute"
					label={ __( 'Minute or time', 'gaffr' ) }
					placeholder={ __( '70’', 'gaffr' ) }
					maxLength={ 20 }
					value={ value.minute }
					onChange={ ( minute ) => onChange( { minute } ) }
				/>
				<SelectControl
					__next40pxDefaultSize
					className="gaffr-entry-form__kind"
					label={ __( 'Kind', 'gaffr' ) }
					value={ value.kind }
					options={ [
						{ value: '', label: __( 'None', 'gaffr' ) },
						...getOfferedKinds( labels, value.kind ).map(
							( { slug } ) => ( {
								value: slug,
								label: getKindLabel( slug, labels ),
							} )
						),
					] }
					onChange={ ( kind ) => onChange( { kind } ) }
				/>
			</div>
			<div className="gaffr-entry-form__content">
				<RichText
					ref={ contentRef }
					identifier={ id }
					tagName="div"
					className="gaffr-entry-form__text"
					aria-label={ __( 'Entry text', 'gaffr' ) }
					placeholder={ __( 'What just happened?', 'gaffr' ) }
					allowedFormats={ FORMATS }
					value={ value.content }
					onChange={ ( content ) => onChange( { content } ) }
				/>
			</div>
			{ value.imageUrl && (
				<img
					className="gaffr-entry-form__image"
					src={ value.imageUrl }
					alt={ value.imageAlt }
				/>
			) }
			<div className="gaffr-entry-form__actions">
				<Button
					__next40pxDefaultSize
					variant="primary"
					isBusy={ isBusy }
					disabled={ isBusy }
					accessibleWhenDisabled
					onClick={ onSubmit }
					aria-keyshortcuts="Meta+Enter Control+Enter"
				>
					{ submitLabel }
				</Button>
				{ children }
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
						render={ ( { open } ) => (
							<Button
								__next40pxDefaultSize
								variant="tertiary"
								onClick={ open }
							>
								{ value.image
									? __( 'Replace Image', 'gaffr' )
									: __( 'Add Image', 'gaffr' ) }
							</Button>
						) }
					/>
				</MediaUploadCheck>
				{ !! value.image && (
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ () =>
							onChange( { image: 0, imageUrl: '', imageAlt: '' } )
						}
					>
						{ __( 'Remove Image', 'gaffr' ) }
					</Button>
				) }
				<span className="gaffr-entry-form__hint">
					{ sprintf(
						/* translators: %s: keyboard shortcut. */
						__( '%s also works', 'gaffr' ),
						displayShortcut.primary( 'Enter' )
					) }
				</span>
			</div>
		</div>
	);
}
