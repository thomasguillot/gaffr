import apiFetch from '@wordpress/api-fetch';
import {
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
	Warning,
} from '@wordpress/block-editor';
import { createBlock } from '@wordpress/blocks';
import { Button, Notice, Placeholder, Spinner } from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';

import getGapStyle from '../shared/gap';
import { timelineIcon } from '../shared/icons';
import { KindChip } from '../shared/kinds';
import { TypeLabelSettings } from '../shared/label-settings';
import SourceMenu, { useLiveblogIds } from '../shared/source-menu';
import { Text } from '../shared/text';

const EVENT = 'gaffr/timeline-event';
const NOT_LOADED = { events: null, labels: {}, error: '' };

function useKeyEvents( postId, liveblogId ) {
	const [ data, setData ] = useState( NOT_LOADED );

	useEffect( () => {
		setData( NOT_LOADED );
		if ( ! postId || ! liveblogId ) {
			return;
		}
		let isCurrent = true;
		const load = () =>
			apiFetch( {
				path: addQueryArgs(
					'/gaffr/v1/liveblogs/' + postId + '/' + liveblogId,
					{ pinned: 1 }
				),
			} )
				.then( ( { entries, labels } ) => {
					if ( isCurrent ) {
						setData( {
							events: entries
								.filter( ( entry ) => entry.pinned )
								.reverse(),
							labels,
							error: '',
						} );
					}
				} )
				.catch( ( failure ) => {
					if ( isCurrent ) {
						setData( ( current ) => ( {
							...current,
							error: failure.message,
						} ) );
					}
				} );
		load();
		const timer = setInterval( () => ! document.hidden && load(), 10000 );
		return () => {
			clearInterval( timer );
			isCurrent = false;
		};
	}, [ postId, liveblogId ] );

	return data;
}

const toText = ( html ) =>
	decodeEntities(
		html.replace( /<br\s*\/?>/g, ' ' ).replace( /<[^>]+>/g, '' )
	);

/**
 * Print a prime for a typed apostrophe, as gaffr_minute() does in PHP.
 *
 * @param {string} text Minute or text.
 * @return {string} The text.
 */
const toPrime = ( text ) => text.replace( /(\d)['’](?!\p{L})/gu, '$1′' );

function Empty( { clientId, liveblogId, onLink } ) {
	const canInsert = useSelect(
		( select ) =>
			select( blockEditorStore ).canInsertBlockType( EVENT, clientId ),
		[ clientId ]
	);
	const { insertBlock } = useDispatch( blockEditorStore );

	return (
		<Placeholder
			icon={ timelineIcon }
			label={ __( 'Match Timeline', 'gaffr' ) }
			instructions={
				liveblogId
					? __(
							'Add events yourself, or show the key events of the live blog in this post.',
							'gaffr'
						)
					: __( 'Add the key moments of the match.', 'gaffr' )
			}
		>
			<Button
				__next40pxDefaultSize
				variant="primary"
				accessibleWhenDisabled
				disabled={ ! canInsert }
				onClick={ () =>
					insertBlock(
						createBlock( EVENT, { side: 'home' } ),
						0,
						clientId
					)
				}
			>
				{ __( 'Add Event', 'gaffr' ) }
			</Button>
			{ liveblogId && (
				<Button
					__next40pxDefaultSize
					variant="secondary"
					onClick={ () => onLink( liveblogId ) }
				>
					{ __( 'Use Live Blog', 'gaffr' ) }
				</Button>
			) }
		</Placeholder>
	);
}

function Events( {
	attributes,
	setAttributes,
	clientId,
	hasEvents,
	hasSides,
} ) {
	const { homeName, awayName } = attributes;
	const side = useSelect(
		( select ) => {
			const { getBlocks, getSelectedBlockClientId } =
				select( blockEditorStore );
			const events = getBlocks( clientId );
			const selected = getSelectedBlockClientId();
			const event =
				events.find( ( item ) => item.clientId === selected ) ??
				events.at( -1 );
			return event?.attributes.side ?? '';
		},
		[ clientId ]
	);
	const defaultBlock = useMemo(
		() => ( { name: EVENT, attributes: { side } } ),
		[ side ]
	);
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'gaffr-timeline__events' },
		{
			defaultBlock,
			directInsert: true,
			renderAppender: hasEvents ? undefined : false,
		}
	);

	return (
		<>
			{ hasSides && (
				<div className="gaffr-timeline__sides">
					<Text
						identifier="homeName"
						className="gaffr-timeline__side"
						label={ __( 'Home team', 'gaffr' ) }
						value={ homeName }
						onChange={ ( value ) =>
							setAttributes( { homeName: value } )
						}
					/>
					<Text
						identifier="awayName"
						className="gaffr-timeline__side"
						label={ __( 'Away team', 'gaffr' ) }
						value={ awayName }
						onChange={ ( value ) =>
							setAttributes( { awayName: value } )
						}
					/>
				</div>
			) }
			<ol { ...innerBlocksProps } />
		</>
	);
}

function KeyEvents( { clientId, postId, liveblogId, onUnlink } ) {
	const isMissing = ! useLiveblogIds().includes( liveblogId );
	const { events, labels, error } = useKeyEvents( postId, liveblogId );
	const ownEvents = useSelect(
		( select ) => select( blockEditorStore ).getBlockOrder( clientId ),
		[ clientId ]
	);
	const { setBlockEditingMode, unsetBlockEditingMode } =
		useDispatch( blockEditorStore );

	// Keeps the saved events, which are not shown, out of List View.
	useEffect( () => {
		ownEvents.forEach( ( id ) => setBlockEditingMode( id, 'disabled' ) );
		return () => ownEvents.forEach( ( id ) => unsetBlockEditingMode( id ) );
	}, [ ownEvents, setBlockEditingMode, unsetBlockEditingMode ] );

	return (
		<>
			{ isMissing && (
				<Warning
					actions={ [
						<Button
							key="unlink"
							__next40pxDefaultSize
							variant="primary"
							onClick={ onUnlink }
						>
							{ __( 'Enter Events Manually', 'gaffr' ) }
						</Button>,
					] }
				>
					{ __(
						'The live blog for this timeline is no longer in the post.',
						'gaffr'
					) }
				</Warning>
			) }
			{ ! isMissing && ! events?.length && (
				<Placeholder
					icon={ timelineIcon }
					label={ __( 'Match Timeline', 'gaffr' ) }
					instructions={
						events
							? __(
									'No key events yet. Mark entries as key events in the live blog to show them here.',
									'gaffr'
								)
							: undefined
					}
				>
					{ ! events && ! error && <Spinner /> }
					{ ! events && error && (
						<Notice status="error" isDismissible={ false }>
							{ error }
						</Notice>
					) }
				</Placeholder>
			) }
			{ events?.length > 0 && (
				<ol className="gaffr-timeline__events">
					{ events.map( ( event ) => (
						<li
							key={ event.id }
							className="gaffr-timeline__event gaffr-timeline__event--none"
						>
							<span className="gaffr-timeline__minute">
								{ toPrime( event.minute || event.clock ) }
							</span>
							<div className="gaffr-timeline__body">
								<KindChip
									slug={ event.kind }
									labels={ labels }
								/>
								<span className="gaffr-timeline__text">
									{ toPrime( toText( event.content ) ) }
								</span>
							</div>
						</li>
					) ) }
				</ol>
			) }
		</>
	);
}

export default function Edit( props ) {
	const { attributes, setAttributes, clientId, context } = props;
	const { source, liveblogId, labels } = attributes;
	const isLinked = source === 'liveblog';
	const [ firstLiveblogId ] = useLiveblogIds();
	const { hasEvents, hasSides } = useSelect(
		( select ) => {
			const events = select( blockEditorStore ).getBlocks( clientId );
			return {
				hasEvents: events.length > 0,
				hasSides: events.some( ( event ) => event.attributes.side ),
			};
		},
		[ clientId ]
	);
	const ref = useRef();
	const setSource = ( id ) =>
		setAttributes(
			id ? { source: 'liveblog', liveblogId: id } : { source: 'manual' }
		);
	const setSourceInPlace = ( id ) => {
		setSource( id );
		ref.current?.focus();
	};

	return (
		<div
			{ ...useBlockProps( {
				ref,
				className:
					! isLinked && hasSides ? 'has-sides' : 'has-no-sides',
				style: getGapStyle( attributes ),
			} ) }
		>
			<SourceMenu
				value={ isLinked ? liveblogId : '' }
				onChange={ setSource }
			/>
			{ ! isLinked && (
				<TypeLabelSettings
					labels={ labels }
					onChange={ ( slug, value ) =>
						setAttributes( {
							labels: { ...labels, [ slug ]: value },
						} )
					}
				/>
			) }
			{ isLinked && (
				<KeyEvents
					clientId={ clientId }
					postId={ context.postId }
					liveblogId={ liveblogId }
					onUnlink={ () => setSourceInPlace( '' ) }
				/>
			) }
			{ ! isLinked && ! hasEvents && (
				<Empty
					clientId={ clientId }
					liveblogId={ firstLiveblogId }
					onLink={ setSourceInPlace }
				/>
			) }
			{ ! isLinked && (
				<Events
					{ ...props }
					hasEvents={ hasEvents }
					hasSides={ hasSides }
				/>
			) }
		</div>
	);
}
