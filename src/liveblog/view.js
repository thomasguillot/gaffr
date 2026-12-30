/**
 * Keeps a live blog up to date on a page a reader has open.
 *
 * Entries arrive as HTML rendered by the server, which the Interactivity API
 * has no directive to insert, so this is a plain module without dependencies.
 */

import { dropOldText, rememberBlocks, updateBlocks } from './blocks';
import {
	dropOldMinute,
	hasTimeline,
	setHTML,
	updateFollowers,
} from './followers';
import { announce, getAnnouncer } from '../shared/announcer';
import {
	getLabel,
	isInClosedTab,
	onTabOpen,
	setTabCount,
} from '../shared/tabs';
import {
	createTimer,
	getClockOffset,
	getDelay,
	getPause,
	getUpdates,
	SLOW_INTERVAL,
} from './polling';

const RECONNECT_SPREAD = 3000;

const timer = createTimer();
const pace = Math.random();

// Authors can write any element with any data attribute, but not a script.
const apiRoot = JSON.parse(
	document.querySelector(
		'script[type="application/json"]#wp-script-module-data-gaffr-liveblog-view-script-module'
	)?.textContent ?? '{}'
).root;

const prefersReducedMotion = () =>
	window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;

// Themes can print a lang attribute that is not a valid language tag.
function relativeTimeFormat( options ) {
	try {
		return new Intl.RelativeTimeFormat(
			document.documentElement.lang || undefined,
			options
		);
	} catch {
		return new Intl.RelativeTimeFormat( undefined, options );
	}
}

function setUp( root ) {
	const config = JSON.parse( root.dataset.gaffrLiveblog );
	const part = ( name ) => root.querySelector( '.gaffr-liveblog__' + name );
	const feed = part( 'feed' );
	const newButton = part( 'new' );
	const moreButton = part( 'more' );
	const keyEvents = part( 'key-events' );

	const pending = new Map();
	// Entries that came while the live blog was in a closed tab.
	const unread = new Set();
	const isNewestFirst = config.order === 'desc';
	let status = root.dataset.status;
	let shown = config.perPage || Infinity;
	let cursor = config.cursor;
	let revision = config.revision ?? 0;
	let errors = 0;
	let took = 0;
	let lastPoll = 0;
	let isPolling = false;
	let isStopped = false;
	// Status that an editor has given the match in its competition, such as "Abandoned".
	let calledOff = '';
	// Time of the server minus that of this device, once an answer has told it.
	let offset;

	const idOf = ( element ) =>
		Number( element.id.replace( 'gaffr-entry-', '' ) );
	const find = ( id ) =>
		Array.from( feed.children ).find( ( item ) => idOf( item ) === id );

	function updateVisibility() {
		Array.from( feed.children ).forEach( ( item, index ) =>
			item.classList.toggle( 'is-beyond', index >= shown )
		);
		// The column has room for the entries that are not shown yet, too.
		feed.dataset.minutes = Array.from(
			new Set(
				Array.from(
					feed.querySelectorAll( '.gaffr-liveblog__minute' ),
					( item ) => item.textContent.replace( /\p{Nd}/gu, '0' )
				)
			)
		).join( '\n' );
		moreButton.hidden = feed.children.length <= shown;
		part( 'empty' ).hidden = feed.children.length > 0 || pending.size > 0;
	}

	/**
	 * Change the feed without moving what is on screen.
	 *
	 * Browsers with scroll anchoring already do this. The others are corrected,
	 * but only for someone who has scrolled into the feed.
	 *
	 * @param {Function} change Makes the change.
	 */
	function keepPosition( change ) {
		if (
			window.CSS?.supports( 'overflow-anchor', 'auto' ) ||
			isInClosedTab( root ) ||
			feed.getBoundingClientRect().top >= 0
		) {
			change();
			return;
		}
		const anchor = Array.from( feed.children ).find(
			( item ) => item.getBoundingClientRect().bottom > 0
		);
		const before = anchor?.getBoundingClientRect().top;
		change();
		if ( anchor?.isConnected ) {
			window.scrollBy( {
				top: anchor.getBoundingClientRect().top - before,
				behavior: 'instant',
			} );
		}
	}

	function toElement( entry ) {
		const template = document.createElement( 'template' );
		template.innerHTML = entry.html;
		return template.content.firstElementChild;
	}

	function insertInOrder( element, entry ) {
		const next = Array.from( feed.children ).find( ( item ) => {
			const date = Number( item.dataset.date );
			const difference =
				date === entry.date
					? idOf( item ) - entry.id
					: date - entry.date;
			return isNewestFirst ? difference < 0 : difference > 0;
		} );
		feed.insertBefore( element, next || null );
	}

	/**
	 * Replace or remove elements without losing the place of someone who uses the
	 * keyboard.
	 *
	 * @param {Element}  container What changes.
	 * @param {Function} change    Makes the change. Returns the elements that can take
	 *                             the focus, the best one first.
	 */
	function keepFocus( container, change ) {
		const focused = root.ownerDocument.activeElement;
		const hadFocus = container.contains( focused );
		const targets = change();
		const isLost = ! focused?.isConnected || container.hidden;
		if ( hadFocus && isLost ) {
			// An entry that takes the place of a deleted one can still be hidden.
			updateVisibility();
			moveFocus( targets, focused.href );
		}
	}

	function moveFocus( targets, href ) {
		const target = targets.find(
			( element ) =>
				element &&
				! element.hidden &&
				! element.classList.contains( 'is-beyond' )
		);
		const link = Array.from( target.querySelectorAll( 'a' ) ).find(
			( element ) => element.href === href
		);
		if ( ! link ) {
			target.tabIndex = -1;
		}
		( link ?? target ).focus( { preventScroll: true } );
	}

	function replaceEntry( existing, entry ) {
		const element = toElement( entry );
		keepFocus( existing, () => {
			if ( Number( existing.dataset.date ) === entry.date ) {
				existing.replaceWith( element );
			} else {
				existing.remove();
				insertInOrder( element, entry );
			}
			return [ element, root ];
		} );
	}

	function removeEntry( existing ) {
		keepFocus( existing, () => {
			const { nextElementSibling, previousElementSibling } = existing;
			existing.remove();
			return [ nextElementSibling, previousElementSibling, root ];
		} );
	}

	function insertPending() {
		const wasComplete = feed.children.length <= shown;
		const inserted = [];
		for ( const entry of pending.values() ) {
			const existing = find( entry.id );
			if ( existing ) {
				replaceEntry( existing, entry );
				continue;
			}
			const element = toElement( entry );
			insertInOrder( element, entry );
			inserted.push( element );
		}
		pending.clear();
		if ( isNewestFirst || wasComplete ) {
			shown += inserted.length;
		}
		return inserted;
	}

	function highlight( elements ) {
		elements.forEach( ( element ) => element.classList.add( 'is-new' ) );
		setTimeout(
			() =>
				elements.forEach( ( element ) =>
					element.classList.remove( 'is-new' )
				),
			4000
		);
	}

	function isReadingFeed() {
		if ( isInClosedTab( root ) ) {
			return false;
		}
		const { top, bottom } = feed.getBoundingClientRect();
		return isNewestFirst
			? top < 0
			: bottom < 0 || feed.children.length > shown;
	}

	const newUpdatesLabel = ( count ) =>
		getLabel( config.strings.newUpdates, count );

	function updateNewButton() {
		newButton.hidden = pending.size === 0;
		if ( pending.size ) {
			newButton.textContent = newUpdatesLabel( pending.size );
		}
	}

	const updateTab = () =>
		// A page from a cache can be from before this text.
		setTabCount( root, unread.size, config.strings.tabNew ?? [] );

	function readTab() {
		if ( ! unread.size ) {
			return;
		}
		if ( ! isNewestFirst ) {
			shown = Infinity;
		}
		updateVisibility();
		highlight( Array.from( unread, find ).filter( Boolean ) );
		unread.clear();
		updateTab();
	}

	// Without an answer, it is at least as late as when the page was made.
	const getNow = () =>
		offset === undefined
			? Math.max(
					Date.now(),
					( config.time ?? 0 ) * 1000 + window.performance.now()
				)
			: Date.now() + offset;

	function updateTime() {
		// An ended one never learns the server's time, and this device can be wrong.
		if ( status === 'ended' && offset === undefined ) {
			return;
		}
		const time = part( 'updated' ).querySelector( 'time' );
		const seconds = ( new Date( time.dateTime ) - getNow() ) / 1000;
		if ( Number.isNaN( seconds ) ) {
			return;
		}
		const units = [
			[ 'second', 60 ],
			[ 'minute', 60 ],
			[ 'hour', 24 ],
			[ 'day', 7 ],
		];
		let value = Math.min( 0, seconds );
		for ( const [ unit, size ] of units ) {
			if ( Math.abs( value ) < size ) {
				const rounded = unit === 'second' ? 0 : Math.trunc( value );
				time.textContent = relativeTimeFormat( {
					numeric: rounded ? 'always' : 'auto',
				} ).format( rounded, unit );
				return;
			}
			value /= size;
		}
	}

	function setStatus( data ) {
		if ( data.status === status ) {
			return false;
		}
		root.classList.remove( 'is-' + status );
		root.classList.add( 'is-' + data.status );
		status = data.status;
		root.dataset.status = status;
		part( 'status-label' ).textContent = data.statusLabel;
		return true;
	}

	const knownIds = () => [
		...Array.from( feed.children, idOf ),
		...pending.keys(),
	];

	/**
	 * Find the entries that no longer exist.
	 *
	 * An entry deleted for good leaves no trace in data.deleted, only a gap in
	 * data.ids.
	 *
	 * @param {Object} data Response.
	 * @return {number[]} Entry IDs.
	 */
	function findGone( data ) {
		const current = new Set( data.ids );
		return knownIds().filter(
			( id ) => ! current.has( id ) || data.deleted.includes( id )
		);
	}

	function isIncomplete( data ) {
		const known = new Set( [
			...knownIds(),
			...data.entries.map( ( { id } ) => id ),
		] );
		return data.ids.some( ( id ) => ! known.has( id ) );
	}

	function apply( data, isFirst ) {
		const messages = [];
		const hasNewStatus = setStatus( data );
		if ( hasNewStatus ) {
			messages.push( data.statusLabel + '.' );
		}
		const { calledOff: isNow = '' } = data;
		if ( isNow !== calledOff && ! isFirst && ( isNow || ! hasNewStatus ) ) {
			messages.push( ( isNow || data.statusLabel ) + '.' );
		}
		calledOff = isNow;

		let added = 0;
		const changes = [];
		for ( const entry of data.entries ) {
			const existing = find( entry.id );
			if ( ! existing ) {
				if ( ! pending.has( entry.id ) ) {
					added++;
				}
				pending.set( entry.id, entry );
			} else if ( existing.dataset.version !== entry.version ) {
				changes.push( () => replaceEntry( existing, entry ) );
			}
		}
		for ( const id of findGone( data ) ) {
			pending.delete( id );
			unread.delete( id );
			const existing = find( id );
			if ( existing ) {
				changes.push( () => {
					if ( ! existing.classList.contains( 'is-beyond' ) ) {
						shown = Math.max(
							config.perPage || Infinity,
							shown - 1
						);
					}
					removeEntry( existing );
				} );
			}
		}

		if ( changes.length ) {
			keepPosition( () => changes.forEach( ( change ) => change() ) );
		}
		if ( pending.size && ! isReadingFeed() ) {
			const inserted = insertPending();
			if ( ! isFirst && isInClosedTab( root ) ) {
				inserted.forEach( ( item ) => unread.add( idOf( item ) ) );
			} else if ( ! isFirst ) {
				highlight( inserted );
			}
		}

		if ( keyEvents && typeof data.keyEvents === 'string' ) {
			keepPosition( () =>
				keepFocus( keyEvents, () => {
					setHTML( keyEvents.querySelector( 'ol' ), data.keyEvents );
					keyEvents.hidden = data.keyEvents === '';
					return [ keyEvents, root ];
				} )
			);
		}

		if ( data.updated ) {
			const time = part( 'updated' ).querySelector( 'time' );
			if ( ! ( new Date( time.dateTime ) >= data.updated * 1000 ) ) {
				time.dateTime = new Date( data.updated * 1000 ).toISOString();
			}
			part( 'updated' ).hidden = false;
			updateTime();
		}

		let scores = [];
		keepPosition( () => {
			scores = updateFollowers( root, config.key, data );
			updateBlocks(
				config.key,
				data.blocks ?? {},
				isFirst || prefersReducedMotion()
			);
		} );
		if ( ! isFirst ) {
			messages.push( ...scores.map( ( score ) => score + '.' ) );
			if ( added ) {
				messages.push( newUpdatesLabel( added ) );
			}
		}
		updateVisibility();
		updateNewButton();
		updateTab();
		announce( messages.join( ' ' ) );
		if ( data.competitions ) {
			// Scores of the round and the table came along. See live-scores/view.js.
			document.dispatchEvent(
				new window.CustomEvent( 'gaffr-competitions', {
					detail: { competitions: data.competitions, isFirst },
				} )
			);
		}
		cursor = data.cursor;
		revision = data.revision;
	}

	function getPacing() {
		const isActive = status === 'live' || status === 'paused';
		const interval = isActive ? config.interval : SLOW_INTERVAL;
		return { interval, errors, took, pace };
	}

	function schedule() {
		timer.clear( poll );
		if ( document.hidden || isStopped || status === 'ended' ) {
			return;
		}
		timer.set( poll, getDelay( getPacing() ) );
	}

	async function request( since ) {
		const url = new URL( apiRoot + config.key + '/updates' );
		url.searchParams.set( 'time', config.timeFormat );
		url.searchParams.set( 'kinds', config.kinds );
		if ( hasTimeline( config.key ) ) {
			url.searchParams.set( 'timeline', 1 );
		}
		if ( since !== undefined ) {
			url.searchParams.set( 'since', since );
		}
		const response = await fetch( url, {
			credentials: 'omit',
			signal: AbortSignal.timeout( 20000 ),
		} );
		offset = getClockOffset( response.headers, Date.now() ) ?? offset;
		if ( response.status === 404 ) {
			return null;
		}
		if ( ! response.ok ) {
			throw new Error( response.status );
		}
		return response.json();
	}

	async function poll() {
		if ( isPolling || isStopped ) {
			return;
		}
		timer.clear( poll );
		isPolling = true;
		const isFirst = ! lastPoll;
		lastPoll = Date.now();
		try {
			const { isGone, data } = await getUpdates( request, {
				revision,
				cursor,
				isIncomplete,
			} );
			isStopped = isGone;
			if ( data ) {
				apply( data, isFirst );
			}
			errors = 0;
		} catch {
			errors = Math.min( errors + 1, 5 );
		} finally {
			took = ( Date.now() - lastPoll ) / 1000;
			dropOldMinute( config.key, getNow(), status === 'paused' );
			dropOldText( config.key, getNow() );
			isPolling = false;
			schedule();
		}
	}

	function resume() {
		tick();
		if ( document.hidden ) {
			timer.clear( poll );
		} else if ( status !== 'ended' ) {
			const pause = getPause( {
				...getPacing(),
				sinceTry: ( Date.now() - lastPoll ) / 1000,
			} );
			if ( ! pause ) {
				poll();
			} else if ( errors ) {
				timer.set( poll, pause );
			} else {
				schedule();
			}
		}
	}

	function focusEntry( element ) {
		element.tabIndex = -1;
		element.focus( { preventScroll: true } );
		element.scrollIntoView( {
			block: 'start',
			behavior: prefersReducedMotion() ? 'auto' : 'smooth',
		} );
	}

	function revealTarget( hash ) {
		const target = Array.from( feed.children ).findIndex(
			( item ) => '#' + item.id === hash
		);
		if ( target >= shown ) {
			shown = target + 1;
			updateVisibility();
			feed.children[ target ].scrollIntoView();
		}
	}

	newButton.addEventListener( 'click', () => {
		const inserted = insertPending();
		if ( ! isNewestFirst ) {
			shown = Infinity;
		}
		updateVisibility();
		updateNewButton();
		highlight( inserted );
		const first = Array.from( feed.children ).find( ( item ) =>
			inserted.includes( item )
		);
		if ( first ) {
			focusEntry( first );
		}
	} );

	moreButton.addEventListener( 'click', () => {
		const next = feed.children[ shown ];
		shown += config.perPage;
		updateVisibility();
		if ( next ) {
			next.tabIndex = -1;
			next.focus( { preventScroll: true } );
		}
	} );

	// A link to an older entry, from anywhere on the page. A tab opens first.
	window.addEventListener( 'hashchange', () =>
		setTimeout( () => {
			if ( find( Number( window.location.hash.split( '-' ).pop() ) ) ) {
				revealTarget( window.location.hash );
			}
		} )
	);
	onTabOpen( root, readTab );

	keyEvents?.addEventListener( 'click', ( event ) => {
		const link = event.target.closest( 'a' );
		if ( link ) {
			const isPending = Array.from( pending.keys() ).some(
				( id ) => link.hash === '#gaffr-entry-' + id
			);
			if ( isPending ) {
				insertPending();
				updateVisibility();
				updateNewButton();
			}
			revealTarget( link.hash );
		}
	} );

	const isPublic =
		apiRoot &&
		config.time &&
		/^\d+\/[a-z0-9-]{8,64}$/.test( config.key ) &&
		status !== 'ended';

	function tick() {
		updateTime();
		// The first answer says what time it is, and this device can be wrong.
		if ( lastPoll || ! isPublic ) {
			dropOldMinute( config.key, getNow(), status === 'paused' );
			dropOldText( config.key, getNow() );
		}
	}

	revealTarget( window.location.hash );
	tick();
	setInterval( tick, 30000 );

	if ( isPublic ) {
		document.addEventListener( 'visibilitychange', resume );
		window.addEventListener( 'online', () => {
			// Not all at once, when a whole train leaves the tunnel.
			setTimeout( () => {
				errors = 0;
				resume();
			}, Math.random() * RECONNECT_SPREAD );
		} );
		window.addEventListener( 'pageshow', ( event ) => {
			if ( event.persisted ) {
				resume();
			}
		} );
		if ( ! document.hidden ) {
			poll();
		}
	}
}

getAnnouncer();
rememberBlocks();
document.querySelectorAll( '[data-gaffr-liveblog]' ).forEach( setUp );
