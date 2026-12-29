/**
 * Keeps live scores and tables of competitions up to date on a page a reader has open.
 *
 * On a page with a live blog that is on, the scores come in its answers. On others the page
 * asks for them, while matches are on.
 */

import { remember, slide, syncChildren } from '../liveblog/blocks';
import {
	createTimer,
	getClockOffset,
	getDelay,
	getPause,
} from '../liveblog/polling';
import { announce, getAnnouncer } from '../shared/announcer';
import { isInClosedTab, onTabOpen, setTabCount } from '../shared/tabs';
import { describe, getWait } from './news';

const DAY = 86400;
const PATIENCE = 900;
const TIMING = { duration: 520, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' };

const timer = createTimer();
const pace = Math.random();
const followed = new Map();

// Authors can write any element with any data attribute, but not a script.
const {
	root: apiRoot,
	movements,
	strings,
} = JSON.parse(
	document.querySelector(
		'script[type="application/json"]#wp-script-module-data-gaffr-live-scores-view-script-module'
	)?.textContent ?? '{}'
);

const prefersReducedMotion = () =>
	window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

// Time of the server minus that of this device, once an answer has told it. Until then it is
// at least as late as when the page was made.
let offset;
let printed = 0;
const getNow = () =>
	offset === undefined
		? Math.max(
				Date.now() / 1000,
				printed + window.performance.now() / 1000
			)
		: ( Date.now() + offset ) / 1000;

const setText = ( element, text ) => {
	if ( element && element.textContent !== text ) {
		element.textContent = text;
	}
};

const setHTML = ( element, html ) => {
	const template = document.createElement( 'template' );
	template.innerHTML = html;
	if ( element && element.innerHTML !== template.innerHTML ) {
		element.innerHTML = html;
	}
};

function updateScores( root, data, here, isStill ) {
	const list = root.querySelector( '.gaffr-live-scores__games' );
	const template = document.createElement( 'template' );
	template.innerHTML = data.scores;
	template.content.querySelectorAll( 'li' ).forEach( ( game ) => {
		if ( here.includes( Number( game.dataset.gaffrKey ) ) ) {
			game.classList.add( 'is-here' );
		}
	} );
	const getDigits = () =>
		Array.from( list.querySelectorAll( '.gaffr-live-scores__digits' ) );
	const before = new Map(
		getDigits().map( ( digits ) => [ digits, digits.textContent ] )
	);
	const change = () => syncChildren( list, template.content );
	if ( isStill ) {
		change();
	} else {
		slide( root, change, TIMING );
		getDigits().forEach( ( digits ) => {
			if (
				before.get( digits ) &&
				before.get( digits ) !== digits.textContent
			) {
				digits.animate?.(
					[
						{
							backgroundColor:
								'color-mix(in oklab, currentcolor 22%, transparent)',
						},
						{ backgroundColor: 'transparent' },
					],
					{ duration: 2400, easing: 'ease-out' }
				);
			}
		} );
	}
	setText( root.querySelector( '.gaffr-live-scores__title' ), data.title );
	setText( root.querySelector( '.gaffr-live-scores__round' ), data.round );
}

const getColumn = ( cell ) =>
	cell.className.match( /^gaffr-standings__(?:column--)?([\w-]+)/ )?.[ 1 ];

function updateRow( tr, row, index ) {
	const part = ( name ) => tr.querySelector( '.gaffr-standings__' + name );
	const position = part( 'position' ).firstChild;
	const number = String( index + 1 );
	if ( position.nodeValue.trim() !== number ) {
		position.nodeValue = number;
	}
	setText( part( 'name' ), row.name );
	for ( const cell of tr.querySelectorAll( 'td' ) ) {
		const text = row.cells[ getColumn( cell ) ];
		if ( text !== undefined ) {
			setText( cell, text || '–' );
		}
	}
	const movement = part( 'movement' );
	if ( movement ) {
		const direction =
			( row.moved > 0 && 'up' ) || ( row.moved < 0 && 'down' ) || 'same';
		const name = 'gaffr-standings__movement--' + direction;
		if ( ! movement.classList.contains( name ) ) {
			movement.className = 'gaffr-standings__movement ' + name;
			movement.querySelector( 'svg' )?.remove();
			movement.insertAdjacentHTML( 'afterbegin', movements[ direction ] );
		}
		setText(
			movement.querySelector( '.gaffr-visually-hidden' ),
			row.movement
		);
	}
	part( 'playing' )?.toggleAttribute( 'data-off', ! row.playing );
	for ( const place of [ 1, 2, 3, 4 ] ) {
		tr.classList.toggle(
			'gaffr-standings__row--zone-' + place,
			row.zone?.[ 0 ] === place
		);
	}
	setText( part( 'zone-name' ), row.zone ? ', ' + row.zone[ 1 ] : '' );
}

/**
 * Get the color behind an element, so that a row can cover the one that it passes.
 *
 * @param {Element} element Element.
 * @return {string} Color.
 */
function getBackground( element ) {
	for ( let parent = element; parent; parent = parent.parentElement ) {
		const { backgroundColor } = window.getComputedStyle( parent );
		if ( ! /^(transparent|rgba\(.*, 0\))$/.test( backgroundColor ) ) {
			return backgroundColor;
		}
	}
	return 'Canvas';
}

function updateTable( root, table, isStill ) {
	const body = root.querySelector( 'tbody' );
	const rows = new Map(
		Array.from( body.children, ( tr ) => [ tr.dataset.gaffrKey, tr ] )
	);
	const part = ( name ) => root.querySelector( '.gaffr-standings__' + name );
	setHTML( part( 'stand' ), table.stand );
	const notes = part( 'notes' );
	setHTML( notes, table.notes );
	notes.hidden = table.notes === '';
	part( 'legend-playing' )?.toggleAttribute( 'data-off', ! table.isLive );
	// Another list of teams needs the page again.
	if (
		table.rows.length !== rows.size ||
		! table.rows.every( ( { id } ) => rows.has( id ) )
	) {
		return;
	}
	const change = () =>
		table.rows.forEach( ( row, index ) => {
			const tr = rows.get( row.id );
			if ( body.children[ index ] !== tr ) {
				body.insertBefore( tr, body.children[ index ] );
			}
			updateRow( tr, row, index );
		} );
	if ( isStill ) {
		change();
		return;
	}
	root.style.setProperty( '--_behind', getBackground( root ) );
	slide( root, change, TIMING, ( tr, animation ) => {
		tr.classList.add( 'is-rising' );
		const drop = () => tr.classList.remove( 'is-rising' );
		animation.finished.then( drop, drop );
	} );
}

const getRoots = ( id ) =>
	Array.from(
		document.querySelectorAll( '[data-gaffr-competition]' )
	).filter(
		( root ) => JSON.parse( root.dataset.gaffrCompetition ).id === id
	);

function apply( competition, data, isFirst ) {
	if ( data.revision < competition.revision ) {
		return;
	}
	const isStill = isFirst || document.hidden || prefersReducedMotion();
	const roots = getRoots( competition.id );
	for ( const root of roots ) {
		if ( root.classList.contains( 'wp-block-gaffr-live-scores' ) ) {
			updateScores( root, data, competition.here, isStill );
		} else if ( data.table ) {
			updateTable( root, data.table, isStill );
		}
	}
	if ( competition.data && ! isFirst ) {
		announce(
			describe( competition.data, data, competition.here, strings )
		);
	}
	competition.data = data;
	competition.revision = data.revision;
	competition.from = data.from;
	competition.until = data.until;
	updateTabs( competition );
}

/**
 * Get the scores of the other matches, to tell which of them are new to a reader.
 *
 * @param {Object} competition Competition.
 * @return {Map<string,string>} Scores by match.
 */
const getOtherScores = ( competition ) =>
	new Map(
		Object.entries( competition.data?.games ?? {} )
			.filter( ( [ id ] ) => ! competition.here.includes( Number( id ) ) )
			.map( ( [ id, { home, away } ] ) => [
				id,
				( home ?? 0 ) + '-' + ( away ?? 0 ),
			] )
	);

/**
 * Count the scores that have changed since the tab with them was open.
 *
 * @param {Object} competition Competition.
 */
function updateTabs( competition ) {
	const now = getOtherScores( competition );
	for ( const root of getRoots( competition.id ) ) {
		if ( ! root.classList.contains( 'wp-block-gaffr-live-scores' ) ) {
			continue;
		}
		if ( ! competition.seen.has( root ) || ! isInClosedTab( root ) ) {
			competition.seen.set( root, now );
		}
		const seen = competition.seen.get( root );
		const changed = [ ...now ].filter(
			( [ id, score ] ) => seen.has( id ) && seen.get( id ) !== score
		);
		setTabCount( root, changed.length, strings.tabNew );
	}
}

/**
 * Whether the answers of a live blog on the page bring the scores.
 *
 * @param {Object} competition Competition.
 * @return {boolean} Whether one that is on has brought some.
 */
const isFedNow = ( competition ) =>
	competition.isFed &&
	!! document.querySelector(
		'[data-gaffr-liveblog]:is([data-status="live"], [data-status="paused"])'
	);

/**
 * Set the time of the next request. Nothing else does, so that every way out of a request
 * leads to a pause.
 *
 * @param {Object} competition Competition.
 */
function schedule( competition ) {
	timer.clear( competition.poll );
	if ( document.hidden || competition.isStopped || competition.isPolling ) {
		return;
	}
	const { from, until, lastNews, lastTry, errors, took } = competition;
	// The live blog waits longer when the site is slow. Asking in between would not help.
	const interval = isFedNow( competition )
		? Math.max( PATIENCE, competition.interval )
		: competition.interval;
	const wait = getWait( {
		from,
		until,
		interval: getDelay( { interval, errors: 0, took, pace } ),
		lastNews,
		now: getNow(),
		// All pages that wait for the same kickoff would ask in the same second.
		spread: pace * competition.interval,
		pause: getPause( {
			interval,
			errors,
			took,
			pace,
			sinceTry: ( Date.now() - lastTry ) / 1000,
		} ),
	} );
	if ( wait !== null ) {
		timer.set( competition.poll, Math.min( wait, DAY ) );
	}
}

async function poll( competition ) {
	competition.isPolling = true;
	competition.lastTry = Date.now();
	const isFirst = ! competition.data;
	try {
		const response = await fetch( apiRoot + competition.id + '/updates', {
			credentials: 'omit',
			signal: AbortSignal.timeout( 20000 ),
		} );
		if ( response.status === 404 ) {
			competition.isStopped = true;
		} else if ( ! response.ok ) {
			throw new Error( response.status );
		} else {
			const data = await response.json();
			offset = getClockOffset( response.headers, Date.now() ) ?? offset;
			apply( competition, data, isFirst );
			competition.lastNews = getNow();
		}
		competition.errors = 0;
	} catch {
		competition.errors = Math.min( competition.errors + 1, 5 );
	} finally {
		competition.took = ( Date.now() - competition.lastTry ) / 1000;
		competition.lastTry = Date.now();
		competition.isPolling = false;
		schedule( competition );
	}
}

function setUp( { id, revision, from, until, interval, here, time } ) {
	printed = Math.max( printed, time ?? 0 );
	const hasLiveblog = document.querySelector(
		'[data-gaffr-liveblog][data-status="live"]'
	);
	const competition = {
		id,
		revision,
		from,
		until,
		interval,
		here: here ?? [],
		data: null,
		// The scores that a reader has seen in each block.
		seen: new Map(),
		errors: 0,
		took: 0,
		lastTry: 0,
		// The first answer of a live blog is on its way.
		lastNews: hasLiveblog ? getNow() - interval + 10 : 0,
	};
	competition.poll = () => poll( competition );
	followed.set( id, competition );
	getRoots( id ).forEach( ( root ) =>
		onTabOpen( root, () => updateTabs( competition ) )
	);
	schedule( competition );
}

if ( apiRoot ) {
	getAnnouncer();
	const roots = document.querySelectorAll( '[data-gaffr-competition]' );
	document
		.querySelectorAll( '.gaffr-live-scores__games' )
		.forEach( remember );
	roots.forEach( ( root ) => {
		const config = JSON.parse( root.dataset.gaffrCompetition );
		if ( Number.isInteger( config.id ) && ! followed.has( config.id ) ) {
			setUp( config );
		}
	} );

	document.addEventListener( 'gaffr-competitions', ( { detail } ) => {
		for ( const [ id, data ] of Object.entries( detail.competitions ) ) {
			const competition = followed.get( Number( id ) );
			if ( competition ) {
				competition.isFed = true;
				competition.lastNews = getNow();
				apply( competition, data, ! competition.data );
				schedule( competition );
			}
		}
	} );
	const resume = () => followed.forEach( schedule );
	document.addEventListener( 'visibilitychange', resume );
	window.addEventListener( 'online', () => {
		// Not all at once, when a whole train leaves the tunnel.
		setTimeout( () => {
			followed.forEach( ( competition ) => {
				competition.errors = 0;
			} );
			resume();
		}, Math.random() * 3000 );
	} );
	window.addEventListener( 'pageshow', ( { persisted } ) => {
		if ( persisted ) {
			resume();
		}
	} );
}
