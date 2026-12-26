/**
 * Keeps a live blog up to date on a page a reader has open.
 *
 * Entries arrive as HTML rendered by the server, which the Interactivity API
 * has no directive to insert, so this is a plain module without dependencies.
 */

import { hasTimeline, setHTML, updateFollowers } from './followers';

const SLOW_INTERVAL = 300;
const MAX_INTERVAL = 900;
const MIN_GAP = 5000;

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
	const announcer = part( 'announcer' );
	const keyEvents = part( 'key-events' );

	const pending = new Map();
	const isNewestFirst = config.order === 'desc';
	let status = root.dataset.status;
	let shown = config.perPage || Infinity;
	let cursor = config.cursor;
	let updatedAt = config.time;
	let errors = 0;
	let timer = null;
	let lastPoll = 0;
	let isPolling = false;
	let isStopped = false;

	const idOf = ( element ) =>
		Number( element.id.replace( 'gaffr-entry-', '' ) );
	const find = ( id ) =>
		Array.from( feed.children ).find( ( item ) => idOf( item ) === id );

	function updateVisibility() {
		Array.from( feed.children ).forEach( ( item, index ) =>
			item.classList.toggle( 'is-beyond', index >= shown )
		);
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

	function insertPending() {
		const wasComplete = feed.children.length <= shown;
		const inserted = [];
		for ( const entry of pending.values() ) {
			const element = toElement( entry );
			const existing = find( entry.id );
			if ( existing ) {
				existing.replaceWith( element );
				continue;
			}
			const next = Array.from( feed.children ).find( ( item ) => {
				const date = Number( item.dataset.date );
				const difference =
					date === entry.date
						? idOf( item ) - entry.id
						: date - entry.date;
				return isNewestFirst ? difference < 0 : difference > 0;
			} );
			feed.insertBefore( element, next || null );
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
		const { top, bottom } = feed.getBoundingClientRect();
		return isNewestFirst
			? top < 0
			: bottom < 0 || feed.children.length > shown;
	}

	function newUpdatesLabel( count ) {
		const labels = config.strings.newUpdates;
		return labels[ Math.min( count, labels.length ) - 1 ];
	}

	function updateNewButton() {
		newButton.hidden = pending.size === 0;
		if ( pending.size ) {
			newButton.textContent = newUpdatesLabel( pending.size );
		}
	}

	function announce( messages ) {
		announcer.textContent = '';
		if ( messages.length ) {
			setTimeout( () => {
				announcer.textContent = messages.join( ' ' );
			}, 100 );
		}
	}

	function updateTime() {
		const time = part( 'updated' ).querySelector( 'time' );
		const seconds = ( new Date( time.dateTime ) - Date.now() ) / 1000;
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
		if ( setStatus( data ) ) {
			messages.push( data.statusLabel + '.' );
		}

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
				changes.push( () =>
					existing.replaceWith( toElement( entry ) )
				);
			}
		}
		for ( const id of findGone( data ) ) {
			pending.delete( id );
			const existing = find( id );
			if ( existing ) {
				changes.push( () => {
					if ( ! existing.classList.contains( 'is-beyond' ) ) {
						shown = Math.max(
							config.perPage || Infinity,
							shown - 1
						);
					}
					existing.remove();
				} );
			}
		}

		if ( changes.length ) {
			keepPosition( () => changes.forEach( ( change ) => change() ) );
		}
		if ( pending.size && ! isReadingFeed() ) {
			const inserted = insertPending();
			if ( ! isFirst ) {
				highlight( inserted );
			}
		}

		if ( keyEvents && typeof data.keyEvents === 'string' ) {
			keepPosition( () => {
				setHTML( keyEvents.querySelector( 'ol' ), data.keyEvents );
				keyEvents.hidden = data.keyEvents === '';
			} );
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
		} );
		if ( ! isFirst ) {
			messages.push( ...scores.map( ( score ) => score + '.' ) );
			if ( added ) {
				messages.push( newUpdatesLabel( added ) );
			}
		}
		updateVisibility();
		updateNewButton();
		announce( messages );
		cursor = data.cursor;
	}

	function schedule() {
		clearTimeout( timer );
		if ( document.hidden || isStopped || status === 'ended' ) {
			return;
		}
		const isActive = status === 'live' || status === 'paused';
		const seconds = isActive ? config.interval : SLOW_INTERVAL;
		timer = setTimeout(
			poll,
			Math.min(
				seconds * 2 ** errors,
				Math.max( MAX_INTERVAL, seconds )
			) * 1000
		);
	}

	async function request( since ) {
		const url = new URL( apiRoot + config.key + '/updates' );
		url.searchParams.set( 'time', config.timeFormat );
		url.searchParams.set( 'kinds', config.kinds );
		url.searchParams.set( 'since', since );
		if ( hasTimeline( config.key ) ) {
			url.searchParams.set( 'timeline', 1 );
		}
		// Shared by everyone polling in the same interval, so a cache that
		// ignores max-age still cannot hold an answer for longer than that.
		url.searchParams.set(
			't',
			Math.floor( lastPoll / 1000 / config.interval )
		);
		const response = await fetch( url, {
			credentials: 'omit',
			signal: AbortSignal.timeout( 20000 ),
		} );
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
		clearTimeout( timer );
		isPolling = true;
		const isFirst = ! lastPoll;
		lastPoll = Date.now();
		try {
			let data = await request( cursor );
			if ( data && isIncomplete( data ) ) {
				data = await request( 0 );
			}
			if ( ! data ) {
				isStopped = true;
			} else if ( data.time >= updatedAt ) {
				// An older answer comes from a cache, and the page is ahead of it.
				updatedAt = data.time;
				apply( data, isFirst );
			}
			errors = 0;
		} catch {
			errors = Math.min( errors + 1, 5 );
		} finally {
			isPolling = false;
			schedule();
		}
	}

	function resume() {
		updateTime();
		if ( document.hidden ) {
			clearTimeout( timer );
		} else if ( status !== 'ended' ) {
			if ( Date.now() - lastPoll > MIN_GAP ) {
				poll();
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

	revealTarget( window.location.hash );
	updateTime();
	setInterval( updateTime, 30000 );

	if (
		apiRoot &&
		config.time &&
		/^\d+\/[a-z0-9-]{8,64}$/.test( config.key ) &&
		status !== 'ended'
	) {
		document.addEventListener( 'visibilitychange', resume );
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

document.querySelectorAll( '[data-gaffr-liveblog]' ).forEach( setUp );
