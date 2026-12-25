import { useRefEffect } from '@wordpress/compose';
import { focus } from '@wordpress/dom';

/**
 * Lets Tab and Shift+Tab move through a block's own fields.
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
			const fields = focus.tabbable.find( node );
			const current = fields.indexOf( event.target );
			if ( current === -1 && event.target !== node ) {
				return;
			}
			const next =
				event.shiftKey && event.target !== node
					? fields[ current - 1 ]
					: ! event.shiftKey && fields[ current + 1 ];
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
