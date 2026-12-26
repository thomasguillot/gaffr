import { speak } from '@wordpress/a11y';
import { BlockControls } from '@wordpress/block-editor';
import { ToolbarDropdownMenu } from '@wordpress/components';
import { decodeEntities } from '@wordpress/html-entities';
import { __, sprintf } from '@wordpress/i18n';
import {
	chevronDown,
	chevronUp,
	shuffle,
	starEmpty,
	starFilled,
	table,
	tableRowAfter,
	tableRowBefore,
	tableRowDelete,
} from '@wordpress/icons';

import { deleteRow, insertRow, moveRow } from './rows';
import { sortRows } from './sort';
import { getZoneIcon } from './zone-icon';

/**
 * Marks the zone of a team.
 *
 * @param {Object}   props
 * @param {string}   props.value    Slug of the zone.
 * @param {Object[]} props.zones    Zones: slug and label.
 * @param {string[]} props.colors   Color of each zone.
 * @param {Function} props.onChange Called with the new slug.
 */
export function ZoneMenu( { value, zones, colors, onChange } ) {
	const named = zones.filter( ( { label } ) => label );
	if ( ! named.length ) {
		return null;
	}
	const getIcon = ( zone ) => {
		const index = zones.indexOf( zone );
		return getZoneIcon( index + 1, colors[ index ] );
	};
	const current = named.find( ( { slug } ) => slug === value );
	const getControl = ( slug, title, icon ) => ( {
		title,
		icon,
		role: 'menuitemradio',
		isActive: slug === ( current?.slug ?? '' ),
		onClick: () => onChange( slug ),
	} );
	return (
		<BlockControls group="block">
			<ToolbarDropdownMenu
				icon={ getIcon( current ) }
				label={ __( 'Change zone', 'gaffr' ) }
				controls={ [
					getControl( '', __( 'None', 'gaffr' ), getIcon() ),
					...named.map( ( zone ) =>
						getControl(
							zone.slug,
							decodeEntities( zone.label ),
							getIcon( zone )
						)
					),
				] }
			/>
		</BlockControls>
	);
}

/**
 * Adds, moves, marks and deletes teams.
 *
 * @param {Object}      props
 * @param {Object[]}    props.rows        Rows of the table.
 * @param {number|null} props.index       Row to act on.
 * @param {Function}    props.onChange    Called with the new rows.
 * @param {Function}    props.onFocusRow  Moves focus to a row.
 * @param {Function}    props.onSelectRow Changes the row to act on.
 */
export function TableMenu( {
	rows,
	index,
	onChange,
	onFocusRow,
	onSelectRow,
} ) {
	const row = rows[ index ];
	const insert = ( position ) => {
		onChange( insertRow( rows, position ) );
		onFocusRow( position );
	};
	const move = ( position ) => {
		onChange( moveRow( rows, index, position ) );
		onSelectRow( position );
		speak(
			sprintf(
				/* translators: %d: position in the table. */
				__( 'Team moved to position %d.', 'gaffr' ),
				position + 1
			)
		);
	};
	return (
		<BlockControls group="other">
			<ToolbarDropdownMenu
				icon={ table }
				label={ __( 'Edit table', 'gaffr' ) }
				controls={ [
					[
						{
							icon: tableRowBefore,
							title: __( 'Insert team before', 'gaffr' ),
							isDisabled: ! row,
							onClick: () => insert( index ),
						},
						{
							icon: tableRowAfter,
							title: __( 'Insert team after', 'gaffr' ),
							isDisabled: ! row,
							onClick: () => insert( index + 1 ),
						},
						{
							icon: tableRowDelete,
							title: __( 'Delete team', 'gaffr' ),
							isDisabled: ! row,
							onClick: () => {
								onChange( deleteRow( rows, index ) );
								onFocusRow(
									Math.min( index, rows.length - 2 )
								);
								speak( __( 'Team deleted.', 'gaffr' ) );
							},
						},
					],
					[
						{
							icon: chevronUp,
							title: __( 'Move up', 'gaffr' ),
							isDisabled: ! row || index === 0,
							onClick: () => move( index - 1 ),
						},
						{
							icon: chevronDown,
							title: __( 'Move down', 'gaffr' ),
							isDisabled: ! row || index === rows.length - 1,
							onClick: () => move( index + 1 ),
						},
						{
							icon: shuffle,
							title: __( 'Sort by points', 'gaffr' ),
							isDisabled: rows.length < 2,
							onClick: () => {
								const sorted = sortRows( rows );
								onChange( sorted );
								if ( row ) {
									onSelectRow( sorted.indexOf( row ) );
								}
								speak(
									__( 'Table sorted by points.', 'gaffr' )
								);
							},
						},
					],
					[
						{
							icon: row?.highlight ? starFilled : starEmpty,
							title: row?.highlight
								? __( 'Remove highlight', 'gaffr' )
								: __( 'Highlight team', 'gaffr' ),
							isDisabled: ! row,
							onClick: () =>
								onChange(
									rows.map( ( item ) =>
										item === row
											? {
													...item,
													highlight: ! item.highlight,
												}
											: item
									)
								),
						},
					],
				] }
			/>
		</BlockControls>
	);
}
