/**
 * The longest part of a name that is never broken. The scripts that are left out break
 * between any two letters.
 */
const WORD =
	/[^\s\p{Pd}/\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]+/gu;

/**
 * Estimate the width of a word, in letters.
 *
 * @param {string} word Word.
 * @return {number} Letters, with capitals after the first as one and a quarter.
 */
function getWidth( word ) {
	const letters = word.replace( /\p{M}/gu, '' );
	const capitals = letters.match( /\p{Lu}/gu )?.length ?? 0;
	return Array.from( letters ).length + Math.max( 0, capitals - 1 ) / 4;
}

/**
 * Tell how wide a scoreboard has to be for the names next to its score. In a narrower
 * one, each team has a row of its own. See style.scss.
 *
 * CSS cannot know how long a word is, so this estimates it.
 *
 * Mirrors gaffr_get_scoreboard_fit() in includes/blocks/scoreboard.php. Both are tested
 * with tests/fixtures/scoreboard-fit.json.
 *
 * The status does not count, so that the layout stays when it changes to "Half-time". A
 * long status goes on in a second line instead.
 *
 * @param {string[]} names Names of the teams.
 * @param {string}   score Both scores.
 * @param {string}   text  Text before the match, when there is no score.
 * @return {number} From 0, for any width, to 4.
 */
export function getScoreboardFit( names, score, text = '' ) {
	const words = names.flatMap( ( name ) => name.match( WORD ) ?? [] );
	const size = Math.max(
		0,
		// A long text gets a row between the teams.
		text.length > 10 ? 11 : 0,
		...words.map(
			( word ) => getWidth( word ) + Math.max( 0, score.length - 2 ) * 1.2
		)
	);
	return [ 10, 12.5, 14.5, 18 ].filter( ( limit ) => size > limit ).length;
}
