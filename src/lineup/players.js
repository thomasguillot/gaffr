const EMPTY = { number: '', name: '', note: '' };

export const isEmptyPlayer = ( player ) =>
	! player.number &&
	! player.name &&
	! player.note &&
	player.captain !== true;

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

/**
 * Get what was saved for a place. What is kept by player has the saved players and
 * then the bench, and the pitch can show more places than have been saved.
 *
 * @param {Array}  list  One for each saved player, substitutes last.
 * @param {number} place Place as shown, substitutes last.
 * @param {number} size  Number of places on the pitch.
 * @param {number} saved Number of saved players on the pitch.
 * @return {*} What the list has, or undefined.
 */
export function findSaved( list, place, size, saved ) {
	if ( place >= size ) {
		return list[ place - size + saved ];
	}
	return place < saved ? list[ place ] : undefined;
}

export const getCaptain = ( everyone ) =>
	everyone.findIndex( ( player ) => player.captain === true );

export const insertSubstitute = ( bench, index ) => [
	...bench.slice( 0, index ),
	EMPTY,
	...bench.slice( index ),
];

/**
 * Make a player the captain, or take the armband back from the captain. A team
 * has one captain, on the pitch or on the bench.
 *
 * @param {Object[]} players Starting lineup.
 * @param {Object[]} bench   Substitutes.
 * @param {number}   place   Place of the player, substitutes last.
 * @return {Object} New `players` and `bench`.
 */
export function toggleCaptain( players, bench, place ) {
	const all = [ ...players, ...bench ];
	const isCaptain = getCaptain( all ) === place;
	const next = all.map( ( { captain, ...player }, index ) =>
		index === place && ! isCaptain ? { ...player, captain: true } : player
	);
	return {
		players: next.slice( 0, players.length ),
		bench: next.slice( players.length ),
	};
}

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
