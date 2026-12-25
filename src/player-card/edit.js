import { useBlockProps } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

import { ImageField, Rows, Text } from '../shared/fields';
import useTabWithin from '../shared/use-tab-within';

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const { photo, name, number, position, team, stats } = attributes;
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	return (
		<div { ...useBlockProps( { ref: useTabWithin() } ) }>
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
				<Rows
					as="div"
					itemAs="div"
					className="gaffr-player-card__stats"
					rows={ stats }
					onChange={ set( 'stats' ) }
					newRow={ { label: '', value: '' } }
					addLabel={ __( 'Add Stat', 'gaffr' ) }
					isActive={ isSelected }
					itemProps={ () => ( {
						className: 'gaffr-player-card__stat',
					} ) }
				>
					{ ( row, update ) => (
						<>
							<Text
								className="gaffr-player-card__stat-label"
								label={ __( 'Stat', 'gaffr' ) }
								placeholder={ __( 'Games', 'gaffr' ) }
								value={ row.label }
								onChange={ ( label ) => update( { label } ) }
							/>
							<Text
								className="gaffr-player-card__stat-value"
								label={ __( 'Value', 'gaffr' ) }
								placeholder="0"
								value={ row.value }
								onChange={ ( value ) => update( { value } ) }
							/>
						</>
					) }
				</Rows>
			</div>
		</div>
	);
}
