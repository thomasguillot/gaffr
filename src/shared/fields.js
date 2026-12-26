import {
	MediaUpload,
	MediaUploadCheck,
	RichText,
} from '@wordpress/block-editor';
import { Button } from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { chevronDown, chevronUp, closeSmall, plus } from '@wordpress/icons';

/**
 * A plain-text field edited where it is shown.
 *
 * @param {Object} props
 * @param {string} props.label       Accessible name.
 * @param {string} props.placeholder Placeholder. The label by default.
 */
export function Text( { label, placeholder = label, ...props } ) {
	const id = useInstanceId( Text, 'gaffr-text' );
	return (
		<RichText
			identifier={ id }
			tagName="span"
			allowedFormats={ [] }
			withoutInteractiveFormatting
			disableLineBreaks
			aria-label={ label }
			placeholder={ placeholder }
			{ ...props }
		/>
	);
}

/**
 * An image picked from the media library.
 *
 * @param {Object}  props
 * @param {Object}  props.value     Image: id, url and alt.
 * @param {Object}  props.onChange  Called with the image, or an empty object.
 * @param {string}  props.className Class of the image.
 * @param {string}  props.label     What the image is, for the button.
 * @param {boolean} props.isActive  Whether to show the buttons.
 */
export function ImageField( { value, onChange, className, label, isActive } ) {
	return (
		<>
			{ value?.url && (
				<img className={ className } src={ value.url } alt="" />
			) }
			{ isActive && (
				<span className="gaffr-field__image-actions">
					<MediaUploadCheck>
						<MediaUpload
							allowedTypes={ [ 'image' ] }
							value={ value?.id }
							onSelect={ ( media ) =>
								onChange( {
									id: media.id,
									url: media.sizes?.medium?.url ?? media.url,
									alt: media.alt ?? '',
								} )
							}
							render={ ( { open } ) => (
								<Button
									size="small"
									variant="secondary"
									onClick={ open }
									aria-label={ sprintf(
										/* translators: %s: what the image is, such as "Home crest". */
										__( 'Choose image: %s', 'gaffr' ),
										label
									) }
								>
									{ value?.url
										? __( 'Replace', 'gaffr' )
										: label }
								</Button>
							) }
						/>
					</MediaUploadCheck>
					{ value?.url && (
						<Button
							size="small"
							icon={ closeSmall }
							label={ sprintf(
								/* translators: %s: what the image is, such as "Home crest". */
								__( 'Remove image: %s', 'gaffr' ),
								label
							) }
							onClick={ () => onChange( {} ) }
						/>
					) }
				</span>
			) }
		</>
	);
}

/**
 * A list of rows that can be added, moved and removed.
 *
 * @param {Object}   props
 * @param {Object[]} props.rows         Rows.
 * @param {Object}   props.onChange     Called with the new rows.
 * @param {Object}   props.children     Function that renders a row from the row, a
 *                                      function that changes it, and its index.
 * @param {Object}   props.newRow       Row added by the button.
 * @param {string}   props.addLabel     Label of the button that adds a row.
 * @param {boolean}  props.isActive     Whether to show the buttons.
 * @param {string}   props.as           Tag name of the list.
 * @param {string}   props.itemAs       Tag name of a row.
 * @param {string}   props.actionsAs    Tag name around a row's buttons.
 * @param {string}   props.className    Class of the list.
 * @param {Object}   props.itemProps    Function that returns props for a row.
 * @param {boolean}  props.hasAddButton Whether to show the button that adds a row.
 * @param {Object}   props.fallbackRef  Ref to focus when no row is left and there
 *                                      is no such button. Optional.
 * @param {string}   props.disabledBy   ID of the text that says why the rows cannot
 *                                      be changed now. Empty when they can.
 */
export function Rows( {
	rows,
	onChange,
	children,
	newRow = {},
	addLabel,
	isActive,
	as: List = 'ul',
	itemAs: Item = 'li',
	actionsAs: Actions = 'span',
	className,
	itemProps = () => ( {} ),
	hasAddButton = true,
	fallbackRef,
	disabledBy = '',
} ) {
	const listRef = useRef();
	const addRef = useRef();
	const [ focus, setFocus ] = useState( null );

	useEffect( () => {
		if ( ! focus ) {
			return;
		}
		const row = listRef.current?.children[ focus.index ];
		const target =
			row?.querySelector( focus.selector ) ??
			addRef.current ??
			fallbackRef?.current;
		target?.focus();
		setFocus( null );
	}, [ focus, fallbackRef ] );

	const update = ( index, changes ) =>
		onChange(
			rows.map( ( row, current ) =>
				current === index ? { ...row, ...changes } : row
			)
		);
	const remove = ( index ) => {
		onChange( rows.filter( ( row, current ) => current !== index ) );
		setFocus( {
			index: Math.min( index, rows.length - 2 ),
			selector: '.gaffr-rows__remove',
		} );
	};
	const move = ( index, offset ) => {
		const next = [ ...rows ];
		next.splice( index + offset, 0, ...next.splice( index, 1 ) );
		onChange( next );
		setFocus( {
			index: index + offset,
			selector:
				offset < 0
					? '.gaffr-rows__up:not(:disabled)'
					: '.gaffr-rows__down:not(:disabled)',
		} );
	};

	return (
		<>
			<List className={ className } ref={ listRef }>
				{ rows.map( ( row, index ) => (
					<Item key={ index } { ...itemProps( row, index ) }>
						{ children(
							row,
							( changes ) => update( index, changes ),
							index
						) }
						{ isActive && ! disabledBy && (
							<Actions className="gaffr-rows__actions">
								<Button
									className="gaffr-rows__up"
									size="small"
									icon={ chevronUp }
									label={ sprintf(
										/* translators: %d: row number. */
										__( 'Move row %d up', 'gaffr' ),
										index + 1
									) }
									disabled={ index === 0 }
									accessibleWhenDisabled
									onClick={ () => move( index, -1 ) }
								/>
								<Button
									className="gaffr-rows__down"
									size="small"
									icon={ chevronDown }
									label={ sprintf(
										/* translators: %d: row number. */
										__( 'Move row %d down', 'gaffr' ),
										index + 1
									) }
									disabled={ index === rows.length - 1 }
									accessibleWhenDisabled
									onClick={ () => move( index, 1 ) }
								/>
								<Button
									className="gaffr-rows__remove"
									size="small"
									icon={ closeSmall }
									label={ sprintf(
										/* translators: %d: row number. */
										__( 'Remove row %d', 'gaffr' ),
										index + 1
									) }
									onClick={ () => remove( index ) }
								/>
							</Actions>
						) }
					</Item>
				) ) }
			</List>
			{ isActive && hasAddButton && (
				<Button
					ref={ addRef }
					className="gaffr-rows__add"
					size="compact"
					variant="secondary"
					icon={ plus }
					disabled={ !! disabledBy }
					accessibleWhenDisabled
					aria-describedby={ disabledBy || undefined }
					onClick={ () => {
						onChange( [ ...rows, newRow ] );
						setFocus( {
							index: rows.length,
							selector: '[contenteditable], select, input',
						} );
					} }
				>
					{ addLabel }
				</Button>
			) }
		</>
	);
}

/**
 * A small select shown inside a row.
 *
 * @param {Object}     props
 * @param {string}     props.label    Accessible name.
 * @param {string}     props.value    Value.
 * @param {string[][]} props.options  Pairs of value and label.
 * @param {Object}     props.onChange Called with the new value.
 */
export function RowSelect( { label, value, options, onChange } ) {
	return (
		<select
			className="gaffr-ui gaffr-field__select"
			aria-label={ label }
			value={ value }
			onChange={ ( event ) => onChange( event.target.value ) }
		>
			{ options.map( ( [ key, text ] ) => (
				<option key={ key } value={ key }>
					{ text }
				</option>
			) ) }
		</select>
	);
}
