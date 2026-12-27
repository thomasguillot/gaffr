import { speak } from '@wordpress/a11y';
import {
	BlockIcon,
	store as blockEditorStore,
	useBlockEditingMode,
	useBlockProps,
} from '@wordpress/block-editor';
import { Button, Placeholder, TextControl } from '@wordpress/components';
import { useEvent, useMergeRefs, useRefEffect } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { dateI18n, getSettings } from '@wordpress/date';
import { placeCaretAtHorizontalEdge } from '@wordpress/dom';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';

import { getColumnClass, getColumns } from './columns';
import { getGoalDifference } from './difference';
import { fillRows, hasTeams, htmlToText, readTable } from './paste';
import {
	changePlayed,
	getMovementLabel,
	getMovements,
	readMovement,
	toMovementText,
} from './movement';
import { getRoomClasses, getTextSizes } from './room';
import { createRows, insertRow } from './rows';
import {
	getForm,
	getFormColumn,
	getFormHint,
	readForm,
	toLetters,
} from './form';
import FollowingTable, { SourceSettings } from './follow';
import Settings from './settings';
import { TableMenu, ZoneMenu } from './toolbar';
import changeRows from './updated';
import { getNamedZones } from './zones';
import { standingsIcon } from '../shared/icons';
import ImageToolbar from '../shared/image-toolbar';
import Result from '../shared/result';
import { getResults } from '../shared/results';
import { Text } from '../shared/text';
import useActiveCell from '../shared/use-active-cell';
import useFocusAfterRender from '../shared/use-focus-after-render';
import useTabWithin from '../shared/use-tab-within';

const HEADINGS = -1;
const PASTE_NOTICE = 'gaffr-paste';

function readCell( element ) {
	const [ row, column ] = element.dataset?.gaffrCell?.split( '.' ) ?? [];
	return column ? { row: Number( row ), column } : null;
}

function NewTable( { onCreate } ) {
	const [ count, setCount ] = useState( '8' );
	return (
		<Placeholder
			icon={ <BlockIcon icon={ standingsIcon } /> }
			label={ __( 'Standings', 'gaffr' ) }
			instructions={ __(
				'Create a league table, or paste one from a spreadsheet.',
				'gaffr'
			) }
		>
			<form
				className="gaffr-standings__new"
				onSubmit={ ( event ) => {
					event.preventDefault();
					onCreate( parseInt( count, 10 ) || 8 );
				} }
			>
				<TextControl
					__next40pxDefaultSize
					type="number"
					label={ __( 'Number of teams', 'gaffr' ) }
					value={ count }
					onChange={ setCount }
					min="1"
					max="100"
				/>
				<Button __next40pxDefaultSize variant="primary" type="submit">
					{ __( 'Create Table', 'gaffr' ) }
				</Button>
			</form>
		</Placeholder>
	);
}

/**
 * The last results of a team: letters to type in, shown as on the page.
 *
 * @param {Object}   props
 * @param {string}   props.value     Saved letters.
 * @param {Function} props.onChange  Called with the new ones.
 * @param {boolean}  props.isPreview Whether nothing can be typed.
 */
function FormCell( { value, onChange, isPreview, ...props } ) {
	const { createNotice } = useDispatch( noticesStore );
	// What is typed stays as it is until the field is left, with spaces and more than
	// five letters. Undo replaces it.
	const [ typed, setTyped ] = useState( null );
	const isTyped =
		typed !== null && readForm( typed ).form === ( value || '' );
	const results = getForm( value );
	const letters = getResults();
	return (
		<td className="gaffr-standings__form">
			{ results.length > 0 && (
				<span className="gaffr-standings__results" aria-hidden="true">
					{ results.map( ( result, index ) => (
						<Result
							key={ index }
							result={ result }
							letter={ letters[ result ][ 0 ] }
						/>
					) ) }
				</span>
			) }
			{ isPreview && ! results.length && '–' }
			{ ! isPreview && (
				<Text
					{ ...props }
					value={ isTyped ? typed : toLetters( value ) }
					onBlur={ () => setTyped( null ) }
					placeholder="–"
					onChange={ ( next ) => {
						const { form, isClear } = readForm( next );
						setTyped( next );
						if ( form !== ( value || '' ) ) {
							onChange( form );
						}
						if ( ! isClear ) {
							createNotice( 'info', getFormHint(), {
								id: 'gaffr-form',
								type: 'snackbar',
							} );
						}
					} }
				/>
			) }
		</td>
	);
}

/**
 * When the table last changed, as gaffr_render_standings_updated() prints it.
 *
 * @param {Object} props
 * @param {number} props.time Unix timestamp.
 */
function Updated( { time } ) {
	const { formats } = getSettings();
	const date = new Date( time * 1000 );
	return (
		<figcaption className="gaffr-standings__updated wp-element-caption">
			{ sprintf(
				/* translators: %s: date and time. */
				__( 'Last updated %s', 'gaffr' ),
				sprintf(
					/* translators: 1: date, 2: time. */
					__( '%1$s at %2$s', 'gaffr' ),
					dateI18n( formats.date, date ),
					dateI18n( formats.time, date )
				)
			) }
		</figcaption>
	);
}

/**
 * How a team has moved: worked out, or typed over it.
 *
 * @param {Object}   props
 * @param {string}   props.value     Saved movement.
 * @param {Function} props.onChange  Called with the new one.
 * @param {?Object}  props.movement  What the page shows. See getMovements().
 * @param {string}   props.automatic The movement without the one that was typed.
 * @param {boolean}  props.isPreview Whether nothing can be typed.
 */
function Movement( {
	value,
	onChange,
	movement,
	automatic,
	isPreview,
	...props
} ) {
	const { createNotice } = useDispatch( noticesStore );
	// What is typed stays as it is until the field is left. Undo replaces it.
	const [ typed, setTyped ] = useState( null );
	const isTyped =
		typed !== null && readMovement( typed ).movement === ( value || '' );
	const { direction } = movement ?? {};
	return (
		<span
			className={
				'gaffr-standings__movement' +
				( direction ? ' gaffr-standings__movement--' + direction : '' )
			}
		>
			{ movement && (
				<>
					<span
						className="gaffr-standings__movement-icon"
						dangerouslySetInnerHTML={ {
							__html: window.gaffrEditor?.movements?.[
								direction
							],
						} }
					/>
					<span className="gaffr-visually-hidden">
						{ getMovementLabel( movement ) }
					</span>
				</>
			) }
			{ ! isPreview && (
				<Text
					{ ...props }
					label={ __( 'Movement', 'gaffr' ) }
					value={
						isTyped ? typed : toMovementText( value && movement )
					}
					placeholder={ automatic || '–' }
					onBlur={ () => setTyped( null ) }
					onChange={ ( next ) => {
						const read = readMovement( next );
						setTyped( next );
						if ( read.movement !== ( value || '' ) ) {
							onChange( read.movement );
						}
						if ( ! read.isClear ) {
							createNotice(
								'info',
								__(
									'Type +2, −1 or 0. Empty the field to go back to automatic.',
									'gaffr'
								),
								{ id: 'gaffr-movement', type: 'snackbar' }
							);
						}
					} }
				/>
			) }
		</span>
	);
}

function TeamRow( {
	row,
	index,
	columns,
	classes,
	detail,
	zone,
	movement,
	isPreview,
	update,
	...props
} ) {
	const getProps = ( key ) => ( {
		identifier: `rows.${ index }.${ key }`,
		'data-gaffr-cell': `${ index }.${ key }`,
		value: row[ key ] ?? '',
		onChange: ( value ) => update( { [ key ]: value } ),
	} );
	return (
		<tr
			{ ...props }
			onClick={ ( event ) => {
				if ( ! event.target.closest( '[data-gaffr-cell]' ) ) {
					const fields = '[data-gaffr-cell]';
					const field =
						event.target
							.closest( 'td, th' )
							?.querySelector( fields ) ??
						event.currentTarget.querySelector( fields );
					if ( field ) {
						placeCaretAtHorizontalEdge( field, true );
					}
				}
			} }
			className={ [
				'gaffr-standings__row',
				zone && 'gaffr-standings__row--zone-' + zone.number,
				row.highlight && 'is-highlighted',
			]
				.filter( Boolean )
				.join( ' ' ) }
		>
			<td className="gaffr-standings__position">
				{ index + 1 }
				{ movement && (
					<Movement
						{ ...getProps( 'movement' ) }
						{ ...movement }
						isPreview={ isPreview }
					/>
				) }
			</td>
			<th scope="row" className="gaffr-standings__team">
				<span className="gaffr-standings__team-inner">
					{ row.crest?.url && (
						<img
							className="gaffr-standings__crest"
							src={ row.crest.url }
							alt=""
						/>
					) }
					<span>
						<Text
							{ ...getProps( 'team' ) }
							label={ __( 'Team', 'gaffr' ) }
						/>
						{ detail?.text && (
							<span
								className={
									'gaffr-standings__detail gaffr-standings__detail--' +
									detail.width
								}
							>
								{ detail.text }
							</span>
						) }
					</span>
				</span>
				{ zone && (
					<span className="gaffr-visually-hidden">
						{ ', ' + zone.label }
					</span>
				) }
			</th>
			{ columns.map( ( [ key, , full ] ) => {
				if ( key === 'form' ) {
					return (
						<FormCell
							key={ key }
							{ ...getProps( key ) }
							label={ full }
							isPreview={ isPreview }
						/>
					);
				}
				const empty =
					( key === 'difference' && getGoalDifference( row ) ) || '–';
				return (
					<td
						key={ key }
						className={ getColumnClass( key ) + classes[ key ] }
					>
						<Text
							{ ...getProps( key ) }
							value={ row[ key ] || ( isPreview ? empty : '' ) }
							label={ full }
							placeholder={ empty }
						/>
					</td>
				);
			} ) }
		</tr>
	);
}

export default function Edit( props ) {
	return props.attributes.source === 'competition' ? (
		<FollowingTable { ...props } />
	) : (
		<TypedTable { ...props } />
	);
}

function TypedTable( { attributes, setAttributes, isSelected } ) {
	const {
		sport,
		caption,
		rows,
		labels,
		hiddenColumns,
		showForm,
		showMovement,
		updated,
		showUpdated,
		zones,
	} = attributes;
	// Previews leave out placeholders, and the page prints these ones.
	const isPreview = useSelect(
		( select ) => select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);
	const { createNotice, removeNotice } = useDispatch( noticesStore );
	const canEditRows = useBlockEditingMode() === 'default';
	const { activeCell, setActiveCell, getCellProps } =
		useActiveCell( isSelected );
	const activeRow = rows[ activeCell ];
	const [ zoneColors, setZoneColors ] = useState( [] );
	const [ wrapperRef, focusAfterRender ] = useFocusAfterRender();
	// A new table takes the column from what is pasted.
	const allColumns = [
		...getColumns( sport ),
		...( showForm || ! rows.length ? [ getFormColumn() ] : [] ),
	];
	const columns = allColumns.filter(
		( [ key ] ) => ! hiddenColumns.includes( key )
	);

	const sizes = getTextSizes( columns, rows, labels, htmlToText );
	// In a table without room for it, the first text goes under the name.
	const [ detail ] = Object.keys( sizes );
	const {
		columns: classes,
		form: formClass,
		widths,
	} = getRoomClasses(
		columns.filter( ( [ key ] ) => ! ( showForm && key === 'form' ) ),
		{
			movement: showMovement,
			crests: rows.some( ( { crest } ) => crest?.url ),
		},
		sizes
	);

	const playedCell = useRef( {} );
	const movements = showMovement ? getMovements( rows ) : [];
	const automaticMovements = showMovement
		? getMovements( rows.map( ( { movement, ...row } ) => row ) )
		: [];
	const hasMovements = movements.some( Boolean );

	const setRows = ( value ) => setAttributes( changeRows( rows, value ) );
	const updateRow = ( index, changes ) =>
		setAttributes( ( current ) => {
			const change = ( list ) =>
				list.map( ( row, position ) =>
					position === index ? { ...row, ...changes } : row
				);
			if ( ! ( 'played' in changes ) ) {
				return changeRows( current.rows, change( current.rows ) );
			}
			// Between 17 and 18 a cell can say 1. What counts is where it started.
			const { last } = playedCell.current;
			const from =
				playedCell.current.index === index && last === current.rows
					? playedCell.current.from
					: current;
			const next = changePlayed( from, change );
			playedCell.current = { index, from, last: next.rows };
			return {
				...changeRows( current.rows, next.rows ),
				rounds: next.rounds,
			};
		} );
	const setLabel = ( key ) => ( value ) =>
		setAttributes( { labels: { ...labels, [ key ]: value } } );
	const getZone = ( slug ) => {
		const index = zones.findIndex( ( zone ) => zone.slug === slug );
		return zones[ index ]?.label
			? { number: index + 1, label: zones[ index ].label }
			: null;
	};
	const usedZones = zones
		.map( ( { slug } ) => slug )
		.filter( ( slug ) => rows.some( ( row ) => row.zone === slug ) )
		.map( getZone )
		.filter( Boolean );

	// The field for the number of teams is there once the last team is deleted.
	const focusCell = ( cell ) =>
		focusAfterRender( `[data-gaffr-cell="${ cell }"], input` );

	useEffect( () => {
		if ( isSelected ) {
			const style =
				wrapperRef.current.ownerDocument.defaultView.getComputedStyle(
					wrapperRef.current
				);
			setZoneColors(
				[ 1, 2, 3, 4 ].map( ( number ) =>
					style.getPropertyValue( '--_zone-' + number )
				)
			);
		}
	}, [ isSelected, wrapperRef ] );

	const onBeforeInput = useEvent( ( event ) => {
		const cell = readCell( event.target );
		if ( ! cell || event.inputType !== 'insertParagraph' ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const next = cell.row + 1;
		if ( next === rows.length ) {
			if ( ! canEditRows ) {
				return;
			}
			setRows( insertRow( rows, next ) );
		}
		focusCell( `${ next }.${ cell.column }` );
	} );

	const onPaste = useEvent( ( event ) => {
		const cell = readCell( event.target );
		const cells =
			( cell || ! rows.length ) && readTable( event.clipboardData );
		if ( ! cells ) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		const pasted =
			( rows.length > 0 || hasTeams( cells ) ) &&
			changePlayed( attributes, ( current ) => {
				const next = fillRows( current, cells, {
					hiddenColumns,
					labels,
					allColumns,
					withMovement: showMovement || ! rows.length,
					start: Math.max( 0, cell?.row ?? 0 ),
					column: cell?.column,
				} );
				return rows.length && ! canEditRows
					? next?.slice( 0, rows.length )
					: next;
			} );
		if ( ! pasted ) {
			createNotice(
				'warning',
				__(
					'Nothing was pasted, because part of the table is not clear. Give it headings, such as Team, P, W, D, L and Pts, and paste it again. Form can only have results.',
					'gaffr'
				),
				{ id: PASTE_NOTICE, type: 'snackbar', explicitDismiss: true }
			);
			return;
		}
		removeNotice( PASTE_NOTICE );
		const { rows: filled, rounds } = pasted;
		if ( rows.length ) {
			setAttributes( { ...changeRows( rows, filled ), rounds } );
		} else {
			setAttributes( {
				...changeRows( rows, filled ),
				showMovement:
					showMovement || filled.some( ( { movement } ) => movement ),
				showForm: showForm || filled.some( ( { form } ) => form ),
				zones: getNamedZones( zones ),
			} );
			focusCell( '0.team' );
		}
		speak(
			sprintf(
				/* translators: %d: number of teams in the table. */
				_n(
					'Table pasted. It has %d team.',
					'Table pasted. It has %d teams.',
					filled.length,
					'gaffr'
				),
				filled.length
			)
		);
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
	// A narrow table leaves out columns, and shows them all to type in. Only once a click is
	// over: a cell that moves away under the pointer would lose it.
	const [ isOpen, setOpen ] = useState( false );
	useEffect( () => {
		if ( ! isSelected ) {
			setOpen( false );
		}
	}, [ isSelected ] );
	useEffect( () => {
		const { activeElement } = wrapperRef.current.ownerDocument;
		if ( isOpen && readCell( activeElement ) ) {
			activeElement.scrollIntoView( {
				block: 'nearest',
				inline: 'nearest',
			} );
		}
	}, [ isOpen, wrapperRef ] );
	const open = () => setOpen( isSelected );
	const blockProps = useBlockProps( {
		ref,
		className: isOpen ? 'has-all-columns' : undefined,
		onClick: open,
		onKeyUp: open,
	} );

	if ( ! rows.length ) {
		return (
			<div { ...blockProps }>
				{ ! isPreview && (
					<SourceSettings { ...{ attributes, setAttributes } } />
				) }
				<NewTable
					onCreate={ ( count ) => {
						setAttributes( {
							rows: createRows( count ),
							zones: getNamedZones( zones ),
						} );
						focusCell( '0.team' );
					} }
				/>
			</div>
		);
	}

	const getHeadingProps = ( key, heading ) => ( {
		identifier: 'labels.' + key,
		'data-gaffr-cell': `${ HEADINGS }.${ key }`,
		placeholder: heading,
		value: labels[ key ] || ( isPreview ? heading : '' ),
		onChange: setLabel( key ),
	} );

	return (
		<>
			{ canEditRows && activeRow && (
				<ZoneMenu
					value={ activeRow.zone }
					zones={ zones }
					colors={ zoneColors }
					onChange={ ( zone ) => updateRow( activeCell, { zone } ) }
				/>
			) }
			{ canEditRows && (
				<TableMenu
					rows={ rows }
					index={ activeRow ? activeCell : null }
					onChange={ setRows }
					onFocusRow={ ( index ) => focusCell( index + '.team' ) }
					onSelectRow={ setActiveCell }
				/>
			) }
			{ activeRow && (
				<ImageToolbar
					value={ activeRow.crest }
					onChange={ ( crest ) => updateRow( activeCell, { crest } ) }
					addLabel={ __( 'Add crest', 'gaffr' ) }
				/>
			) }
			{ ! isPreview && (
				<SourceSettings { ...{ attributes, setAttributes } } />
			) }
			<Settings
				attributes={ attributes }
				setAttributes={ setAttributes }
				setLabel={ setLabel }
			/>
			<div { ...blockProps }>
				<div className="gaffr-standings__scroll">
					<div
						className="gaffr-standings__caption"
						{ ...getCellProps( 'caption' ) }
					>
						<Text
							identifier="caption"
							label={ __( 'Table title', 'gaffr' ) }
							placeholder={ __( 'Standings', 'gaffr' ) }
							value={
								caption ||
								( isPreview ? __( 'Standings', 'gaffr' ) : '' )
							}
							onChange={ ( value ) =>
								setAttributes( { caption: value } )
							}
						/>
					</div>
					<table
						className={
							'gaffr-standings__table' +
							( showForm ? formClass : '' )
						}
					>
						<thead { ...getCellProps( 'headings' ) }>
							<tr>
								<th
									scope="col"
									className="gaffr-standings__position"
								>
									<span className="gaffr-visually-hidden">
										{ __( 'Position', 'gaffr' ) }
									</span>
								</th>
								<th
									scope="col"
									className="gaffr-standings__team"
								>
									<Text
										{ ...getHeadingProps(
											'team',
											__( 'Team', 'gaffr' )
										) }
										label={ __(
											'Heading for teams',
											'gaffr'
										) }
									/>
								</th>
								{ columns.map( ( [ key, short, full ] ) => (
									<th
										key={ key }
										scope="col"
										className={
											getColumnClass( key ) +
											( classes[ key ] ?? '' )
										}
										role={
											key === 'form'
												? 'columnheader'
												: undefined
										}
									>
										<Text
											{ ...getHeadingProps( key, short ) }
											label={ sprintf(
												/* translators: %s: full name of a column, such as "Played". */
												__( 'Heading: %s', 'gaffr' ),
												full
											) }
										/>
									</th>
								) ) }
							</tr>
						</thead>
						<tbody>
							{ rows.map( ( row, index ) => (
								<TeamRow
									key={ index }
									row={ row }
									index={ index }
									columns={ columns }
									classes={ classes }
									detail={
										widths[ detail ]
											? {
													text: htmlToText(
														row[ detail ]
													),
													width: widths[ detail ],
												}
											: null
									}
									zone={ getZone( row.zone ) }
									movement={
										showMovement &&
										( ! isPreview || hasMovements )
											? {
													movement:
														movements[ index ],
													automatic: toMovementText(
														automaticMovements[
															index
														]
													),
												}
											: null
									}
									isPreview={ isPreview }
									update={ ( changes ) =>
										updateRow( index, changes )
									}
									{ ...getCellProps( index ) }
								/>
							) ) }
						</tbody>
					</table>
				</div>
				{ usedZones.length > 0 && (
					<ul className="gaffr-standings__legend">
						{ usedZones.map( ( { number, label } ) => (
							<li
								key={ number }
								className={
									'gaffr-standings__zone gaffr-standings__zone--' +
									number
								}
							>
								{ label }
							</li>
						) ) }
					</ul>
				) }
				{ showUpdated && !! updated && <Updated time={ updated } /> }
			</div>
		</>
	);
}
