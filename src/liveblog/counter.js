import { speak } from '@wordpress/a11y';
import { Button, TextControl } from '@wordpress/components';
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
 * @param {Object}   props
 * @param {Object}   props.count   Published number, and until when it shows.
 * @param {Object}   props.unit    See getUnit().
 * @param {Function} props.onSave  Publishes a number, with the one it was counted from.
 *                                 Resolves when readers can get it.
 * @param {Function} props.onDraft Called with the number that shows, and null once it is
 *                                 published.
 */
export default function Counter( { count, unit, onSave, onDraft } ) {
	// What is not published yet: text, and the number that it was counted from.
	const [ draft, setDraft ] = useState( null );
	const latest = useRef();
	latest.current = { count, draft, onSave };
	const timer = useRef();
	const number = String( ( draft ? draft.text : count.number ) || '' );
	const say = ( value ) => unit.text.replace( '%s', () => value );
	const shownNumber = Number( number );

	const change = ( next ) => {
		// The next event can come before the next render.
		latest.current.draft = next;
		setDraft( next );
		onDraft( next && next.text );
	};
	const publish = useCallback( async () => {
		clearTimeout( timer.current );
		const { draft: sent, count: published, onSave: save } = latest.current;
		if ( ! sent ) {
			return;
		}
		const value = Number( sent.text );
		if ( value > 0 && value !== published.number ) {
			await save( value, sent.from );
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
				speak(
					unit.text.replace( '%s', () => next ),
					'assertive'
				);
			}
			clearTimeout( timer.current );
			timer.current = setTimeout( publish, PAUSE );
		},
		// eslint-disable-next-line react-hooks/exhaustive-deps -- reads the latest of everything.
		[ publish, unit.text ]
	);
	const ref = useArrowSteps( press );

	const isOld = count.until > 0 && getServerTime() >= count.until;
	let state = '';
	if ( draft ) {
		state = __( 'Not published yet', 'gaffr' );
	} else if ( number ) {
		state = isOld
			? __( 'Readers see “Live” now', 'gaffr' )
			: __( 'Published', 'gaffr' );
	}

	return (
		<div
			className="gaffr-ui gaffr-counter"
			role="group"
			aria-label={ unit.label }
		>
			<span aria-hidden="true">{ unit.label }</span>
			<Button
				__next40pxDefaultSize
				icon={ lineSolid }
				label={ sprintf(
					/* translators: %s: what comes before, such as Lap 41. */
					__( 'Back: %s', 'gaffr' ),
					say( Math.max( 1, shownNumber - 1 ) )
				) }
				disabled={ shownNumber <= 1 }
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
						} else if ( event.key === 'Escape' && draft ) {
							event.stopPropagation();
							clearTimeout( timer.current );
							change( null );
						}
					} }
				/>
			</div>
			<Button
				__next40pxDefaultSize
				icon={ plus }
				label={ sprintf(
					/* translators: %s: what comes next, such as Lap 43. */
					__( 'Next: %s', 'gaffr' ),
					say( shownNumber + 1 )
				) }
				onClick={ () => press( 1 ) }
			/>
			<span className="gaffr-counter__state">{ state }</span>
		</div>
	);
}
