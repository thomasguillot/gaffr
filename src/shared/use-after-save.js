import { useSelect } from '@wordpress/data';
import { useEffect, useRef } from '@wordpress/element';

/**
 * Do something each time that saving the post ends.
 *
 * @param {Function} callback Function.
 */
export default function useAfterSave( callback ) {
	const isSaving = useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		return !! editor?.isSavingPost?.() && ! editor.isAutosavingPost();
	}, [] );
	const wasSaving = useRef( false );
	useEffect( () => {
		if ( wasSaving.current && ! isSaving ) {
			callback();
		}
		wasSaving.current = isSaving;
	}, [ isSaving, callback ] );
}
