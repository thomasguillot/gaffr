import { BlockControls, useBlockProps } from '@wordpress/block-editor';
import {
	Flex,
	FlexBlock,
	FlexItem,
	Popover,
	TextControl,
	ToolbarButton,
} from '@wordpress/components';
import { useMergeRefs, useRefEffect } from '@wordpress/compose';
import { useEffect, useRef, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';

import { getResults } from '../results';

export default function Edit( {
	attributes,
	setAttributes,
	context,
	isSelected,
} ) {
	const { result, opponent, score } = attributes;
	const labels = context[ 'gaffr/resultLabels' ] ?? {};
	const results = getResults();
	const getLetter = ( key ) => labels[ key ] || results[ key ]?.[ 0 ] || '–';
	const getName = ( key ) =>
		labels[ key + 'Name' ] ||
		results[ key ]?.[ 1 ] ||
		__( 'No result yet', 'gaffr' );

	const [ anchor, setAnchor ] = useState( null );
	const [ isOpen, setIsOpen ] = useState( false );
	const [ isEntered, setIsEntered ] = useState( false );
	const opponentRef = useRef();

	useEffect( () => {
		setIsOpen( isSelected );
		setIsEntered( false );
	}, [ isSelected ] );

	useEffect( () => {
		if ( isOpen && isEntered ) {
			opponentRef.current?.focus();
		}
	}, [ isOpen, isEntered ] );

	const close = () => {
		setIsOpen( false );
		setIsEntered( false );
		anchor?.focus();
	};

	// A React handler runs after the editor has added a result for Enter.
	const keyboardRef = useRefEffect(
		( node ) => {
			const onKeyDown = ( event ) => {
				if ( event.key === 'Enter' && ! event.shiftKey ) {
					event.preventDefault();
					setIsOpen( true );
					setIsEntered( true );
				} else if ( event.key === 'Escape' && isOpen ) {
					event.preventDefault();
					event.stopPropagation();
					setIsOpen( false );
				}
			};
			node.addEventListener( 'keydown', onKeyDown );
			return () => node.removeEventListener( 'keydown', onKeyDown );
		},
		[ isOpen ]
	);

	const blockProps = useBlockProps( {
		ref: useMergeRefs( [ setAnchor, keyboardRef ] ),
		className: 'gaffr-form-guide__result',
		onClick: () => setIsOpen( true ),
	} );

	return (
		<li { ...blockProps }>
			<BlockControls group="block">
				{ Object.keys( results ).map( ( key ) => (
					<ToolbarButton
						key={ key }
						label={ getName( key ) }
						isPressed={ key === result }
						onClick={ () => setAttributes( { result: key } ) }
					>
						{ getLetter( key ) }
					</ToolbarButton>
				) ) }
			</BlockControls>
			<span
				className={
					'gaffr-form-guide__chip' +
					( result ? ' gaffr-form-guide__chip--' + result : '' )
				}
			>
				<span aria-hidden="true">{ getLetter( result ) }</span>
				<span className="gaffr-visually-hidden">
					{ getName( result ) }
				</span>
			</span>
			{ isSelected && isOpen && anchor && (
				<Popover
					anchor={ anchor }
					className="gaffr-form-guide__popover"
					placement="bottom"
					offset={ 8 }
					shift
					variant="toolbar"
					focusOnMount={ false }
					role="dialog"
					aria-label={ __( 'Match', 'gaffr' ) }
					onClose={ close }
					onFocusOutside={ () => setIsEntered( false ) }
				>
					<form
						onSubmit={ ( event ) => {
							event.preventDefault();
							close();
						} }
					>
						<Flex align="flex-end" gap={ 2 }>
							<FlexBlock>
								<TextControl
									__next40pxDefaultSize
									ref={ opponentRef }
									label={ __( 'Opponent', 'gaffr' ) }
									value={ decodeEntities( opponent ) }
									onChange={ ( value ) =>
										setAttributes( { opponent: value } )
									}
								/>
							</FlexBlock>
							<FlexItem className="gaffr-form-guide__score">
								<TextControl
									__next40pxDefaultSize
									label={ __( 'Score', 'gaffr' ) }
									value={ decodeEntities( score ) }
									onChange={ ( value ) =>
										setAttributes( { score: value } )
									}
								/>
							</FlexItem>
						</Flex>
						<button type="submit" hidden />
					</form>
				</Popover>
			) }
		</li>
	);
}
