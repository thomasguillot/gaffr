/**
 * Decides when a page asks for the scores of a competition, and what to say about them.
 */

/**
 * Get the seconds until the page has to ask.
 *
 * It asks while matches are on, and once more when they must be over.
 *
 * @param {Object} options
 * @param {number} options.from     When matches start, as a Unix timestamp.
 * @param {number} options.until    When they are over, or 0 when there are none.
 * @param {number} options.interval Seconds between requests.
 * @param {number} options.lastNews When the last answer came, or 0.
 * @param {number} options.now      Time.
 * @param {number} options.pause    Seconds that have to pass in any case. See getPause().
 * @param {number} options.spread   Seconds that this page starts later than others.
 * @return {?number} Seconds, or null for never.
 */
export function getWait( {
	from,
	until,
	interval,
	lastNews,
	now,
	pause = 0,
	spread = 0,
} ) {
	if ( ! until || lastNews >= until ) {
		return null;
	}
	if ( now < from ) {
		return from - now + spread;
	}
	return Math.max( pause, lastNews + interval - now );
}

/**
 * Say what has changed since the last answer, in as few words as possible.
 *
 * @param {Object}   before  Last answer.
 * @param {Object}   after   New answer.
 * @param {number[]} here    Matches that the live blog on the page speaks about.
 * @param {Object}   strings Texts.
 * @return {string} Sentences, or an empty string.
 */
export function describe( before, after, here, strings ) {
	const messages = [];
	for ( const [ id, game ] of Object.entries( after.games ) ) {
		const old = before.games[ id ];
		if ( ! old || here.includes( Number( id ) ) ) {
			continue;
		}
		const hasScore = game.home !== null;
		const isLess = game.home < old.home || game.away < old.away;
		const isScore =
			hasScore &&
			( game.home !== ( old.home ?? 0 ) ||
				game.away !== ( old.away ?? 0 ) );
		const isStatus =
			game.status !== old.status &&
			[ 'half-time', 'full-time', 'postponed', 'abandoned' ].includes(
				game.status
			);
		if ( isStatus ) {
			messages.push( game.label + ': ' + game.sentence + '.' );
		} else if ( isScore ) {
			messages.push(
				( isLess ? strings.corrected + ' ' : '' ) + game.sentence + '.'
			);
		}
	}
	if ( messages.length > 3 ) {
		messages.splice( 0, messages.length, strings.many );
	}
	const [ was, first ] = [ before, after ].map(
		( { table } ) => table?.rows[ 0 ]
	);
	if ( was && first && was.id !== first.id ) {
		messages.push( strings.leader.replace( '%s', () => first.name ) );
	}
	return messages.join( ' ' );
}
