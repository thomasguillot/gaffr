/**
 * Decides when a page asks for updates, and which answers it needs.
 */

export const SLOW_INTERVAL = 300;
const MAX_INTERVAL = 900;
const MIN_GAP = 5;
const SAME_TICK = 1000;

/**
 * Get the seconds until the next request.
 *
 * Longer than the interval only after an error or a slow answer, which both mean
 * a busy server. Each page has a pace of its own, so that readers who arrived
 * together do not keep asking together.
 *
 * @param {Object} options
 * @param {number} options.interval Seconds between requests.
 * @param {number} options.errors   Failed requests in a row.
 * @param {number} options.took     Seconds the last request took.
 * @param {number} options.pace     From 0 to 1, chosen at random once per page.
 * @return {number} Seconds.
 */
export function getDelay( { interval, errors, took, pace } ) {
	const longest = Math.max( MAX_INTERVAL, interval );
	// Three requests of 20 seconds at most. Any longer, and the device slept.
	const duration = took > 60 ? 0 : took;
	const wait = Math.max( interval * 2 ** errors, duration * 10 );
	const spread = errors ? 0.5 : 0.2;
	return Math.min( wait, longest ) * ( 1 - spread * pace );
}

/**
 * Get the seconds that have to pass before a page may ask again, whatever makes it want to.
 *
 * @param {Object} options          Also those of getDelay().
 * @param {number} options.sinceTry Seconds since the last request, whatever became of it.
 * @return {number} Seconds, 0 for now.
 */
export function getPause( { sinceTry, ...options } ) {
	const gap = options.errors ? getDelay( options ) : MIN_GAP;
	// A clock that was set back makes nobody wait longer.
	return Math.max( 0, Math.min( gap, gap - sinceTry ) );
}

/**
 * Ask for what a page is missing.
 *
 * Every page asks for the same latest changes, which a cache can answer. Only
 * one that has missed more than those hold asks again, from its own cursor.
 *
 * @param {Function} request           Sends a request, with a cursor or without one. Resolves to null when the live blog is gone.
 * @param {Object}   page              State of the page.
 * @param {number}   page.revision     Revision it shows.
 * @param {number}   page.cursor       Its cursor.
 * @param {Function} page.isIncomplete Whether an answer lists entries that neither it nor the page has.
 * @return {Promise<{isGone: boolean, data: ?Object}>} No data when the answer is older than the page.
 */
export async function getUpdates(
	request,
	{ revision, cursor, isIncomplete }
) {
	const isOlder = ( data ) => data && data.revision < revision;

	let data = await request();
	if ( data && data.revision > revision && cursor < data.from ) {
		data = await request( cursor );
	}
	if ( data && ! isOlder( data ) && isIncomplete( data ) ) {
		data = await request( 0 );
	}
	return { isGone: ! data, data: isOlder( data ) ? null : data };
}

/**
 * Run several tasks on one timer.
 *
 * @return {{set: Function, clear: Function}} set( task, seconds ) and clear( task ).
 */
export function createTimer() {
	const due = new Map();
	let timer = null;

	function start() {
		clearTimeout( timer );
		if ( due.size ) {
			timer = setTimeout(
				run,
				Math.max( 0, Math.min( ...due.values() ) - Date.now() )
			);
		}
	}

	function run() {
		const now = Date.now() + SAME_TICK;
		const tasks = [ ...due.keys() ].filter(
			( task ) => due.get( task ) <= now
		);
		tasks.forEach( ( task ) => due.delete( task ) );
		start();
		tasks.forEach( ( task ) => task() );
	}

	return {
		set( task, seconds ) {
			due.set( task, Date.now() + seconds * 1000 );
			start();
		},
		clear( task ) {
			due.delete( task );
			start();
		},
	};
}

/**
 * Find out how far the clock of this device is off, from an answer of the server.
 *
 * @param {Headers} headers Headers of the answer. A cache says how old it is in "Age".
 * @param {number}  now     Time on this device, in milliseconds.
 * @return {number|undefined} Milliseconds to add, or undefined when the answer does not
 *                            say, as one from another host.
 */
export function getClockOffset( headers, now ) {
	const date = Date.parse( headers.get( 'date' ) );
	const age = Number( headers.get( 'age' ) ) || 0;
	return Number.isNaN( date ) ? undefined : date + age * 1000 - now;
}
