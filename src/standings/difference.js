import { toAsciiDigits } from '../shared/digits';

/**
 * Read a whole number.
 *
 * @param {string} text Text of a cell.
 * @return {number|null} The number, or null for any other text.
 */
export const toNumber = ( text ) => {
	const plain = toAsciiDigits( String( text ?? '' ).trim() ).replace(
		'−',
		'-'
	);
	return /^[+-]?\d+$/.test( plain ) ? Number( plain ) : null;
};

/**
 * Work out the goal difference of a team from its goals for and against.
 *
 * Mirrors gaffr_get_goal_difference() in includes/blocks/standings.php.
 *
 * @param {Object} row Row of the table.
 * @return {string} Such as "+17", or an empty string without both numbers.
 */
export function getGoalDifference( row ) {
	const scored = toNumber( row.for );
	const conceded = toNumber( row.against );
	if ( scored === null || conceded === null ) {
		return '';
	}
	const difference = scored - conceded;
	if ( difference < 0 ) {
		return '−' + -difference;
	}
	return ( difference ? '+' : '' ) + difference;
}

/**
 * Split goals for and against that share a cell, such as "36:18" or "36-18".
 *
 * @param {string} text Text of the cell.
 * @return {string[]|undefined} Both numbers.
 */
export const splitGoals = ( text ) =>
	text?.match( /^(\p{Nd}+)[^\p{Nd}]+(\p{Nd}+)$/u )?.slice( 1 );
