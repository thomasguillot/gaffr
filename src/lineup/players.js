const EMPTY = { number: '', name: '', note: '' };

export const isEmptyPlayer = ( player ) =>
	! player.number && ! player.name && ! player.note;

/**
 * Get a player for each place, and any more that have been filled in.
 *
 * @param {Object[]} players Saved players.
 * @param {number}   size    Number of places.
 * @return {Object[]} Players.
 */
export function fitPlayers( players, size ) {
	const fitted = [ ...players ];
	while ( fitted.length > size && isEmptyPlayer( fitted.at( -1 ) ) ) {
		fitted.pop();
	}
	while ( fitted.length < Math.min( size, 30 ) ) {
		fitted.push( EMPTY );
	}
	return fitted;
}

/**
 * Get the substitutes, or an empty one to fill in.
 *
 * @param {Object[]} bench Saved substitutes.
 * @return {Object[]} Substitutes.
 */
export const fitBench = ( bench ) => ( bench.length ? bench : [ EMPTY ] );

export const insertSubstitute = ( bench, index ) => [
	...bench.slice( 0, index ),
	EMPTY,
	...bench.slice( index ),
];

/**
 * Swap two players. The substitutes come after the starting lineup, so that the
 * first one can swap with the last player on the pitch.
 *
 * @param {Object[]} players Starting lineup.
 * @param {Object[]} bench   Substitutes.
 * @param {number}   from    Place of the first player.
 * @param {number}   to      Place of the second player.
 * @return {Object} New `players` and `bench`.
 */
export function swapPlayers( players, bench, from, to ) {
	const all = [ ...players, ...bench ];
	[ all[ from ], all[ to ] ] = [ all[ to ], all[ from ] ];
	return {
		players: all.slice( 0, players.length ),
		bench: all.slice( players.length ),
	};
}
