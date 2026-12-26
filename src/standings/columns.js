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
 * Get the columns of a table for a sport.
 *
 * @param {string} slug Slug of the sport.
 * @return {string[][]} Columns, as above.
 */
export function getColumns( slug ) {
	const columns = getSport( slug )?.columns;
	return columns?.length ? columns : getSoccerColumns();
}
