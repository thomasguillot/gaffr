import { toAsciiDigits } from '../shared/digits';

const MARKS = { '٫': '.', '٬': ',', '．': '.', '，': ',' };

/**
 * Read the number in a stat such as "58%" or "1,204".
 *
 * Mirrors gaffr_stat_number() in includes/blocks/match-stats.php.
 *
 * @param {string} value Stat as typed.
 * @return {number} The number, or 0.
 */
export function toNumber( value ) {
	const match = toAsciiDigits( String( value ?? '' ) )
		.replace( /[٫٬．，]/g, ( mark ) => MARKS[ mark ] )
		.replace( /,(?=\d{3}(\D|$))/g, '' )
		.replace( ',', '.' )
		.match( /\d+(\.\d+)?/ );
	return match ? Number( match[ 0 ] ) : 0;
}

/**
 * Get the home side's share of a stat, in percent.
 *
 * @param {string} home Home value.
 * @param {string} away Away value.
 * @return {number} 0 to 100.
 */
export function getShare( home, away ) {
	const total = toNumber( home ) + toNumber( away );
	return total > 0
		? Math.round( ( 10000 * toNumber( home ) ) / total ) / 100
		: 50;
}
