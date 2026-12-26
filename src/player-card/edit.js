import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

import { ImageField } from '../shared/fields';
import getGapStyle from '../shared/gap';
import { Text } from '../shared/text';

const DEFAULT_BLOCK = { name: 'gaffr/player-stat' };

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const { photo, name, number, position, team } = attributes;
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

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
			{ ( isSelected || photo.url ) && (
				<div className="gaffr-player-card__media">
					<ImageField
						className="gaffr-player-card__photo"
						label={ __( 'Photo', 'gaffr' ) }
						value={ photo }
						onChange={ set( 'photo' ) }
						isActive={ isSelected }
					/>
				</div>
			) }
			<div className="gaffr-player-card__body">
				<p className="gaffr-player-card__heading">
					{ ( isSelected || number ) && (
						<Text
							className="gaffr-player-card__number"
							label={ __( 'Number', 'gaffr' ) }
							placeholder="0"
							value={ number }
							onChange={ set( 'number' ) }
						/>
					) }
					<Text
						className="gaffr-player-card__name"
						label={ __( 'Player name', 'gaffr' ) }
						value={ name }
						onChange={ set( 'name' ) }
					/>
				</p>
				{ ( isSelected || position || team ) && (
					<p className="gaffr-player-card__position">
						<Text
							label={ __( 'Position', 'gaffr' ) }
							value={ position }
							onChange={ set( 'position' ) }
						/>
						{ ( isSelected || ( position && team ) ) && ' · ' }
						<Text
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
