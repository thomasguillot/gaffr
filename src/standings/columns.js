import { __, _x } from '@wordpress/i18n';

export const COLUMN_KEYS = [
	'played',
	'won',
	'drawn',
	'lost',
	'goals',
	'difference',
	'points',
];

/**
 * Get the columns after the team, each with its key, heading and full name.
 *
 * Mirrors gaffr_get_standings_columns() in includes/blocks/standings.php.
 *
 * @return {string[][]} Columns, in the order of `COLUMN_KEYS`.
 */
export const getColumns = () => [
	[ 'played', _x( 'P', 'played', 'gaffr' ), __( 'Played', 'gaffr' ) ],
	[ 'won', _x( 'W', 'won', 'gaffr' ), __( 'Won', 'gaffr' ) ],
	[ 'drawn', _x( 'D', 'drawn', 'gaffr' ), __( 'Drawn', 'gaffr' ) ],
	[ 'lost', _x( 'L', 'lost', 'gaffr' ), __( 'Lost', 'gaffr' ) ],
	[
		'goals',
		_x( 'G', 'goals', 'gaffr' ),
		__( 'Goals for and against', 'gaffr' ),
	],
	[
		'difference',
		_x( 'GD', 'goal difference', 'gaffr' ),
		__( 'Goal difference', 'gaffr' ),
	],
	[ 'points', _x( 'Pts', 'points', 'gaffr' ), __( 'Points', 'gaffr' ) ],
];
