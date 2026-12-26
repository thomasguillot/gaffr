import { RichText, store as blockEditorStore } from '@wordpress/block-editor';
import { useInstanceId } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';

/**
 * A plain-text field edited where it is shown.
 *
 * Any other prop goes to `RichText`, such as `onRemove`.
 *
 * @param {Object} props
 * @param {string} props.label       Accessible name.
 * @param {string} props.placeholder Placeholder. The label by default.
 */
export function Text( { label, placeholder = label, ...props } ) {
	const id = useInstanceId( Text, 'gaffr-text' );
	return (
		<RichText
			identifier={ id }
			tagName="span"
			allowedFormats={ [] }
			withoutInteractiveFormatting
			disableLineBreaks
			aria-label={ label }
			placeholder={ placeholder }
			{ ...props }
		/>
	);
}

/**
 * Get an `onRemove` for the fields of a child block, so that Backspace removes
 * the block once all of its fields are empty.
 *
 * @param {string}   clientId Client ID of the block.
 * @param {string[]} values   Values of all the block's fields.
 * @return {Function|undefined} The callback, or undefined while a field has text.
 */
export function useRemoveWhenEmpty( clientId, values ) {
	const { removeBlock } = useDispatch( blockEditorStore );
	return values.some( Boolean ) ? undefined : () => removeBlock( clientId );
}
