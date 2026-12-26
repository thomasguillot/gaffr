import { __ } from '@wordpress/i18n';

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

/**
 * Keep the zones a new block came with, when a theme or a pattern named them.
 *
 * @param {Object[]} zones Zones of the block.
 * @return {Object[]} Slug and label of each zone.
 */
export const getNamedZones = ( zones = [] ) =>
	zones.some( ( { label } ) => label ) ? zones : getDefaultZones();
