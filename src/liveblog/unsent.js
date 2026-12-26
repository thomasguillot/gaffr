import { useSyncExternalStore } from '@wordpress/element';

// Kept here and not in the block, because a request can outlive the block. Each
// entry has its own storage key, so that two tabs do not overwrite each other's.
const lists = new Map();
const listeners = new Set();

const getPrefix = ( key ) => key + '-unsent-';

function read( key ) {
	try {
		return Object.keys( window.localStorage )
			.filter( ( name ) => name.startsWith( getPrefix( key ) ) )
			.sort()
			.map( ( name ) =>
				JSON.parse( window.localStorage.getItem( name ) )
			)
			.filter( ( item ) => item?.entry );
	} catch {
		return [];
	}
}

function getList( key ) {
	if ( ! lists.has( key ) ) {
		lists.set( key, read( key ) );
	}
	return lists.get( key );
}

function setList( key, list ) {
	lists.set( key, list );
	listeners.forEach( ( listener ) => listener() );
}

function subscribe( listener ) {
	listeners.add( listener );
	return () => listeners.delete( listener );
}

/**
 * Keeps an entry that is not known to be published, or replaces the kept one
 * with the same ID.
 *
 * @param {string} key  Draft key of the live blog.
 * @param {Object} item The `entry` and an `id` for it. `after` is the highest
 *                      entry ID when it was sent, or null. `reason` is "failed",
 *                      with a `message`, or "replaced", and is left out while
 *                      there is no answer. `isSending` is true during the
 *                      request, and is not stored: a reload ends the request.
 */
export function keepUnsent( key, item ) {
	const { isSending, ...stored } = item;
	try {
		window.localStorage.setItem(
			getPrefix( key ) + item.id,
			JSON.stringify( stored )
		);
	} catch {}
	setList( key, [
		...getList( key ).filter( ( { id } ) => id !== item.id ),
		item,
	] );
}

export function dropUnsent( key, id ) {
	try {
		window.localStorage.removeItem( getPrefix( key ) + id );
	} catch {}
	setList(
		key,
		getList( key ).filter( ( item ) => item.id !== id )
	);
}

export const useUnsent = ( key ) =>
	useSyncExternalStore( subscribe, () => getList( key ) );

/**
 * Gets the text of an entry without its tags.
 *
 * @param {string} html Entry text.
 * @return {string} Text.
 */
export const getText = ( html ) =>
	new window.DOMParser()
		.parseFromString( html.replace( /<br[^>]*>/g, ' ' ), 'text/html' )
		.body.textContent.replace( /\s+/g, ' ' )
		.trim();

/**
 * Whether an entry arrived after all, though its answer did not.
 *
 * @param {Object}   item    Kept entry.
 * @param {Object[]} entries Published entries.
 * @return {boolean} Whether it is one of them.
 */
export const isPublished = ( item, entries ) =>
	Number.isInteger( item.after ) &&
	entries.some(
		( { id, kind, image, minute, content } ) =>
			id > item.after &&
			kind === item.entry.kind &&
			image === item.entry.image &&
			getText( minute ) === getText( item.entry.minute ) &&
			getText( content ) === getText( item.entry.content )
	);
