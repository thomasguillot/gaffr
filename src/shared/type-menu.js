import { DropdownMenu, ToolbarDropdownMenu } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { getKindIcon, getKindLabel } from './kinds';
import { getOfferedKinds } from './sports';

const getControls = ( { value, onChange, labels, sport } ) => {
	const getControl = ( slug, title ) => ( {
		title,
		icon: getKindIcon( slug ),
		role: 'menuitemradio',
		isActive: slug === value,
		onClick: () => onChange( slug ),
	} );
	return [
		[ getControl( '', __( 'None', 'gaffr' ) ) ],
		getOfferedKinds( labels, value, sport ).map( ( { slug } ) =>
			getControl( slug, getKindLabel( slug, labels ) )
		),
	];
};

/**
 * Changes the type of an event, in the block toolbar.
 *
 * @param {Object}   props
 * @param {string}   props.value    Kind slug, or an empty string.
 * @param {Function} props.onChange Called with the new slug.
 * @param {Object}   props.labels   Replacement labels, keyed by slug.
 * @param {string}   props.sport    Slug of the sport.
 */
export function TypeMenu( { value, onChange, labels, sport, ...props } ) {
	return (
		<ToolbarDropdownMenu
			icon={ getKindIcon( value ) }
			label={ __( 'Change type', 'gaffr' ) }
			controls={ getControls( { value, onChange, labels, sport } ) }
			{ ...props }
		/>
	);
}

/**
 * The same menu for use outside a toolbar, with the type as its text.
 *
 * @param {Object}   props
 * @param {string}   props.value    Kind slug, or an empty string.
 * @param {Function} props.onChange Called with the new slug.
 * @param {Object}   props.labels   Replacement labels, keyed by slug.
 * @param {string}   props.sport    Slug of the sport.
 */
export function TypeDropdown( { value, onChange, labels, sport, ...props } ) {
	return (
		<DropdownMenu
			icon={ getKindIcon( value ) }
			text={ getKindLabel( value, labels ) || __( 'Type', 'gaffr' ) }
			label={ __( 'Change type', 'gaffr' ) }
			controls={ getControls( { value, onChange, labels, sport } ) }
			toggleProps={ { __next40pxDefaultSize: true, showTooltip: false } }
			{ ...props }
		/>
	);
}
