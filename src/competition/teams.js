import { readTeams } from '../standings/paste';
import { toNumber } from '../standings/difference';

const toKey = ( name ) =>
	name
		.toLowerCase()
		.normalize( 'NFD' )
		.replace( /[^\p{L}\p{N}]/gu, '' );

/**
 * Make an ID for a team, which stays when its name changes.
 *
 * @return {string} ID.
 */
export const createTeamId = () =>
	Array.from(
		window.crypto.getRandomValues( new Uint8Array( 6 ) ),
		( byte ) => byte.toString( 16 ).padStart( 2, '0' )
	).join( '' );

/**
 * Count how many letters have to change to turn one text into another.
 *
 * @param {string} a Text.
 * @param {string} b Other text.
 * @return {number} Number of changes.
 */
function getDistance( a, b ) {
	let row = Array.from( { length: b.length + 1 }, ( _, index ) => index );
	for ( let i = 1; i <= a.length; i++ ) {
		const next = [ i ];
		for ( let j = 1; j <= b.length; j++ ) {
			next[ j ] = Math.min(
				next[ j - 1 ] + 1,
				row[ j ] + 1,
				row[ j - 1 ] + ( a[ i - 1 ] === b[ j - 1 ] ? 0 : 1 )
			);
		}
		row = next;
	}
	return row[ b.length ];
}

/**
 * Find the team that a name in a pasted table most likely means.
 *
 * @param {string}   name  Name.
 * @param {Object[]} teams Teams that are left.
 * @return {Object|undefined} Team.
 */
export function findClosest( name, teams ) {
	const key = toKey( name );
	const ranked = teams
		.map( ( team ) => {
			const other = toKey( team.name );
			const isPart =
				Math.min( key.length, other.length ) > 2 &&
				( key.startsWith( other ) || other.startsWith( key ) );
			return {
				team,
				distance: isPart ? 0.5 : getDistance( key, other ),
				limit: Math.max( key.length, other.length ) / 4,
			};
		} )
		.filter( ( { distance, limit } ) => distance <= Math.max( 0.5, limit ) )
		.sort( ( a, b ) => a.distance - b.distance );
	return ranked[ 0 ]?.team;
}

/**
 * Read a table that was pasted as text.
 *
 * @param {string}  text    Text with a line for each team.
 * @param {Array[]} columns Columns of the sport. See getColumns().
 * @return {{rows: Object[], missed: number, isSure: boolean}} A name and numbers for each
 *         team, how many lines have none, and whether it is clear what the columns are.
 */
export function readPastedTable( text, columns ) {
	const lines = text.split( /\r?\n/ ).filter( ( line ) => line.trim() );
	const cells = lines.map( ( line ) => {
		if ( line.includes( '\t' ) ) {
			return line.split( '\t' ).map( ( cell ) => cell.trim() );
		}
		// A web page or a message has spaces in place of tabs.
		const [ , place, name, numbers ] =
			line
				.trim()
				.match(
					/^(?:(\d+)[.)]?\s+)?(\D+?)\s+([-+−\d][-+−:\d\s]*)$/u
				) ?? [];
		return name
			? [ ...( place ? [ place ] : [] ), name, ...numbers.split( /\s+/ ) ]
			: line.trim().split( /\s+/ );
	} );
	const read = cells.length
		? readTeams( cells, { allColumns: columns } )
		: null;
	const rows = ( read?.teams ?? [] )
		.map( ( { team, ...values } ) => ( {
			name: team,
			start: Object.fromEntries(
				Object.entries( values )
					.map( ( [ key, value ] ) => [ key, toNumber( value ) ] )
					.filter( ( [ , value ] ) => value !== null )
			),
		} ) )
		.filter(
			( { name, start } ) => name && Object.keys( start ).length > 0
		);
	const hasHeadings = read && read.teams.length < cells.length;
	return {
		rows,
		missed: Math.max(
			0,
			lines.length - ( hasHeadings ? 1 : 0 ) - rows.length
		),
		isSure: read?.isSure ?? true,
	};
}

/**
 * Put a pasted table in place of the starting table.
 *
 * Teams keep their ID, crest and points taken away. One that is not in the table any more
 * goes to the end while it still has matches, and is left out otherwise.
 *
 * @param {Object[]} teams   Teams of the competition.
 * @param {Object[]} rows    See readPastedTable().
 * @param {Object}   choices ID of a team for each name, or an empty string for a new one.
 * @param {string[]} busy    IDs of teams with matches.
 * @return {Object[]} Teams.
 */
export function replaceTable( teams, rows, choices, busy ) {
	const next = rows.map( ( { name, start } ) => {
		const team = teams.find( ( { id } ) => id === choices[ name ] );
		return team ? { ...team, start } : { id: createTeamId(), name, start };
	} );
	return [
		...next,
		...teams.filter(
			( { id } ) =>
				busy.includes( id ) && ! next.some( ( team ) => team.id === id )
		),
	];
}

/**
 * Choose for each pasted name which team it is.
 *
 * @param {Object[]} teams  Teams of the competition.
 * @param {Object[]} rows   See readPastedTable().
 * @param {Object}   chosen What the editor has chosen.
 * @return {Object} ID of the team for each name, or an empty string.
 */
export function matchNames( teams, rows, chosen = {} ) {
	const choices = {};
	const free = () =>
		teams.filter( ( { id } ) => ! Object.values( choices ).includes( id ) );
	const isKnown = ( name ) =>
		teams.find( ( team ) => toKey( team.name ) === toKey( name ) );
	for ( const { name } of rows ) {
		if ( name in chosen ) {
			choices[ name ] = chosen[ name ];
		} else if ( isKnown( name ) ) {
			choices[ name ] = isKnown( name ).id;
		}
	}
	for ( const { name } of rows ) {
		choices[ name ] ??= findClosest( name, free() )?.id ?? '';
	}
	return choices;
}

/**
 * Compare the points of a team with what its results give.
 *
 * @param {Object} team  Team.
 * @param {Object} given Points for "win", "draw" and "loss".
 * @param {string} bonus Column with bonus points, or an empty string.
 * @return {number} How many more it has, or 0 when that is not known.
 */
export function getOddPoints( team, given, bonus ) {
	const { won, drawn = 0, lost, points } = team.start ?? {};
	if ( [ won, lost, points ].some( ( number ) => number === undefined ) ) {
		return 0;
	}
	return (
		points -
		won * given.win -
		drawn * given.draw -
		lost * given.loss -
		( team.start[ bonus ] ?? 0 )
	);
}

/**
 * Get which matches a table has that somebody pastes now.
 *
 * @param {string}  from What it is from before: the number of a round, "today" or "now".
 * @param {?Object} data See useCompetition(). Null before the first answer.
 * @return {{tableUntil: number, tableBefore: number}} Attributes.
 */
export function getTableTime( from, data ) {
	const round = data?.rounds.find(
		( { number } ) => String( number ) === from
	);
	if ( round ) {
		return { tableUntil: round.tableUntil, tableBefore: round.number };
	}
	return {
		tableUntil:
			from === 'today' && data
				? data.today - 1
				: ( data?.time ?? Math.floor( Date.now() / 1000 ) ),
		tableBefore: 0,
	};
}
