import {
	BlockIcon,
	MediaPlaceholder,
	useBlockProps,
	useInnerBlocksProps,
} from '@wordpress/block-editor';
import { ExternalLink, Spinner, TextareaControl } from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { image as imageIcon } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';

import getGapStyle from '../shared/gap';
import { toImage } from '../shared/image';
import ImageToolbar from '../shared/image-toolbar';
import { SettingsItem, SettingsPanel } from '../shared/settings-panel';
import { Text } from '../shared/text';

const DEFAULT_BLOCK = { name: 'gaffr/player-stat' };

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const { photo, name, number, position, team } = attributes;
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );
	const [ uploadUrl, setUploadUrl ] = useState( '' );
	const { createErrorNotice } = useDispatch( noticesStore );
	const src = uploadUrl || photo.url;

	const onSelect = ( media ) => {
		const image = toImage( media );
		setUploadUrl( image ? '' : ( media?.url ?? '' ) );
		if ( image ) {
			setAttributes( { photo: image } );
		}
	};

	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'gaffr-player-card__stats' },
		{
			defaultBlock: DEFAULT_BLOCK,
			directInsert: true,
			orientation: 'horizontal',
		}
	);

	return (
		<div { ...useBlockProps( { style: getGapStyle( attributes ) } ) }>
			<ImageToolbar value={ photo } onChange={ set( 'photo' ) } />
			{ photo.url && (
				<SettingsPanel
					attributes={ attributes }
					setAttributes={ setAttributes }
				>
					<SettingsItem
						label={ __( 'Alternative text', 'gaffr' ) }
						hasValue={ ( { photo: { alt } } ) => !! alt }
						reset={ ( { photo: image } ) => ( {
							photo: { ...image, alt: '' },
						} ) }
					>
						<TextareaControl
							label={ __( 'Alternative text', 'gaffr' ) }
							value={ decodeEntities( photo.alt ?? '' ) }
							onChange={ ( alt ) =>
								setAttributes( { photo: { ...photo, alt } } )
							}
							help={
								<>
									<ExternalLink
										href={
											/* translators: a guide to alternative text. Use a translated page if there is one. */
											__(
												'https://www.w3.org/WAI/tutorials/images/decision-tree/',
												'gaffr'
											)
										}
									>
										{ __(
											'Describe the purpose of the image.',
											'gaffr'
										) }
									</ExternalLink>
									<br />
									{ __(
										'Leave empty if decorative.',
										'gaffr'
									) }
								</>
							}
						/>
					</SettingsItem>
				</SettingsPanel>
			) }
			<div className="gaffr-player-card__media">
				{ src && (
					<img
						className="gaffr-player-card__photo"
						src={ src }
						alt={ decodeEntities( photo.alt ?? '' ) }
					/>
				) }
				{ uploadUrl && <Spinner /> }
				<MediaPlaceholder
					icon={ <BlockIcon icon={ imageIcon } /> }
					labels={ {
						title: __( 'Photo', 'gaffr' ),
						instructions: '',
					} }
					allowedTypes={ [ 'image' ] }
					accept="image/*"
					onSelect={ onSelect }
					onError={ ( message ) => {
						setUploadUrl( '' );
						createErrorNotice( message, { type: 'snackbar' } );
					} }
					disableMediaButtons={ !! src }
				/>
			</div>
			<div className="gaffr-player-card__body">
				<p className="gaffr-player-card__heading">
					{ ( isSelected || number ) && (
						<Text
							identifier="number"
							className="gaffr-player-card__number"
							label={ __( 'Number', 'gaffr' ) }
							placeholder="0"
							value={ number }
							onChange={ set( 'number' ) }
						/>
					) }
					<Text
						identifier="name"
						className="gaffr-player-card__name"
						label={ __( 'Player name', 'gaffr' ) }
						value={ name }
						onChange={ set( 'name' ) }
					/>
				</p>
				{ ( isSelected || position || team ) && (
					<p className="gaffr-player-card__position">
						<Text
							identifier="position"
							label={ __( 'Position', 'gaffr' ) }
							value={ position }
							onChange={ set( 'position' ) }
						/>
						{ ( isSelected || ( position && team ) ) && ' · ' }
						<Text
							identifier="team"
							label={ __( 'Team', 'gaffr' ) }
							value={ team }
							onChange={ set( 'team' ) }
						/>
					</p>
				) }
				<div { ...innerBlocksProps } />
			</div>
		</div>
	);
}
