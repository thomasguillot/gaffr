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

const WORDS = {
	W: [ 'win', 'won' ],
	D: [ 'draw', 'drawn', 'tie', 'tied' ],
	L: [ 'loss', 'lost' ],
};

/**
 * Read what was typed or pasted as the last results. The letters are those of the
 * language of the site, or else the English ones. Whole words count too: a table on a
 * web page can have them for screen readers, next to its letters.
 *
 * @param {string} text Text, oldest result first.
 * @return {{form: string, isClear: boolean}} Letters to save, those of the newest
 *                                            results, and whether they were all read.
 */
export function readForm( text ) {
	const letters = { W: 'W', D: 'D', L: 'L' };
	const words = {};
	for ( const [ code, result ] of Object.entries( RESULTS ) ) {
		const [ letter, name ] = getResults()[ result ];
		letters[ letter.toUpperCase() ] = code;
		for ( const word of [ ...WORDS[ code ], name.toLowerCase() ] ) {
			words[ word ] = code;
		}
	}

	const read = { letters: [], words: [], others: [] };
	for ( const part of text.split( /[\s\p{P}\p{S}]+/u ).filter( Boolean ) ) {
		const word = part.length > 1 && words[ part.toLowerCase() ];
		const codes = Array.from(
			part.toUpperCase(),
			( letter ) => letters[ letter ]
		);
		if ( word ) {
			read.words.push( word );
		} else if ( codes.every( Boolean ) ) {
			read.letters.push( ...codes );
		} else {
			read.others.push( codes.filter( Boolean ) );
		}
	}

	// The same results twice, once in letters and once in words.
	const isTwice =
		read.letters.length > 0 && read.words.join() === read.letters.join();
	const all = read.words.length
		? read.words
		: [ ...read.letters, ...read.others.flat() ];
	const isMixed = read.words.length > 0 && read.letters.length > 0;
	return {
		form: all.slice( -LIMIT ).join( '' ),
		isClear: isTwice || ( ! isMixed && ! read.others.length ),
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
