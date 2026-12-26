import apiFetch from '@wordpress/api-fetch';
import {
	store as blockEditorStore,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { Notice } from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { useEffect, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';

import getGapStyle from '../shared/gap';
import { KindChip } from '../shared/kinds';
import { TypeLabelSettings } from '../shared/label-settings';
import SourceMenu, { useLiveblogIds } from '../shared/source-menu';
import { Text } from '../shared/text';

const DEFAULT_BLOCK = { name: 'gaffr/timeline-event' };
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

function Events( { attributes, setAttributes, clientId } ) {
	const { homeName, awayName, labels } = attributes;
	const hasSides = useSelect(
		( select ) => {
			const events = select( blockEditorStore ).getBlocks( clientId );
			return (
				! events.length ||
				events.some( ( event ) => event.attributes.side )
			);
		},
		[ clientId ]
	);
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'gaffr-timeline__events' },
		{ defaultBlock: DEFAULT_BLOCK, directInsert: true }
	);

	return (
		<div
			{ ...useBlockProps( {
				className: hasSides ? 'has-sides' : 'has-no-sides',
				style: getGapStyle( attributes ),
			} ) }
		>
			<TypeLabelSettings
				labels={ labels }
				onChange={ ( slug, value ) =>
					setAttributes( { labels: { ...labels, [ slug ]: value } } )
				}
			/>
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
		</div>
	);
}

function KeyEvents( { attributes, postId } ) {
	const { liveblogId } = attributes;
	const ids = useLiveblogIds();
	const { events, labels, error } = useKeyEvents( postId, liveblogId );

	return (
		<div
			{ ...useBlockProps( {
				className: 'has-no-sides',
				style: getGapStyle( attributes ),
			} ) }
		>
			{ ! ids.includes( liveblogId ) && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'The live blog this timeline reads is no longer in the post. Pick another source in the block toolbar.',
						'gaffr'
					) }
				</Notice>
			) }
			{ ! events && error && (
				<Notice status="error" isDismissible={ false }>
					{ error }
				</Notice>
			) }
			{ events?.length === 0 && (
				<p className="gaffr-ui">
					{ __(
						'No key events yet. Pin entries in the live blog to show them here.',
						'gaffr'
					) }
				</p>
			) }
			<ol className="gaffr-timeline__events">
				{ ( events ?? [] ).map( ( event ) => (
					<li
						key={ event.id }
						className="gaffr-timeline__event gaffr-timeline__event--none"
					>
						<span className="gaffr-timeline__minute">
							{ event.minute || event.clock }
						</span>
						<div className="gaffr-timeline__body">
							<KindChip slug={ event.kind } labels={ labels } />
							<span className="gaffr-timeline__text">
								{ toText( event.content ) }
							</span>
						</div>
					</li>
				) ) }
			</ol>
		</div>
	);
}

export default function Edit( props ) {
	const { attributes, setAttributes, context } = props;
	const isLinked = attributes.source === 'liveblog';

	return (
		<>
			<SourceMenu
				value={ isLinked ? attributes.liveblogId : '' }
				onChange={ ( id ) =>
					setAttributes(
						id
							? { source: 'liveblog', liveblogId: id }
							: { source: 'manual' }
					)
				}
			/>
			{ isLinked ? (
				<KeyEvents
					attributes={ attributes }
					postId={ context.postId }
				/>
			) : (
				<Events { ...props } />
			) }
		</>
	);
}
