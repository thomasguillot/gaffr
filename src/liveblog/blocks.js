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

// WordPress numbers these for each page, and the page has the styles for its own.
const NUMBERED_CLASS =
	/^(is-style-.+--|wp-(container|elements|custom-css)-)[\w-]+$/;

const getKey = ( node ) => node.getAttribute?.( KEY ) ?? null;

const getClasses = ( value ) =>
	( value ?? '' )
		.split( /\s+/ )
		.filter( ( name ) => name && ! NUMBERED_CLASS.test( name ) );

// What the server last sent for a node: attributes of an element, or the text. Scripts and
// readers can have changed the node itself since, such as by opening details.
const served = new WeakMap();

const read = ( node ) =>
	node.nodeType === window.Node.ELEMENT_NODE
		? new Map(
				Array.from( node.attributes, ( { name, value } ) => [
					name,
					value,
				] )
			)
		: node.nodeValue;

export function remember( node ) {
	served.set( node, read( node ) );
	node.childNodes.forEach( remember );
}

/**
 * Get the markup of a node without what differs from one answer to the next.
 *
 * @param {Node} node Node.
 * @return {string} Markup to compare.
 */
function getMarkup( node ) {
	const copy = node.cloneNode( true );
	for ( const element of [ copy, ...copy.querySelectorAll( '*' ) ] ) {
		KEPT_ATTRIBUTES.forEach( ( name ) => element.removeAttribute( name ) );
		if ( element.hasAttribute( 'class' ) ) {
			element.setAttribute(
				'class',
				getClasses( element.getAttribute( 'class' ) ).join( ' ' )
			);
		}
	}
	return copy.outerHTML;
}

const markups = new WeakMap();

function rememberBlock( root ) {
	remember( root );
	markups.set( root, getMarkup( root ) );
}

/**
 * Remember the blocks that follow a live blog as the server printed them, before anything
 * on the page changes them.
 */
export const rememberBlocks = () =>
	document
		.querySelectorAll( '[data-gaffr-block]' )
		.forEach( ( root ) => rememberBlock( root ) );

function syncAttributes( element, next ) {
	const before = served.get( element ) ?? read( element );
	const after = read( next );
	served.set( element, after );
	for ( const name of new Set( [ ...before.keys(), ...after.keys() ] ) ) {
		const value = after.get( name );
		if (
			KEPT_ATTRIBUTES.includes( name ) ||
			before.get( name ) === value
		) {
			continue;
		}
		if ( name === 'class' ) {
			const old = getClasses( before.get( name ) );
			const current = getClasses( value );
			element.classList.remove(
				...old.filter( ( item ) => ! current.includes( item ) )
			);
			element.classList.add(
				...current.filter( ( item ) => ! old.includes( item ) )
			);
		} else if ( value === undefined ) {
			element.removeAttribute( name );
		} else {
			element.setAttribute( name, value );
		}
	}
}

function syncNode( node, next ) {
	if ( node.nodeType === window.Node.ELEMENT_NODE ) {
		syncAttributes( node, next );
		syncChildren( node, next );
		return;
	}
	if ( ( served.get( node ) ?? node.nodeValue ) !== next.nodeValue ) {
		node.nodeValue = next.nodeValue;
	}
	served.set( node, next.nodeValue );
}

function move( parent, node, before ) {
	// Keeps the focus, where the browser has it.
	if ( parent.moveBefore ) {
		parent.moveBefore( node, before );
	} else {
		parent.insertBefore( node, before );
	}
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
	const keyed = new Map();
	for ( const child of element.children ) {
		const key = getKey( child );
		if ( key !== null ) {
			keyed.set( key, [ ...( keyed.get( key ) ?? [] ), child ] );
		}
	}
	let current = element.firstChild;
	for ( const child of [ ...next.childNodes ] ) {
		const key = getKey( child );
		let match = key === null ? current : keyed.get( key )?.shift();
		if (
			match?.nodeName !== child.nodeName ||
			( key === null && getKey( match ) !== null )
		) {
			match = null;
		}
		if ( ! match ) {
			remember( child );
			element.insertBefore( child, current );
			continue;
		}
		if ( match === current ) {
			current = current.nextSibling;
		} else {
			move( element, match, current );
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
 * @param {Element}  root     Block.
 * @param {Function} change   Makes the change.
 * @param {Object}   timing   Options of the animation.
 * @param {Function} onRising Gets the parts that go up, and the animation of each. Optional.
 */
export function slide(
	root,
	change,
	timing = { duration: DURATION, easing: 'ease-in-out' },
	onRising
) {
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
	const distances = new Map();
	for ( const [ part, top ] of getTops() ) {
		const total = ( before.get( part ) ?? top ) - top;
		distances.set( part, total );
		// A part inside another one moves along with it.
		const around = part.parentElement.closest( '[' + KEY + ']' );
		const distance = total - ( distances.get( around ) ?? 0 );
		if ( distance ) {
			const animation = part.animate?.(
				[
					{ transform: 'translateY(' + distance + 'px)' },
					{ transform: 'none' },
				],
				timing
			);
			if ( animation && distance > 0 ) {
				onRising?.( part, animation );
			}
		}
	}
}

/**
 * Replace what is only true for a while, such as a lap.
 *
 * @param {string} key Post ID and live blog ID.
 * @param {number} now Time in milliseconds.
 */
export function dropOldText( key, now ) {
	for ( const root of document.querySelectorAll( '[data-gaffr-block]' ) ) {
		if ( root.dataset.gaffrFollows !== key ) {
			continue;
		}
		for ( const element of root.querySelectorAll( '[data-gaffr-until]' ) ) {
			const { gaffrLate = '', gaffrUntil } = element.dataset;
			if (
				now >= Number( gaffrUntil ) * 1000 &&
				element.textContent !== gaffrLate
			) {
				element.textContent = gaffrLate;
			}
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
		if ( ! markups.has( root ) ) {
			rememberBlock( root );
		}
		const markup = getMarkup( next );
		if ( markup === markups.get( root ) ) {
			continue;
		}
		// Empty until now, or from now on.
		if (
			served.get( root ).has( 'hidden' ) !==
				next.hasAttribute( 'hidden' ) ||
			root.nodeName !== next.nodeName
		) {
			rememberBlock( next );
			root.replaceWith( next );
			continue;
		}
		markups.set( root, markup );
		const { ownerDocument } = root;
		const { activeElement } = ownerDocument;
		const change = () => syncNode( root, next );
		if ( isStill ) {
			change();
		} else {
			slide( root, change );
		}
		if (
			activeElement !== ownerDocument.activeElement &&
			root.contains( activeElement )
		) {
			activeElement.focus( { preventScroll: true } );
		}
	}
}
