import { __, _n, sprintf } from '@wordpress/i18n';

import { toNumber } from './difference';
import { toAsciiDigits } from '../shared/digits';

// The round that is on, and the one before in case its start was a typing error.
const LIMIT = 2;

const getHighest = ( rows ) =>
	Math.max( 0, ...rows.map( ( { played } ) => toNumber( played ) ?? 0 ) );

/**
 * Whether a round starts with a change: a team that had a number of matches gets a
 * higher one than any team had.
 *
 * The first number of a team says nothing, in a new table or for a team that is added. A
 * table that is still being filled in, before its first round, says nothing either.
 *
 * @param {Object[]} rows    Rows of the table.
 * @param {Object[]} changed New rows.
 * @param {boolean}  isNew   Whether the table has seen no round yet.
 * @return {boolean} Whether it does.
 */
function startsRound( rows, changed, isNew ) {
	const before = getHighest( rows );
	const named = rows.filter( ( { team } ) => team );
	const counted = named.filter(
		( { played } ) => toNumber( played ) !== null
	);
	const isFilledIn = ! isNew || counted.length === named.length;
	const teams = new Set( counted.map( ( { team } ) => team ) );
	return (
		isFilledIn &&
		before > 0 &&
		changed.some(
			( { team, played } ) =>
				teams.has( team ) && toNumber( played ) > before
		)
	);
}

/**
 * Change rows, and remember the order from before a round.
 *
 * Each team then keeps its place in `was`, newest first, and `rounds` has the number of
 * matches that belongs to each of those places. So a number that was too high, and a new
 * season, only have to drop the rounds that are not below the highest number any more.
 *
 * @param {Object}   table        Block attributes.
 * @param {Object[]} table.rows   Rows of the table.
 * @param {number[]} table.rounds Matches before each remembered round, newest first.
 * @param {Function} change       Gets rows, and returns the new ones, or null to change
 *                                nothing.
 * @return {?{rows: Object[], rounds: number[]}} New rows and rounds.
 */
export function changePlayed( { rows, rounds = [] }, change ) {
	const changed = change( rows );
	if ( ! changed ) {
		return null;
	}
	const after = getHighest( changed );
	const kept = rounds.filter( ( played ) => played < after );
	const dropped = rounds.length - kept.length;
	const hasStarted = startsRound( rows, changed, ! rounds.length );
	if ( ! hasStarted && ! dropped ) {
		return { rows: changed, rounds };
	}

	let place = 0;
	const remembered = rows.map( ( { was = [], movement, ...row } ) => {
		const places = was.slice( dropped );
		if ( hasStarted ) {
			places.unshift( ++place );
		}
		return {
			...row,
			// One that was typed is about the round that is over.
			...( movement && ! hasStarted && kept.length && { movement } ),
			...( places.length && { was: places.slice( 0, LIMIT ) } ),
		};
	} );
	return {
		rows: change( remembered ),
		rounds: ( hasStarted ? [ getHighest( rows ), ...kept ] : kept ).slice(
			0,
			LIMIT
		),
	};
}

/**
 * Get how the teams have moved: as typed, or else since the last round.
 *
 * Teams that were not there before are left out, and do not move the others.
 *
 * Mirrors gaffr_get_movements() in includes/blocks/standings.php.
 *
 * @param {Object[]} rows Rows of the table.
 * @return {Array<?{direction: string, places: ?number}>} "up", "down" or "same", and by how
 *                                                        many places if that is known. Null
 *                                                        for a team without a movement.
 */
export function getMovements( rows ) {
	const known = rows.filter( ( { team, was } ) => team && was?.length );
	const before = [ ...known ].sort( ( a, b ) => a.was[ 0 ] - b.was[ 0 ] );
	return rows.map( ( row ) => {
		const [ , sign, digits ] =
			String( row.movement ?? '' ).match( /^([+-]?)(\d*)$/ ) ?? [];
		if ( sign || digits ) {
			return {
				direction: { '+': 'up', '-': 'down' }[ sign ] ?? 'same',
				places: digits ? Number( digits ) : null,
			};
		}
		if ( ! known.includes( row ) ) {
			return null;
		}
		const places = before.indexOf( row ) - known.indexOf( row );
		return {
			direction: ( places > 0 && 'up' ) || ( places && 'down' ) || 'same',
			places: Math.abs( places ),
		};
	} );
}

/**
 * Read a movement that was typed or pasted, such as "+2", "-1", "0", "=" or an arrow.
 *
 * @param {string} text Text.
 * @return {{movement: string, isClear: boolean}} What to save, empty for the one that is
 *                                                worked out, and whether it was understood.
 */
export function readMovement( text ) {
	const plain = toAsciiDigits( text )
		.replace( /[\s\p{M}]/gu, '' )
		.replace( /[−–—]/g, '-' );
	const [ , sign, digits ] =
		plain.match( /^([+▲▴△↑⬆]|[-▼▾▽↓⬇])?(\d{0,2})$/u ) ?? [];
	const isEqual = /^[-=→↔►▶●•]$/u.test( plain );
	if ( isEqual || ( digits && ! Number( digits ) ) ) {
		return { movement: '0', isClear: true };
	}
	if ( ! digits && ( ! sign || sign === '+' ) ) {
		return { movement: '', isClear: ! plain || plain === '+' };
	}
	return {
		movement:
			( /[-▼▾▽↓⬇]/u.test( sign ?? '' ) ? '-' : '+' ) +
			( digits && Number( digits ) ),
		isClear: true,
	};
}

/**
 * Write a movement as it is typed.
 *
 * @param {?Object} movement See getMovements().
 * @return {string} Such as "+2", or an empty string.
 */
export function toMovementText( movement ) {
	if ( ! movement ) {
		return '';
	}
	const { direction, places } = movement;
	const signs =
		places === null
			? { up: '▲', down: '▼' }
			: { up: '+' + places, down: '−' + places };
	return signs[ direction ] ?? '0';
}

/**
 * Say how a team has moved.
 *
 * Mirrors gaffr_render_movement() in includes/blocks/standings.php.
 *
 * @param {Object}  movement           See getMovements().
 * @param {string}  movement.direction "up", "down" or "same".
 * @param {?number} movement.places    Number of places.
 * @return {string} Text.
 */
export function getMovementLabel( { direction, places } ) {
	if ( direction === 'same' ) {
		return __( 'No change', 'gaffr' );
	}
	const isUp = direction === 'up';
	if ( places === null ) {
		return isUp ? __( 'Up', 'gaffr' ) : __( 'Down', 'gaffr' );
	}
	if ( isUp ) {
		return sprintf(
			/* translators: %s: number of places. */
			_n( 'Up %s place', 'Up %s places', places, 'gaffr' ),
			places
		);
	}
	return sprintf(
		/* translators: %s: number of places. */
		_n( 'Down %s place', 'Down %s places', places, 'gaffr' ),
		places
	);
}
