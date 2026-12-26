import { useRefEffect } from '@wordpress/compose';
import { focus } from '@wordpress/dom';

/**
 * Lets Tab and Shift+Tab move through the fields of a block and its child blocks.
 *
 * The editor only does this between form controls. A rich text field is not
 * one, so Tab would leave the block and skip it.
 *
 * @return {Object} Ref for the block's wrapper.
 */
export default function useTabWithin() {
	return useRefEffect( ( node ) => {
		const onKeyDown = ( event ) => {
			if (
				event.key !== 'Tab' ||
				event.defaultPrevented ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey
			) {
				return;
			}
			const all = focus.tabbable.find( node );
			const current = all.indexOf( event.target );
			if (
				current === -1 &&
				( event.shiftKey || event.target !== node )
			) {
				return;
			}
			// Not the wrapper of a child block, when it has fields itself.
			const isField = ( field ) =>
				! field.matches( '[data-block]' ) ||
				! all.some(
					( other ) => other !== field && field.contains( other )
				);
			const next = event.shiftKey
				? all.slice( 0, current ).findLast( isField )
				: all.slice( current + 1 ).find( isField );
			if ( next ) {
				event.preventDefault();
				event.stopPropagation();
				next.focus();
			}
		};
		node.addEventListener( 'keydown', onKeyDown );
		return () => node.removeEventListener( 'keydown', onKeyDown );
	}, [] );
}
