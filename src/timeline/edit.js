import apiFetch from '@wordpress/api-fetch';
import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import { Notice, PanelBody, TextControl } from '@wordpress/components';
import { useEffect, useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';

import { Rows, RowSelect, Text } from '../shared/fields';
import {
	KindChip,
	getKindLabel,
	getKinds,
	getOfferedKinds,
} from '../shared/kinds';
import LiveblogSelect, { useLiveblogIds } from '../shared/liveblog-select';
import useTabWithin from '../shared/use-tab-within';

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

export default function Edit( {
	attributes,
	setAttributes,
	isSelected,
	context,
} ) {
	const { source, liveblogId, homeName, awayName, events, labels } =
		attributes;
	const ids = useLiveblogIds();
	const isLinked = source === 'liveblog';
	const linked = useKeyEvents( context.postId, isLinked ? liveblogId : '' );
	const hasSides =
		! isLinked && ( isSelected || events.some( ( event ) => event.side ) );

	const setSource = ( id ) =>
		setAttributes(
			id ? { source: 'liveblog', liveblogId: id } : { source: 'manual' }
		);

	return (
		<div
			{ ...useBlockProps( {
				ref: useTabWithin(),
				className: [
					hasSides && ! isSelected ? 'has-sides' : 'has-no-sides',
					isSelected && ! isLinked && 'is-editing',
				]
					.filter( Boolean )
					.join( ' ' ),
			} ) }
		>
			<InspectorControls>
				<PanelBody title={ __( 'Events', 'gaffr' ) }>
					<LiveblogSelect
						label={ __( 'Source', 'gaffr' ) }
						help={ __(
							'A timeline can show the key events of a live blog in this post, and stay up to date with it.',
							'gaffr'
						) }
						value={ isLinked ? liveblogId : '' }
						onChange={ setSource }
					/>
				</PanelBody>
				{ ! isLinked && (
					<PanelBody
						title={ __( 'Kind labels', 'gaffr' ) }
						initialOpen={ false }
					>
						{ getKinds().map( ( { slug, label } ) => (
							<TextControl
								__next40pxDefaultSize
								key={ slug }
								label={ label }
								placeholder={ label }
								value={ labels[ slug ] ?? '' }
								onChange={ ( value ) =>
									setAttributes( {
										labels: { ...labels, [ slug ]: value },
									} )
								}
							/>
						) ) }
					</PanelBody>
				) }
			</InspectorControls>

			{ hasSides && (
				<div className="gaffr-timeline__sides">
					<Text
						className="gaffr-timeline__side"
						label={ __( 'Home team', 'gaffr' ) }
						value={ homeName }
						onChange={ ( value ) =>
							setAttributes( { homeName: value } )
						}
					/>
					<Text
						className="gaffr-timeline__side"
						label={ __( 'Away team', 'gaffr' ) }
						value={ awayName }
						onChange={ ( value ) =>
							setAttributes( { awayName: value } )
						}
					/>
				</div>
			) }

			{ isLinked && ! ids.includes( liveblogId ) && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'The live blog this timeline reads is no longer in the post. Pick another source in the block settings.',
						'gaffr'
					) }
				</Notice>
			) }
			{ isLinked && ! linked.events && linked.error && (
				<Notice status="error" isDismissible={ false }>
					{ linked.error }
				</Notice>
			) }
			{ isLinked && linked.events?.length === 0 && (
				<p className="gaffr-ui">
					{ __(
						'No key events yet. Pin entries in the live blog to show them here.',
						'gaffr'
					) }
				</p>
			) }
			{ isLinked && (
				<ol className="gaffr-timeline__events">
					{ ( linked.events ?? [] ).map( ( event ) => (
						<li
							key={ event.id }
							className="gaffr-timeline__event gaffr-timeline__event--none"
						>
							<span className="gaffr-timeline__minute">
								{ event.minute || event.clock }
							</span>
							<div className="gaffr-timeline__body">
								<KindChip
									slug={ event.kind }
									labels={ linked.labels }
								/>
								<span className="gaffr-timeline__text">
									{ toText( event.content ) }
								</span>
							</div>
						</li>
					) ) }
				</ol>
			) }

			{ ! isLinked && ! isSelected && ! events.length && (
				<p className="gaffr-ui">
					{ __( 'Select this block to add events.', 'gaffr' ) }
				</p>
			) }
			{ ! isLinked && (
				<Rows
					as="ol"
					className="gaffr-timeline__events"
					rows={ events }
					onChange={ ( value ) => setAttributes( { events: value } ) }
					newRow={ {
						minute: '',
						kind: 'goal',
						text: '',
						side: 'home',
					} }
					addLabel={ __( 'Add Event', 'gaffr' ) }
					isActive={ isSelected }
					itemProps={ ( event ) => ( {
						className:
							'gaffr-timeline__event gaffr-timeline__event--' +
							( event.side || 'none' ),
					} ) }
				>
					{ ( event, update ) => (
						<>
							<Text
								className="gaffr-timeline__minute"
								label={ __( 'Minute', 'gaffr' ) }
								placeholder={ __( '12’', 'gaffr' ) }
								value={ event.minute }
								onChange={ ( minute ) => update( { minute } ) }
							/>
							<div className="gaffr-timeline__body">
								{ isSelected ? (
									<>
										<RowSelect
											label={ __( 'Side', 'gaffr' ) }
											value={ event.side }
											options={ [
												[
													'home',
													__( 'Home', 'gaffr' ),
												],
												[
													'away',
													__( 'Away', 'gaffr' ),
												],
												[
													'',
													__( 'No side', 'gaffr' ),
												],
											] }
											onChange={ ( side ) =>
												update( { side } )
											}
										/>
										<RowSelect
											label={ __( 'Kind', 'gaffr' ) }
											value={ event.kind }
											options={ [
												[ '', __( 'None', 'gaffr' ) ],
												...getOfferedKinds(
													labels,
													event.kind
												).map( ( { slug } ) => [
													slug,
													getKindLabel(
														slug,
														labels
													),
												] ),
											] }
											onChange={ ( kind ) =>
												update( { kind } )
											}
										/>
									</>
								) : (
									<KindChip
										slug={ event.kind }
										labels={ labels }
									/>
								) }
								<Text
									className="gaffr-timeline__text"
									label={ __( 'What happened', 'gaffr' ) }
									value={ event.text }
									onChange={ ( text ) => update( { text } ) }
								/>
							</div>
						</>
					) }
				</Rows>
			) }
		</div>
	);
}
