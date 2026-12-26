import { __ } from '@wordpress/i18n';
import { Path, SVG } from '@wordpress/primitives';

/**
 * Get the zones of a new table.
 *
 * @return {Object[]} Slug and label of each zone.
 */
export const getDefaultZones = () => [
	{ slug: 'zone-1', label: __( 'Promotion', 'gaffr' ) },
	{ slug: 'zone-2', label: __( 'Promotion playoff', 'gaffr' ) },
	{ slug: 'zone-3', label: __( 'Relegation', 'gaffr' ) },
	{ slug: 'zone-4', label: '' },
];

const SHAPES = [
	'M9.5 5h5v14h-5zM11 6.5v11h2v-11z',
	'M9.5 5h5v14h-5z',
	'M9.5 5h2v14h-2zM12.5 5h2v14h-2z',
	'M9.5 5h5v4h-5zM9.5 10h5v4h-5zM9.5 15h5v4h-5z',
	'M9.5 5h5v2h-5zM9.5 9h5v2h-5zM9.5 13h5v2h-5zM9.5 17h5v2h-5z',
];

/**
 * Draw a zone's marker, as in the table.
 *
 * @param {number} number Number of the zone, from 1. 0 for no zone.
 * @param {string} color  Color of the marker.
 * @return {Element} Icon.
 */
export const getZoneIcon = ( number, color ) => (
	<SVG
		viewBox="0 0 24 24"
		xmlns="http://www.w3.org/2000/svg"
		style={ { fill: color } }
	>
		<Path fillRule="evenodd" clipRule="evenodd" d={ SHAPES[ number ] } />
	</SVG>
);
