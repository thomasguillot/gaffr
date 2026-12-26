import { decodeEntities } from '@wordpress/html-entities';

// Mirrors includes/players.php. Both are tested with tests/fixtures/lineups.json.

const LIMIT = 100;
const SIDES = [ 'home', 'away' ];
const CARDS = [ 'yellow', 'second-yellow', 'red', 'yellow-red' ];
const LETTERS = {
	ß: 's',
	æ: 'ae',
	ø: 'o',
	þ: 'th',
	ð: 'd',
	đ: 'd',
	ħ: 'h',
	ı: 'i',
	ĸ: 'k',
	ł: 'l',
	ŋ: 'n',
	œ: 'oe',
	ŧ: 't',
};

/**
 * Turn a plain-text field into text, as gaffr_text() does in PHP.
 *
 * @param {string} value Value of the field.
 * @return {string} Text.
 */
export const toText = ( value ) =>
	decodeEntities( String( value ?? '' ).replace( /<[^>]*>/g, '' ) ).trim();

/**
 * Get the words of a name in a form that can be compared.
 *
 * @param {string} name Name of a player or a team.
 * @return {string[]} Words.
 */
export const getNameWords = ( name ) =>
	name
		.trim()
		.replace( /\s*\([^()]*\)$/, '' )
		.toLowerCase()
		.normalize( 'NFD' )
		.replace( /([a-zæø])\p{Mn}+/gu, '$1' )
		.normalize( 'NFC' )
		.replace( /[ßæøþðđħıĸłŋœŧ]/g, ( letter ) => LETTERS[ letter ] )
		.replace( /['‘’ʼ`´]/g, '' )
		.split( /[^\p{L}\p{N}\p{M}]+/u )
		.filter( Boolean );

const isSame = ( a, b ) => a.join( ' ' ) === b.join( ' ' );

function isSamePlayer( a, b ) {
	const [ short, long ] = [ a, b ]
		.sort( ( one, other ) => one.length - other.length )
		.map( ( words ) => words.slice( 0, -1 ) );
	return short.every( ( word ) => {
		while ( long.length ) {
			const other = long.shift();
			const [ letter ] = word;
			const isInitial =
				word === letter || other === Array.from( other )[ 0 ];
			if (
				word === other ||
				( isInitial && letter === Array.from( other )[ 0 ] )
			) {
				return true;
			}
		}
		return false;
	} );
}

/**
 * Find a player by name.
 *
 * @param {string}     name  Name in an entry.
 * @param {string[][]} words Words of each name in the lineup.
 * @return {number[]} Places of the players it can be. Only one place is an answer.
 */
function findPlayer( name, words ) {
	const wanted = getNameWords( name );
	const findAll = ( isMatch ) =>
		words.flatMap( ( other, place ) => ( isMatch( other ) ? place : [] ) );
	if ( ! wanted.length ) {
		return [];
	}
	const exact = findAll( ( other ) => isSame( other, wanted ) );
	return exact.length
		? exact
		: findAll(
				( other ) =>
					other.at( -1 ) === wanted.at( -1 ) &&
					isSamePlayer( wanted, other )
			);
}

const getWords = ( names ) => names.slice( 0, LIMIT ).map( getNameWords );

function getCard( { yellow, red } ) {
	if ( yellow > 1 ) {
		return 'second-yellow';
	}
	if ( yellow && red ) {
		return 'yellow-red';
	}
	return ( yellow && 'yellow' ) || ( red && 'red' ) || '';
}

/**
 * Count the goals and cards of the players in a lineup, and find when they came on
 * and went off.
 *
 * @param {Object[]} events What the entries say about players: side, type, name and
 *                          minute, in the order of play.
 * @param {string}   side   Side of the lineup, or an empty string.
 * @param {string[]} names  Names of the players, substitutes last.
 * @return {Object} Marks keyed by place. See getTypedMarks().
 */
export function countMarks( events, side, names ) {
	const words = getWords( names );
	const found = new Map();
	const counts = {};
	for ( const { type, name, minute } of events.filter(
		( event ) => event.side === side && event.type !== 'score'
	) ) {
		if ( ! found.has( name ) ) {
			found.set( name, findPlayer( name, words ) );
		}
		const [ place, ...others ] = found.get( name );
		if ( place !== undefined && ! others.length ) {
			counts[ place ] ??= {};
			counts[ place ][ type ] = type.startsWith( 'sub-' )
				? minute
				: ( counts[ place ][ type ] ?? 0 ) + 1;
		}
	}
	return Object.fromEntries(
		Object.entries( counts ).map( ( [ place, count ] ) => [
			place,
			{
				goals: count.goal ?? 0,
				ownGoals: count[ 'own-goal' ] ?? 0,
				card: getCard( {
					yellow: count[ 'yellow-card' ] ?? 0,
					red: count[ 'red-card' ] ?? 0,
				} ),
				on: count[ 'sub-on' ] ?? null,
				off: count[ 'sub-off' ] ?? null,
			},
		] )
	);
}

/**
 * Get what was entered for a player by hand: goals, a card, and the minutes in which
 * the player came on and went off. Those are empty when they are not known, and null
 * for a player who did not.
 *
 * @param {Object} player Player.
 * @return {{goals: number, ownGoals: number, card: string, on: ?string, off: ?string}} Marks.
 */
export function getTypedMarks( player ) {
	const count = ( value ) =>
		[ 'number', 'string' ].includes( typeof value )
			? Math.trunc( Math.min( 99, Math.max( 0, Number( value ) || 0 ) ) )
			: 0;
	return {
		goals: count( player?.goals ),
		ownGoals: count( player?.ownGoals ),
		card: CARDS.includes( player?.card ) ? player.card : '',
		on: typeof player?.on === 'string' ? player.on : null,
		off: typeof player?.off === 'string' ? player.off : null,
	};
}

export const hasMarks = ( { goals, ownGoals, card, on, off } ) =>
	goals > 0 || ownGoals > 0 || card !== '' || on !== null || off !== null;

export const getPlayers = ( { players = [], bench = [] } ) => [
	...players,
	...bench,
];

export const hasTypedMarks = ( attributes ) =>
	getPlayers( attributes ).some( ( player ) =>
		hasMarks( getTypedMarks( player ) )
	);

function findSide( team, names ) {
	const wanted = getNameWords( team );
	const teams = names.map( getNameWords );
	const pick = ( isMatch ) =>
		SIDES.filter( ( side, index ) => isMatch( teams[ index ] ) );
	if ( ! wanted.length ) {
		return '';
	}
	const exact = pick( ( words ) => isSame( words, wanted ) );
	const isWithin = ( a, b ) => a.every( ( word ) => b.includes( word ) );
	const found = exact.length
		? exact
		: pick(
				( words ) =>
					words.length > 0 &&
					( isWithin( words, wanted ) || isWithin( wanted, words ) )
			);
	return found.length === 1 ? found[ 0 ] : '';
}

/**
 * Get the side of each lineup in a post: the one that was chosen, or that of its
 * team name, or else the first is home and the second away.
 *
 * @param {Object[]} lineups Attributes of the lineups, in the order of the post.
 * @param {string[]} names   Names for home and away.
 * @return {string[]} "home", "away", or an empty string when nobody can tell.
 */
export function getLineupSides( lineups, names ) {
	const sides = lineups.map( ( { side, teamName } ) =>
		SIDES.includes( side ) ? side : findSide( toText( teamName ), names )
	);
	const isAlone = lineups.length === 1 && toText( lineups[ 0 ].teamName );
	const left = SIDES.filter(
		( side, index ) =>
			! sides.includes( side ) && ! ( isAlone && names[ index ] )
	);
	return sides.map( ( side ) => side || left.shift() || '' );
}

/**
 * Find out why no lineup shows what an entry says about a player.
 *
 * @param {Object}   entry   Entry.
 * @param {Object[]} lineups Lineups that follow the live blog: side and names.
 * @return {string} "team", "nobody" or "several", or an empty string when one does,
 *                  or when there is nothing to show.
 */
export function getPlayerProblem( entry, lineups ) {
	const { kind, team, player, playerOff } = entry;
	// Points of another sport are not shown in a lineup.
	const marks = ( entry.marks ?? [] ).filter(
		( { type } ) => type !== 'score'
	);
	if ( ! marks.length ) {
		const isMissing =
			( player || playerOff ) &&
			! team &&
			[ 'yellow-card', 'red-card', 'substitution' ].includes( kind );
		return isMissing && lineups.length ? 'team' : '';
	}
	const problems = marks.map( ( mark ) => {
		const found = lineups
			.filter( ( { side } ) => side === mark.side )
			.map(
				( { names } ) =>
					findPlayer( mark.name, getWords( names ) ).length
			);
		if ( ! found.length || found.includes( 1 ) ) {
			return '';
		}
		return found.some( Boolean ) ? 'several' : 'nobody';
	} );
	return problems.find( Boolean ) ?? '';
}

/**
 * Whether a yellow card is for a player who has one already.
 *
 * gaffr_add_match_facts() in PHP decides what readers see. This is for an entry that is
 * being written.
 *
 * @param {Object}   entry   Entry that is being written.
 * @param {Object[]} entries Published entries, without this one.
 * @return {boolean} Whether it is.
 */
export function isSecondYellow( entry, entries ) {
	const { kind, team, player } = entry;
	const words = getNameWords( player ?? '' );
	return (
		kind === 'yellow-card' &&
		words.length > 0 &&
		entries.some(
			( other ) =>
				other.kind === kind &&
				other.team === team &&
				isSame( getNameWords( other.player ), words )
		)
	);
}
