/**
 * Updates the blocks of other plugins that follow a live blog.
 */

const KEY = 'data-gaffr-key';
const DURATION = 400;

// The answer is made apart from the page, so its IDs can belong to something else there.
const KEPT_ATTRIBUTES = [
	'id',
	'for',
	'headers',
	'aria-controls',
	'aria-describedby',
	'aria-labelledby',
];

const getKey = ( node ) => node.getAttribute?.( KEY ) ?? null;

function syncAttributes( element, next ) {
	for ( const { name, value } of [ ...next.attributes ] ) {
		if (
			! KEPT_ATTRIBUTES.includes( name ) &&
			element.getAttribute( name ) !== value
		) {
			element.setAttribute( name, value );
		}
	}
	for ( const { name } of [ ...element.attributes ] ) {
		if (
			! KEPT_ATTRIBUTES.includes( name ) &&
			! next.hasAttribute( name )
		) {
			element.removeAttribute( name );
		}
	}
}

function syncNode( node, next ) {
	if ( node.nodeType !== window.Node.ELEMENT_NODE ) {
		if ( node.nodeValue !== next.nodeValue ) {
			node.nodeValue = next.nodeValue;
		}
		return;
	}
	syncAttributes( node, next );
	syncChildren( node, next );
}

/**
 * Make the children of an element like those of another one.
 *
 * Elements stay the same ones where they can, so that the focus, the place on the
 * screen and what a screen reader is at are not lost.
 *
 * @param {Element} element What is on the page.
 * @param {Element} next    What it should be like.
 */
export function syncChildren( element, next ) {
	const keyed = new Map(
		Array.from( element.children )
			.filter( ( child ) => getKey( child ) !== null )
			.map( ( child ) => [ getKey( child ), child ] )
	);
	let current = element.firstChild;
	for ( const child of [ ...next.childNodes ] ) {
		const key = getKey( child );
		let match = key === null ? current : keyed.get( key );
		if (
			match?.nodeName !== child.nodeName ||
			( key === null && getKey( match ) !== null )
		) {
			match = null;
		}
		if ( ! match ) {
			element.insertBefore( child, current );
			continue;
		}
		if ( match === current ) {
			current = current.nextSibling;
		} else {
			element.insertBefore( match, current );
		}
		syncNode( match, child );
	}
	while ( current ) {
		const { nextSibling } = current;
		current.remove();
		current = nextSibling;
	}
}

/**
 * Let the parts that change places slide there.
 *
 * @param {Element}  root   Block.
 * @param {Function} change Makes the change.
 */
function slide( root, change ) {
	const getTops = () =>
		new Map(
			Array.from( root.querySelectorAll( '[' + KEY + ']' ), ( part ) => [
				part,
				part.getBoundingClientRect().top -
					root.getBoundingClientRect().top,
			] )
		);
	const before = getTops();
	change();
	for ( const [ part, top ] of getTops() ) {
		const distance = ( before.get( part ) ?? top ) - top;
		if ( distance ) {
			part.animate?.(
				[
					{ transform: 'translateY(' + distance + 'px)' },
					{ transform: 'none' },
				],
				{ duration: DURATION, easing: 'ease-in-out' }
			);
		}
	}
}

/**
 * Update the blocks on the page that follow a live blog.
 *
 * @param {string}  key     Post ID and live blog ID.
 * @param {Object}  blocks  HTML keyed by block name, from the updates route.
 * @param {boolean} isStill Whether nothing should move, for somebody who asks for less
 *                          motion or a page that has just been opened.
 */
export function updateBlocks( key, blocks, isStill ) {
	const roots = document.querySelectorAll( '[data-gaffr-block]' );
	for ( const root of roots ) {
		const { gaffrFollows, gaffrBlock } = root.dataset;
		if ( gaffrFollows !== key || ! Object.hasOwn( blocks, gaffrBlock ) ) {
			continue;
		}
		const template = document.createElement( 'template' );
		template.innerHTML = blocks[ gaffrBlock ];
		const next = template.content.firstElementChild;
		if ( ! next ) {
			continue;
		}
		// Empty until now, or from now on.
		if ( root.hidden || next.hidden || root.nodeName !== next.nodeName ) {
			root.replaceWith( next );
			continue;
		}
		const change = () => syncChildren( root, next );
		if ( isStill ) {
			change();
		} else {
			slide( root, change );
		}
	}
}
