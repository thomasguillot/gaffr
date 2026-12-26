import { __, _x, sprintf } from '@wordpress/i18n';

import { getResults } from '../shared/results';

const LIMIT = 5;

// Saved in the same letters in any language.
const RESULTS = { W: 'win', D: 'draw', L: 'loss' };

/**
 * Get the column with the last results, which a table has once it is turned on.
 *
 * Mirrored in includes/blocks/standings.php.
 *
 * @return {string[]} Key, heading and full name.
 */
export const getFormColumn = () => [
	'form',
	_x( 'Form', 'last results', 'gaffr' ),
	_x( 'Form', 'last results', 'gaffr' ),
];

/**
 * Get the results of a team.
 *
 * @param {string} form Saved letters, oldest first.
 * @return {string[]} Up to five of "win", "draw" and "loss".
 */
export const getForm = ( form ) =>
	Array.from( String( form ?? '' ) )
		.map( ( letter ) => RESULTS[ letter ] )
		.filter( Boolean )
		.slice( -LIMIT );

export const toLetters = ( form ) =>
	getForm( form )
		.map( ( result ) => getResults()[ result ][ 0 ] )
		.join( '' );

/**
 * Read what was typed or pasted as the last results. The letters are those of the
 * language of the site, or else the English ones.
 *
 * @param {string} text Text, oldest result first.
 * @return {{form: string, isClear: boolean}} Letters to save, those of the newest
 *                                            results, and whether they were all read.
 */
export function readForm( text ) {
	const results = getResults();
	const known = Object.fromEntries(
		Object.entries( RESULTS ).map( ( [ code ] ) => [ code, code ] )
	);
	for ( const [ code, result ] of Object.entries( RESULTS ) ) {
		known[ results[ result ][ 0 ].toUpperCase() ] = code;
	}
	const letters = Array.from(
		text.toUpperCase().replace( /[\s\p{P}]/gu, '' )
	);
	const read = letters.map( ( letter ) => known[ letter ] );
	return {
		form: read.filter( Boolean ).slice( -LIMIT ).join( '' ),
		isClear: read.every( Boolean ),
	};
}

/**
 * Say which letters the column takes.
 *
 * @return {string} Hint.
 */
export function getFormHint() {
	const { win, draw, loss } = getResults();
	return sprintf(
		/* translators: 1: letter for a win, 2: for a draw, 3: for a loss. */
		__( 'Form takes the letters %1$s, %2$s and %3$s.', 'gaffr' ),
		win[ 0 ],
		draw[ 0 ],
		loss[ 0 ]
	);
}
