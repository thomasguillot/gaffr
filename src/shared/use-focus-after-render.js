import { placeCaretAtHorizontalEdge } from '@wordpress/dom';
import { useEffect, useRef, useState } from '@wordpress/element';

/**
 * Moves focus to a field that is only there after the next render, such as one
 * in a new row. The caret goes to the end of its text.
 *
 * @return {Array} Ref for the block's wrapper, and a function that gets the
 *                 selector of the field.
 */
export default function useFocusAfterRender() {
	const ref = useRef();
	const [ selector, setSelector ] = useState( null );

	useEffect( () => {
		if ( ! selector ) {
			return;
		}
		const field = ref.current.querySelector( selector );
		if ( field ) {
			placeCaretAtHorizontalEdge( field, true );
		}
		setSelector( null );
	}, [ selector ] );

	return [ ref, setSelector ];
}
