/**
 * A result as a colored letter, as gaffr_render_result() prints it.
 *
 * @param {Object}  props
 * @param {string}  props.result   "win", "draw", "loss", or empty for none yet.
 * @param {string}  props.letter   Letter.
 * @param {Element} props.children What is heard. Optional.
 */
export default function Result( { result, letter, children } ) {
	return (
		<span
			className={
				'gaffr-form-guide__chip' +
				( result ? ' gaffr-form-guide__chip--' + result : '' )
			}
		>
			<span aria-hidden="true">{ letter }</span>
			{ children }
		</span>
	);
}
