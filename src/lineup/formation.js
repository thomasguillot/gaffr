import { isRTL } from '@wordpress/i18n';

/**
 * Formations offered in the editor. Any other can be typed.
 */
export const FORMATIONS = [
	'4-3-3',
	'4-4-2',
	'4-2-3-1',
	'3-5-2',
	'3-4-3',
	'5-3-2',
	'4-1-4-1',
];

/**
 * Formation of a lineup that has none. Same as in includes/blocks/lineup.php.
 */
export const DEFAULT_FORMATION = '4-3-3';

/**
 * Get the number of players in each line, from the back to the front.
 *
 * @param {string}  formation Numbers separated by hyphens.
 * @param {boolean} hasKeeper Whether the first player stands alone.
 * @return {number[]} Players per line.
 */
export function getLines( formation, hasKeeper ) {
	const lines = formation
		.split( '-' )
		.map( ( size ) => Math.abs( parseInt( size, 10 ) || 0 ) )
		.filter( Boolean );
	return hasKeeper ? [ 1, ...lines ] : lines;
}

/**
 * Get each player's place on the pitch.
 *
 * Mirrors gaffr_place_players() in includes/blocks/lineup.php.
 *
 * @param {string}  formation Numbers separated by hyphens.
 * @param {boolean} hasKeeper Whether the first player stands alone.
 * @param {number}  count     Number of players.
 * @param {Array[]} places    Places that a sport gives its players instead, as x and
 *                            y. Not used when there are more players than places.
 * @return {Object[]} x and y, in percent of the pitch.
 */
export function getPlaces( formation, hasKeeper, count, places = [] ) {
	if ( places.length && count <= places.length ) {
		// The styles count from the right there, but a left wing stays on the left.
		return places
			.slice( 0, count )
			.map( ( [ x, y ] ) => ( { x: isRTL() ? 100 - x : x, y } ) );
	}

	let lines = getLines( formation, hasKeeper );
	if ( ! lines.length ) {
		lines = [ Math.max( 1, count ) ];
	}
	const total = lines.reduce( ( sum, size ) => sum + size, 0 );
	lines[ lines.length - 1 ] += Math.max( 0, count - total );

	return lines
		.flatMap( ( size, line ) =>
			Array.from( { length: size }, ( _, place ) => ( {
				x: ( 100 * ( place + 0.5 ) ) / size,
				y:
					lines.length > 1
						? 90 - ( 80 * line ) / ( lines.length - 1 )
						: 50,
			} ) )
		)
		.slice( 0, count );
}
