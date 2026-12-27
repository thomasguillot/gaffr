import { __, _x } from '@wordpress/i18n';

import { getSport } from '../shared/sports';

/**
 * Get the columns after the team, each with its key, heading and full name.
 *
 * Mirrors gaffr_get_standings_columns() in includes/blocks/standings.php.
 *
 * @return {string[][]} Columns.
 */
export const getSoccerColumns = () => [
	[ 'played', _x( 'P', 'played', 'gaffr' ), __( 'Played', 'gaffr' ) ],
	[ 'won', _x( 'W', 'won', 'gaffr' ), __( 'Won', 'gaffr' ) ],
	[ 'drawn', _x( 'D', 'drawn', 'gaffr' ), __( 'Drawn', 'gaffr' ) ],
	[ 'lost', _x( 'L', 'lost', 'gaffr' ), __( 'Lost', 'gaffr' ) ],
	[ 'for', _x( 'F', 'goals for', 'gaffr' ), __( 'Goals for', 'gaffr' ) ],
	[
		'against',
		_x( 'A', 'goals against', 'gaffr' ),
		__( 'Goals against', 'gaffr' ),
	],
	[
		'difference',
		_x( 'GD', 'goal difference', 'gaffr' ),
		__( 'Goal difference', 'gaffr' ),
	],
	[ 'points', _x( 'Pts', 'points', 'gaffr' ), __( 'Points', 'gaffr' ) ],
];

/**
 * Get the class of a column. One that a sport adds has a prefix.
 *
 * Mirrors gaffr_get_column_class() in includes/blocks/standings.php.
 *
 * @param {string} key Column key.
 * @return {string} Class.
 */
export function getColumnClass( key ) {
	const isOwn =
		key === 'form' ||
		key === 'goals' ||
		getSoccerColumns().some( ( [ own ] ) => own === key );
	return ( isOwn ? 'gaffr-standings__' : 'gaffr-standings__column--' ) + key;
}

/**
 * Get the columns of a table for a sport.
 *
 * @param {string} slug Slug of the sport.
 * @return {string[][]} Columns, as above.
 */
export function getColumns( slug ) {
	const columns = getSport( slug )?.columns;
	return columns?.length ? columns : getSoccerColumns();
}
