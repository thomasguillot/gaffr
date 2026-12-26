/**
 * Updates the scoreboards, timelines and lineups that follow a live blog.
 */

import { getScoreboardFit } from '../shared/scoreboard-fit';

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
 * @param {Element} root     Scoreboard.
 * @param {string}  state    "scheduled", "live" or "ended".
 * @param {boolean} isPaused Whether the live blog is paused.
 */
function updateScoreboardState( root, state, isPaused ) {
	const label = root.querySelector( '.gaffr-scoreboard__live' );
	const status = root.querySelector( '.gaffr-scoreboard__status-text' );
	// Halftime in a pause is still live, but "Paused" is not.
	const isLive =
		state === 'live' &&
		! ( isPaused && status.textContent === root.dataset.gaffrLate );
	root.classList.remove( 'is-scheduled', 'is-live', 'is-ended' );
	root.classList.add( 'is-' + state );
	root.querySelector( '.gaffr-scoreboard__dot' ).hidden = ! isLive;
	// The status can say the same, and would be read out twice.
	label.hidden =
		! isLive || status.textContent.trim() === label.textContent.trim();
}

/**
 * Fill in a scoreboard printed by gaffr_render_scoreboard().
 *
 * What was typed into the scoreboard itself stays, unless the same value was
 * set through the live blog since.
 *
 * @param {Element} root  Scoreboard.
 * @param {Object}  score Score from the updates route.
 * @return {string} The score as a sentence if it changed, or an empty string.
 */
function updateScoreboard( root, score ) {
	const part = ( name ) => root.querySelector( '.gaffr-scoreboard__' + name );
	const digits = root.querySelectorAll( '.gaffr-scoreboard__digits' );
	const typed = ( root.dataset.gaffrTyped ?? '' ).split( ' ' );
	const isKept = ( key ) =>
		typed.includes( key ) && ! score.edited.includes( key );
	const values = {
		home: isKept( 'home' ) ? digits[ 0 ].textContent : score.home,
		away: isKept( 'away' ) ? digits[ 1 ].textContent : score.away,
	};
	const hasScore = values.home !== '' || values.away !== '';
	const hasChanged =
		digits[ 0 ].textContent !== values.home ||
		digits[ 1 ].textContent !== values.away;

	part( 'versus' ).hidden = hasScore;
	part( 'score' ).hidden = ! hasScore;
	part( 'sentence' ).hidden = ! hasScore;
	part( 'sentence' ).textContent = root.dataset.gaffrSentence.replace(
		/\{(home|away)\}/g,
		( match, side ) => values[ side ]
	);
	digits[ 0 ].textContent = values.home;
	digits[ 1 ].textContent = values.away;

	if ( ! isKept( 'status' ) ) {
		part( 'status' ).hidden = score.status === '';
		setHTML( part( 'status-text' ), score.status );
		root.dataset.gaffrUntil = score.until;
		root.dataset.gaffrLate = score.late;
	}
	for ( const side of [ 'home', 'away' ] ) {
		if ( ! isKept( side + 'Scorers' ) ) {
			setHTML( part( 'scorers--' + side ), score[ side + 'Scorers' ] );
		}
	}
	const fit = getScoreboardFit(
		Array.from(
			root.querySelectorAll( '.gaffr-scoreboard__name' ),
			( name ) => name.textContent
		),
		values.home + values.away,
		hasScore ? '' : part( 'versus' ).textContent
	);
	if ( fit ) {
		root.dataset.gaffrFit = fit;
	} else {
		delete root.dataset.gaffrFit;
	}
	part( 'details' ).hidden =
		part( 'scorers--home' ).hidden && part( 'scorers--away' ).hidden;

	return hasScore && hasChanged ? part( 'sentence' ).textContent : '';
}

/**
 * Fill in a timeline printed by gaffr_render_timeline().
 *
 * The events come without team names, which each timeline has of its own.
 *
 * @param {Element} root Timeline.
 * @param {string}  html Events.
 */
function updateTimeline( root, html ) {
	const [ home, away ] = Array.from(
		root.querySelectorAll( '.gaffr-timeline__side' ),
		( side ) => side.textContent
	);
	const template = document.createElement( 'template' );
	template.innerHTML = html;
	const teams = template.content.querySelectorAll( '.gaffr-timeline__team' );
	teams.forEach( ( team ) => {
		const isHome = team.closest( '.gaffr-timeline__event--home' );
		team.textContent = ( isHome ? home : away ) + ': ';
	} );
	root.classList.toggle( 'has-sides', teams.length > 0 );
	root.classList.toggle( 'has-no-sides', teams.length === 0 );
	setHTML( root.querySelector( 'ol' ), template.innerHTML );
	root.hidden = html === '';
}

/**
 * Fill in the goals and cards of a lineup printed by gaffr_render_lineup().
 *
 * @param {Element} root  Lineup.
 * @param {Object}  marks HTML keyed by player, for those who have any.
 */
function updateLineup( root, marks ) {
	root.querySelectorAll( '[data-gaffr-player]' ).forEach( ( player ) => {
		const { gaffrPlayer } = player.dataset;
		setHTML(
			player.querySelector( '.gaffr-lineup__marks' ),
			Object.hasOwn( marks, gaffrPlayer ) ? marks[ gaffrPlayer ] : ''
		);
	} );
}

const find = ( block, key ) =>
	Array.from(
		document.querySelectorAll(
			'.wp-block-gaffr-' + block + '[data-gaffr-follows]'
		)
	).filter( ( element ) => element.dataset.gaffrFollows === key );

export const hasTimeline = ( key ) => find( 'timeline', key ).length > 0;

/**
 * Replace a minute that is no longer true with the status of the live blog.
 *
 * @param {string}  key      Post ID and live blog ID.
 * @param {number}  now      Time in milliseconds.
 * @param {boolean} isPaused Whether the live blog is paused.
 */
export function dropOldMinute( key, now, isPaused ) {
	for ( const root of find( 'scoreboard', key ) ) {
		const until = Number( root.dataset.gaffrUntil ?? 0 );
		if ( until && now >= until * 1000 ) {
			root.dataset.gaffrUntil = 0;
			root.querySelector( '.gaffr-scoreboard__status-text' ).textContent =
				root.dataset.gaffrLate;
			updateScoreboardState( root, 'live', isPaused );
		}
	}
}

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
		timelines.forEach( ( timeline ) =>
			updateTimeline( timeline, data.timeline )
		);
	}
	if ( data.lineups ) {
		find( 'lineup', key ).forEach( ( lineup ) =>
			updateLineup( lineup, data.lineups )
		);
	}
	const scoreboards = find( 'scoreboard', key );
	const scores = scoreboards.map( ( scoreboard ) =>
		updateScoreboard( scoreboard, data.score )
	);
	scoreboards.forEach( ( scoreboard ) =>
		updateScoreboardState(
			scoreboard,
			data.state,
			data.status === 'paused'
		)
	);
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
