/**
 * What blocks need to know when they are in the Tabs block of WordPress.
 */

const PANEL = '.wp-block-tab-panel';
const COUNT = 'gaffr-tabs__count';

/**
 * Whether nobody can see an element, because it is in a closed tab.
 *
 * @param {Element} element Element.
 * @return {boolean} Whether it is.
 */
export const isInClosedTab = ( element ) =>
	!! element.closest( PANEL + '[hidden]' );

/**
 * Do something each time that a tab around an element opens.
 *
 * @param {Element}  element  Element.
 * @param {Function} callback Function.
 */
export function onTabOpen( element, callback ) {
	const panel = element.closest( PANEL );
	if ( ! panel ) {
		return;
	}
	new window.MutationObserver( () => {
		if ( ! panel.hidden ) {
			callback();
		}
	} ).observe( panel, { attributeFilter: [ 'hidden' ] } );
}

/**
 * Get the text for a number, from a list that the server has made with the plural forms of the
 * language.
 *
 * @param {string[]} labels For 1, 2 and so on. The last one is for any larger number.
 * @param {number}   count  Number.
 * @return {string} Text, or an empty string for 0.
 */
export const getLabel = ( labels, count ) =>
	labels[ Math.min( count, labels.length ) - 1 ] ?? '';

/**
 * Show after the name of a tab how much is new in it. The number takes the space that is
 * there anyway, so nothing moves.
 *
 * WordPress has no place for this, so it goes into the button. Only tabs with the class
 * "gaffr-tabs" have the space. The button has the same place in its row as the panel, because
 * two match pages in one post have the same IDs twice.
 *
 * @param {Element}  element Element in the tab.
 * @param {number}   count   Number, 0 for nothing.
 * @param {string[]} labels  What is heard after the name for 1, 2 and so on. The last one is
 *                           for any larger number.
 */
export function setTabCount( element, count, labels ) {
	const panel = element.closest( '.gaffr-tabs ' + PANEL );
	const index = panel
		? [ ...panel.parentElement.children ]
				.filter( ( child ) => child.matches( PANEL ) )
				.indexOf( panel )
		: -1;
	const tab = panel
		?.closest( '.wp-block-tabs' )
		.querySelector( '[role="tablist"]' )
		?.querySelectorAll( '[role="tab"]' )[ index ];
	let mark = tab?.querySelector( '.' + COUNT );
	if ( ! tab || ( ! mark && ! count ) ) {
		return;
	}
	if ( ! mark ) {
		mark = document.createElement( 'span' );
		mark.className = COUNT;
		mark.dataset.off = '';
		const [ shown, heard ] = [ 'span', 'span' ].map( ( name ) =>
			document.createElement( name )
		);
		shown.setAttribute( 'aria-hidden', 'true' );
		heard.className = 'screen-reader-text';
		mark.append( shown, heard );
		tab.append( mark );
	}
	mark.toggleAttribute( 'data-off', ! count );
	mark.lastChild.textContent = getLabel( labels, count );
	if ( count ) {
		// Themes set it on the blocks, and the tab is outside of them.
		mark.style.setProperty(
			'--gaffr-accent',
			window
				.getComputedStyle( element )
				.getPropertyValue( '--gaffr-accent' )
		);
		// The old number stays while it fades out.
		mark.firstChild.textContent = count > 9 ? '9+' : count;
		mark.toggleAttribute( 'data-many', count > 9 );
	}
}
