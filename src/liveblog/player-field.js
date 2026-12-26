import { speak } from '@wordpress/a11y';
import {
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalInputControl as InputControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalInputControlPrefixWrapper as InputControlPrefixWrapper,
} from '@wordpress/components';
import { useDebounce, useInstanceId, useRefEffect } from '@wordpress/compose';
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

const LIMIT = 8;

/**
 * A text field that suggests players. Any other name can be typed too, which
 * ComboboxControl does not allow; the rest works in the same way.
 *
 * @param {Object}   props
 * @param {string}   props.label       Label, shown as the placeholder without a prefix.
 * @param {string}   props.prefix      Short label that stays in the field. Optional.
 * @param {string}   props.value       Player.
 * @param {Function} props.onChange    Called with the new player.
 * @param {Object[]} props.suggestions What to fill in, and a label when that is not enough.
 */
export default function PlayerField( {
	label,
	prefix,
	value,
	onChange,
	suggestions,
} ) {
	const id = useInstanceId( PlayerField, 'gaffr-player' );
	const [ isOpen, setIsOpen ] = useState( false );
	const [ active, setActive ] = useState( -1 );
	const debouncedSpeak = useDebounce( speak, 500 );

	const getMatches = ( typed ) => {
		const wanted = typed.trim().toLowerCase();
		return suggestions
			.filter( ( item ) => item.value.toLowerCase().includes( wanted ) )
			.slice( 0, LIMIT );
	};
	const matches = getMatches( value );
	const isExpanded =
		isOpen &&
		matches.length > 0 &&
		! ( matches.length === 1 && matches[ 0 ].value === value );

	const close = () => {
		setIsOpen( false );
		setActive( -1 );
	};
	const choose = ( item ) => {
		onChange( item.value );
		close();
		speak( __( 'Item selected.', 'gaffr' ), 'assertive' );
	};

	// The block editor goes to another block with these keys, unless it finds them
	// handled. It hears them before React does.
	const ref = useRefEffect( ( element ) => {
		const keepInField = ( event ) => {
			if ( event.key === 'ArrowDown' || event.key === 'ArrowUp' ) {
				event.preventDefault();
			}
		};
		element.addEventListener( 'keydown', keepInField );
		return () => element.removeEventListener( 'keydown', keepInField );
	}, [] );

	const onKeyDown = ( event ) => {
		if ( event.key === 'ArrowDown' || event.key === 'ArrowUp' ) {
			event.stopPropagation();
			const step = event.key === 'ArrowDown' ? 1 : -1;
			setIsOpen( true );
			if ( matches.length ) {
				const from = active < 0 && step < 0 ? 0 : active;
				setActive( ( from + step + matches.length ) % matches.length );
			}
		} else if ( isExpanded && event.key === 'Escape' ) {
			event.preventDefault();
			event.stopPropagation();
			close();
		} else if (
			isExpanded &&
			event.key === 'Enter' &&
			! event.metaKey &&
			! event.ctrlKey &&
			matches[ active ]
		) {
			event.preventDefault();
			event.stopPropagation();
			choose( matches[ active ] );
		}
	};

	return (
		<div className="gaffr-entry-form__player" ref={ ref }>
			<InputControl
				__next40pxDefaultSize
				label={ label }
				hideLabelFromVision
				placeholder={ prefix ? undefined : label }
				prefix={
					prefix && (
						<InputControlPrefixWrapper>
							<span className="gaffr-entry-form__prefix">
								{ prefix }
							</span>
						</InputControlPrefixWrapper>
					)
				}
				maxLength={ 80 }
				autoComplete="off"
				role="combobox"
				aria-autocomplete="list"
				aria-expanded={ isExpanded }
				aria-controls={ id }
				aria-activedescendant={
					isExpanded && active >= 0 ? id + '-' + active : undefined
				}
				value={ value }
				onChange={ ( next = '' ) => {
					onChange( next );
					setActive( -1 );
					setIsOpen( true );
					const { length } = getMatches( next );
					debouncedSpeak(
						length
							? sprintf(
									/* translators: %d: number of players. */
									_n(
										'%d player found, use up and down arrow keys to navigate.',
										'%d players found, use up and down arrow keys to navigate.',
										length,
										'gaffr'
									),
									length
								)
							: __( 'No players found.', 'gaffr' ),
						'polite'
					);
				} }
				onFocus={ () => setIsOpen( true ) }
				onBlur={ close }
				onKeyDown={ onKeyDown }
			/>
			<ul
				id={ id }
				role="listbox"
				aria-label={ __( 'Suggestions', 'gaffr' ) }
				hidden={ ! isExpanded }
			>
				{ isExpanded &&
					matches.map( ( item, index ) => (
						// The field has the focus and handles the keys.
						// eslint-disable-next-line jsx-a11y/click-events-have-key-events
						<li
							key={ item.value }
							id={ id + '-' + index }
							role="option"
							aria-selected={ index === active }
							onMouseDown={ ( event ) => event.preventDefault() }
							onMouseEnter={ () => setActive( index ) }
							onClick={ () => choose( item ) }
						>
							{ item.value }
							{ item.label && <small>{ item.label }</small> }
						</li>
					) ) }
			</ul>
		</div>
	);
}
