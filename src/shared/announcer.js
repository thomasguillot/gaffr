const ID = 'gaffr-announcer';
const DELAY = 100;

/**
 * Get the element whose text screen readers read out when it changes. There is one for the
 * whole page: one in a block is silent while the block is in a closed tab.
 *
 * @return {Element} Element.
 */
export function getAnnouncer() {
	const existing = document.getElementById( ID );
	if ( existing ) {
		return existing;
	}
	const element = document.createElement( 'div' );
	element.id = ID;
	element.setAttribute( 'role', 'status' );
	element.style.cssText =
		'block-size:1px;clip-path:inset(50%);inline-size:1px;overflow:hidden;position:absolute;white-space:nowrap';
	document.body.append( element );
	return element;
}

/**
 * Read a message out. Those that come together, also from another script, are one.
 *
 * @param {string} message Message. Nothing happens without one.
 */
export function announce( message ) {
	if ( ! message ) {
		return;
	}
	const element = getAnnouncer();
	// On the element, because each script of the page has its own copy of this function.
	if ( element.gaffrMessages ) {
		element.gaffrMessages.push( message );
		return;
	}
	element.gaffrMessages = [ message ];
	element.textContent = '';
	setTimeout( () => {
		// A paragraph each, so that there is a pause between them.
		element.replaceChildren(
			...element.gaffrMessages.map( ( text ) => {
				const paragraph = document.createElement( 'p' );
				paragraph.textContent = text;
				return paragraph;
			} )
		);
		element.gaffrMessages = null;
	}, DELAY );
}
