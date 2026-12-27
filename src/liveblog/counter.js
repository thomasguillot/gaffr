import { speak } from '@wordpress/a11y';
import { Button, TextControl } from '@wordpress/components';
import { useRefEffect } from '@wordpress/compose';
import { useCallback, useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { lineSolid, plus } from '@wordpress/icons';

import { getServerTime } from '../shared/server-time';
import useArrowSteps from '../shared/use-arrow-steps';

// So that two clicks, or one too many, are never seen by readers.
const PAUSE = 1000;

/**
 * Counts laps, or what else the sport has, without an entry.
 *
 * A number that is typed is published with Enter, and when the field is left. Escape goes
 * back to the published one.
 *
 * @param {Object}   props
 * @param {Object}   props.count   Published number, and until when it shows.
 * @param {Object}   props.unit    See getUnit().
 * @param {Function} props.onSave  Publishes a number, with the one it was counted from.
 *                                 Resolves when readers can get it, or rejects.
 * @param {Function} props.onDraft Called with the number that shows, and null once it is
 *                                 published.
 */
export default function Counter( { count, unit, onSave, onDraft } ) {
	// What is not published yet: text, and the number that it was counted from.
	const [ draft, setDraft ] = useState( null );
	const [ progress, setProgress ] = useState( '' );
	const latest = useRef();
	latest.current = { count, draft, onSave };
	const timer = useRef();
	const sending = useRef( null );
	const number = String( ( draft ? draft.text : count.number ) || '' );
	latest.current.say = ( value ) => unit.text.replace( '%s', () => value );

	const change = ( next ) => {
		// The next event can come before the next render.
		latest.current.draft = next;
		setDraft( next );
		setProgress( '' );
		onDraft( next && next.text );
	};
	const publish = useCallback( async () => {
		clearTimeout( timer.current );
		const { draft: sent, count: published, onSave: save } = latest.current;
		// Leaving the field after Enter is not another lap.
		if ( ! sent || sent === sending.current ) {
			return;
		}
		const value = Number( sent.text );
		if ( value > 0 && value !== published.number ) {
			setProgress( 'publishing' );
			sending.current = sent;
			try {
				await save( value, sent.from );
			} catch {
				sending.current = null;
				if ( latest.current.draft === sent ) {
					setProgress( 'failed' );
				}
				return;
			}
			sending.current = null;
			if ( latest.current.draft === sent ) {
				speak(
					sprintf(
						/* translators: %s: what readers see now, such as Lap 42. */
						__( '%s published.', 'gaffr' ),
						latest.current.say( value )
					)
				);
			}
		}
		if ( latest.current.draft === sent ) {
			change( null );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest of everything.
	}, [] );
	// Leaving the block is no reason to lose the last click.
	useEffect( () => () => void publish(), [ publish ] );

	const press = useCallback(
		( by ) => {
			const { count: published, draft: current } = latest.current;
			const shown =
				Number( current ? current.text : published.number ) || 0;
			const next = Math.min( 9999, Math.max( 1, shown + by ) );
			if ( next !== shown ) {
				change( {
					text: String( next ),
					from: current ? current.from : published.number,
				} );
			}
			clearTimeout( timer.current );
			timer.current = setTimeout( publish, PAUSE );
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest of everything.
		[ publish ]
	);
	const ref = useArrowSteps( press );

	// The block editor hears Escape before React does, and takes the focus away. Leaving the
	// field would then publish what was typed by mistake.
	const groupRef = useRefEffect( ( element ) => {
		const onEscape = ( event ) => {
			const { draft: current } = latest.current;
			if (
				event.key === 'Escape' &&
				current &&
				current !== sending.current
			) {
				event.preventDefault();
				event.stopPropagation();
				clearTimeout( timer.current );
				change( null );
			}
		};
		element.addEventListener( 'keydown', onEscape );
		return () => element.removeEventListener( 'keydown', onEscape );
	}, [] );

	const isOld = count.until > 0 && getServerTime() >= count.until;
	const states = {
		waiting: __( 'Not published yet', 'gaffr' ),
		publishing: __( 'Publishing…', 'gaffr' ),
		failed: __( 'Could not be published', 'gaffr' ),
		old: __( 'Readers see “Live” now', 'gaffr' ),
		published: __( 'Published', 'gaffr' ),
	};
	let state = '';
	if ( draft ) {
		state = progress || 'waiting';
	} else if ( number ) {
		state = isOld ? 'old' : 'published';
	}

	return (
		<div
			ref={ groupRef }
			className="gaffr-ui gaffr-counter"
			role="group"
			aria-label={ unit.label }
		>
			<span aria-hidden="true">{ unit.label }</span>
			<Button
				__next40pxDefaultSize
				icon={ lineSolid }
				label={ sprintf(
					/* translators: %s: what is counted, such as Lap. */
					__( '%s: one less', 'gaffr' ),
					unit.label
				) }
				disabled={ Number( number ) <= 1 }
				accessibleWhenDisabled
				onClick={ () => press( -1 ) }
			/>
			<div ref={ ref }>
				<TextControl
					__next40pxDefaultSize
					className="gaffr-counter__number"
					label={ unit.label }
					hideLabelFromVision
					placeholder="–"
					inputMode="numeric"
					autoComplete="off"
					maxLength={ 4 }
					value={ number }
					onChange={ ( text ) => {
						clearTimeout( timer.current );
						change( {
							text: text.replace( /\D/g, '' ),
							from: null,
						} );
					} }
					onBlur={ () => void publish() }
					onKeyDown={ ( event ) => {
						if ( event.key === 'Enter' ) {
							event.preventDefault();
							event.stopPropagation();
							publish();
						}
					} }
				/>
			</div>
			<Button
				__next40pxDefaultSize
				icon={ plus }
				label={ sprintf(
					/* translators: %s: what is counted, such as Lap. */
					__( '%s: one more', 'gaffr' ),
					unit.label
				) }
				onClick={ () => press( 1 ) }
			/>
			{ /* All of them, so that the widest one always holds the room. */ }
			<span className="gaffr-counter__states">
				{ Object.entries( states ).map( ( [ key, text ] ) => (
					<span
						key={ key }
						className={ key === state ? 'is-shown' : undefined }
						aria-hidden={ key !== state }
					>
						{ text }
					</span>
				) ) }
			</span>
		</div>
	);
}
