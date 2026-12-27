import { useRefEffect } from '@wordpress/compose';

/**
 * Lets the arrow keys count in a text field.
 *
 * The block editor goes to another block with these keys, unless it finds them handled. It
 * hears them before React does.
 *
 * @param {Function} onStep   Called with 1 or -1. Returns false when there is nothing to
 *                            count, and the keys do what they always do. Undefined for a
 *                            field that does not count.
 * @param {string}   selector Selector of the field.
 * @return {Function} Ref for an element around the field.
 */
export default function useArrowSteps( onStep, selector = 'input' ) {
	return useRefEffect(
		( element ) => {
			if ( ! onStep ) {
				return;
			}
			const onKeyDown = ( event ) => {
				const by = { ArrowUp: 1, ArrowDown: -1 }[ event.key ];
				if (
					by &&
					event.target.matches( selector ) &&
					! event.metaKey &&
					! event.ctrlKey &&
					! event.altKey &&
					! event.shiftKey &&
					onStep( by ) !== false
				) {
					event.preventDefault();
				}
			};
			element.addEventListener( 'keydown', onKeyDown );
			return () => element.removeEventListener( 'keydown', onKeyDown );
		},
		[ onStep, selector ]
	);
}
