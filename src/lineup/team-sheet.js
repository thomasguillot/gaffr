import { escapeHTML } from '@wordpress/escape-html';
import { __ } from '@wordpress/i18n';

const isBenchHeading = ( line ) => {
	const text = line.replace( /:$/, '' ).trim().toLowerCase();
	return [
		'bench',
		'subs',
		'substitutes',
		__( 'Bench', 'gaffr' ).toLowerCase(),
		__( 'Substitutes', 'gaffr' ).toLowerCase(),
	].includes( text );
};

const ONLY_NUMBER = /^#?(\p{Nd}{1,3})[.):]?$/u;

function readPlayer( line ) {
	const captain = /\s*\((?:c|captain)\)/i;
	const text = line.replace( captain, '' ).trim();
	const [ , before, name, after ] = text.match(
		/^(?:#?(\d{1,3})(?:\s*[.):-]\s*|\s+))?(.*?)(?:\s+#?(\d{1,3}))?$/
	);
	return {
		number: before ?? after ?? '',
		name: escapeHTML( before && after ? name + ' ' + after : name ),
		...( captain.test( line ) && { captain: true } ),
	};
}

/**
 * Read a pasted team sheet, with a player on each line and maybe a shirt number.
 *
 * @param {string} text Text from the clipboard.
 * @return {?{players: Object[], bench: Object[]}} Players: number, name and captain. The
 *                                                 bench has those after a heading for it.
 *                                                 A sheet of numbers alone has no names.
 *                                                 Null for less than two lines.
 */
export function readTeamSheet( text ) {
	const lines = text
		.split( /[\r\n]+/ )
		.map( ( line ) => line.replace( /\s+/g, ' ' ).trim() )
		.filter( Boolean );
	const heading = lines.findIndex( isBenchHeading );
	const split = heading < 0 ? lines.length : heading;
	// A column of shirt numbers is for the players who are there.
	const isNumbers = lines.every(
		( line ) => ONLY_NUMBER.test( line ) || isBenchHeading( line )
	);
	const read = ( list ) =>
		isNumbers
			? list
					.filter( ( line ) => ONLY_NUMBER.test( line ) )
					.map( ( line ) => ( {
						number: line.match( ONLY_NUMBER )[ 1 ],
					} ) )
			: list.map( readPlayer ).filter( ( { name } ) => name );
	return lines.length > 1
		? {
				players: read( lines.slice( 0, split ) ),
				bench: read( lines.slice( split + 1 ) ),
			}
		: null;
}

/**
 * Put a team sheet in a lineup, from one place on. After the last place on the pitch
 * it goes on with the bench.
 *
 * @param {Object[]} players    Starting lineup.
 * @param {Object[]} bench      Substitutes.
 * @param {Object}   sheet      See readTeamSheet().
 * @param {number}   start      Place of the first player, substitutes last.
 * @param {boolean}  canAddMore Whether there can be more substitutes.
 * @return {Object} New `players` and `bench`, and `left`, how many had no place.
 */
export function fillLineup( players, bench, sheet, start, canAddMore ) {
	const all = [ ...players, ...bench ];
	const size = canAddMore ? Infinity : all.length;
	let left = 0;
	const put = ( pasted, from ) =>
		pasted.forEach( ( { number, ...player }, index ) => {
			const place = from + index;
			if ( place >= size ) {
				left++;
				return;
			}
			const current = all[ place ] ?? {};
			if ( player.name === undefined ) {
				all[ place ] = { name: '', note: '', ...current, number };
				return;
			}
			all[ place ] = {
				number: number || ( current.number ?? '' ),
				note: '',
				...( current.name === player.name && current ),
				...player,
				...( number && { number } ),
			};
		} );
	put( sheet.players, start );
	put(
		sheet.bench,
		Math.max( players.length, start + sheet.players.length )
	);

	const captain = [ ...sheet.players, ...sheet.bench ].find(
		( player ) => player.captain
	);
	const next = all.map( ( { captain: isCaptain, ...player } ) =>
		( captain ? player.name === captain.name : isCaptain )
			? { ...player, captain: true }
			: player
	);
	return {
		players: next.slice( 0, players.length ),
		bench: next.slice( players.length ),
		left,
	};
}
