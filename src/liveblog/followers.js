/**
 * Updates the scoreboards and timelines that follow a live blog.
 */

export const setHTML = ( element, html ) => {
	// The browser rewrites entities and self-closing tags, so both sides of the
	// comparison have to be serialized by it.
	const template = document.createElement( 'template' );
	template.innerHTML = html;
	if ( element.innerHTML !== template.innerHTML ) {
		element.innerHTML = html;
	}
	element.hidden = html === '';
};

/**
 * Show whether the match is on.
 *
 * @param {Element} root  Scoreboard.
 * @param {string}  state "scheduled", "live" or "ended".
 */
function updateScoreboardState( root, state ) {
	const isLive = state === 'live';
	root.classList.remove( 'is-scheduled', 'is-live', 'is-ended' );
	root.classList.add( 'is-' + state );
	root.querySelector( '.gaffr-scoreboard__dot' ).hidden = ! isLive;
	root.querySelector( '.gaffr-scoreboard__live' ).hidden = ! isLive;
}

/**
 * Fill in a scoreboard printed by gaffr_render_scoreboard().
 *
 * @param {Element} root  Scoreboard.
 * @param {Object}  score Score from the updates route.
 * @return {string} The score as a sentence if it changed, or an empty string.
 */
function updateScoreboard( root, score ) {
	const part = ( name ) => root.querySelector( '.gaffr-scoreboard__' + name );
	const hasScore = score.home !== '' || score.away !== '';
	const digits = root.querySelectorAll( '.gaffr-scoreboard__digits' );
	const hasChanged =
		digits[ 0 ].textContent !== score.home ||
		digits[ 1 ].textContent !== score.away;

	part( 'versus' ).hidden = hasScore;
	part( 'score' ).hidden = ! hasScore;
	part( 'sentence' ).hidden = ! hasScore;
	part( 'sentence' ).textContent = root.dataset.gaffrSentence.replace(
		/\{(home|away)\}/g,
		( match, side ) => score[ side ]
	);
	digits[ 0 ].textContent = score.home;
	digits[ 1 ].textContent = score.away;

	part( 'status' ).hidden = score.status === '';
	setHTML( part( 'status-text' ), score.status );

	setHTML( part( 'scorers--home' ), score.homeScorers );
	setHTML( part( 'scorers--away' ), score.awayScorers );
	part( 'details' ).hidden = ! ( score.homeScorers + score.awayScorers );

	return hasScore && hasChanged ? part( 'sentence' ).textContent : '';
}

const find = ( block, key ) =>
	Array.from(
		document.querySelectorAll(
			'.wp-block-gaffr-' + block + '[data-gaffr-follows]'
		)
	).filter( ( element ) => element.dataset.gaffrFollows === key );

export const hasTimeline = ( key ) => find( 'timeline', key ).length > 0;

/**
 * Update everything on the page that follows a live blog.
 *
 * @param {Element} liveblog The live blog.
 * @param {string}  key      Post ID and live blog ID.
 * @param {Object}  data     Response from the updates route.
 * @return {string[]} The scores that changed, as sentences.
 */
export function updateFollowers( liveblog, key, data ) {
	const timelines = find( 'timeline', key );
	if ( typeof data.timeline === 'string' ) {
		for ( const timeline of timelines ) {
			setHTML( timeline.querySelector( 'ol' ), data.timeline );
			timeline.hidden = data.timeline === '';
		}
	}
	const scoreboards = find( 'scoreboard', key );
	scoreboards.forEach( ( scoreboard ) =>
		updateScoreboardState( scoreboard, data.state )
	);
	const scores = data.score
		? scoreboards.map( ( scoreboard ) =>
				updateScoreboard( scoreboard, data.score )
			)
		: [];
	for ( const [ kind, label ] of Object.entries( data.labels ) ) {
		const selector =
			'.gaffr-chip--' + window.CSS.escape( kind ) + ' .gaffr-chip__label';
		for ( const root of [ liveblog, ...timelines ] ) {
			root.querySelectorAll( selector ).forEach( ( element ) => {
				if ( element.textContent !== label ) {
					element.textContent = label;
				}
			} );
		}
	}
	return Array.from( new Set( scores ) ).filter( Boolean );
}
