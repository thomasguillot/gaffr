import { getKindLabel } from '../shared/kinds';

const join = ( parts, separator = ' · ' ) =>
	parts.filter( Boolean ).join( separator );

/**
 * Get the players and team of an entry, or the score at the end of a period.
 *
 * Mirrors gaffr_get_entry_who() in PHP, which has done all but the team already.
 *
 * @param {Object}  entry Entry.
 * @param {?Object} teams Names for home and away, if known.
 * @return {string} Text.
 */
export default function getWho( entry, teams ) {
	return join( [ entry.who, teams?.[ entry.team ] ] );
}

/**
 * Write an entry on one line: "Goal · Brandvold (Port Ellery)".
 *
 * Mirrors gaffr_get_entry_line() in PHP.
 *
 * @param {Object}  entry       Entry.
 * @param {Object}  entry.short Its facts, from gaffr_get_short_form() in PHP.
 * @param {Object}  labels      Replacement kind labels.
 * @param {?Object} teams       Names for home and away, if known.
 * @return {string} Text.
 */
export function getLine( { short }, labels, teams ) {
	const { kind, text, note, side } = short;
	const extra = join( [ note, teams?.[ side ] ], ', ' );
	return join( [
		getKindLabel( kind, labels ),
		text && extra ? text + ' (' + extra + ')' : text || extra,
	] );
}
