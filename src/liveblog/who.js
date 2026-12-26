import { getText } from './unsent';

/**
 * Get the team and players of an entry, without what its text starts with.
 *
 * Mirrors gaffr_get_entry_who() in PHP, which has done the players already.
 *
 * @param {Object}  entry Entry.
 * @param {?Object} teams Names for home and away, if known.
 * @return {string} Text.
 */
export default function getWho( entry, teams ) {
	const team = teams?.[ entry.team ] ?? '';
	const text = getText( entry.content ).toLowerCase();
	const isRepeated = text.startsWith( team.toLowerCase() );
	return [ isRepeated ? '' : team, entry.who ]
		.filter( Boolean )
		.join( ' · ' );
}
