import { useBlockProps } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

import { getShare } from './share';
import { Rows, Text } from '../shared/fields';
import useTabWithin from '../shared/use-tab-within';

export default function Edit( { attributes, setAttributes, isSelected } ) {
	const { homeName, awayName, rows } = attributes;

	return (
		<div { ...useBlockProps( { ref: useTabWithin() } ) }>
			<div className="gaffr-match-stats__sides">
				<Text
					className="gaffr-match-stats__side gaffr-match-stats__side--home"
					label={ __( 'Home team', 'gaffr' ) }
					value={ homeName }
					onChange={ ( value ) =>
						setAttributes( { homeName: value } )
					}
				/>
				<Text
					className="gaffr-match-stats__side gaffr-match-stats__side--away"
					label={ __( 'Away team', 'gaffr' ) }
					value={ awayName }
					onChange={ ( value ) =>
						setAttributes( { awayName: value } )
					}
				/>
			</div>
			{ ! isSelected && ! rows.length && (
				<p className="gaffr-ui">
					{ __( 'Select this block to add stats.', 'gaffr' ) }
				</p>
			) }
			<Rows
				className="gaffr-match-stats__rows"
				rows={ rows }
				onChange={ ( value ) => setAttributes( { rows: value } ) }
				newRow={ { label: '', home: '', away: '' } }
				addLabel={ __( 'Add Stat', 'gaffr' ) }
				isActive={ isSelected }
				itemProps={ () => ( { className: 'gaffr-match-stats__row' } ) }
			>
				{ ( row, update ) => (
					<>
						<div className="gaffr-match-stats__values">
							<Text
								className="gaffr-match-stats__value"
								label={ __( 'Home value', 'gaffr' ) }
								placeholder="0"
								value={ row.home }
								onChange={ ( home ) => update( { home } ) }
							/>
							<Text
								className="gaffr-match-stats__label"
								label={ __( 'Stat', 'gaffr' ) }
								placeholder={ __( 'Possession', 'gaffr' ) }
								value={ row.label }
								onChange={ ( label ) => update( { label } ) }
							/>
							<Text
								className="gaffr-match-stats__value"
								label={ __( 'Away value', 'gaffr' ) }
								placeholder="0"
								value={ row.away }
								onChange={ ( away ) => update( { away } ) }
							/>
						</div>
						<div
							className="gaffr-match-stats__bar"
							style={ {
								'--gaffr-share':
									getShare( row.home, row.away ) + '%',
							} }
						/>
					</>
				) }
			</Rows>
		</div>
	);
}
