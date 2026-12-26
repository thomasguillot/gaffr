import { __, _x } from '@wordpress/i18n';

/**
 * Get the default letter and name of each result.
 *
 * Mirrors gaffr_get_results() in includes/helpers.php.
 *
 * @return {Object} Pairs of letter and name, keyed by result.
 */
export const getResults = () => ( {
	win: [ _x( 'W', 'win', 'gaffr' ), __( 'Win', 'gaffr' ) ],
	draw: [ _x( 'D', 'draw', 'gaffr' ), __( 'Draw', 'gaffr' ) ],
	loss: [ _x( 'L', 'loss', 'gaffr' ), __( 'Loss', 'gaffr' ) ],
} );
