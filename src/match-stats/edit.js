import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';

import getGapStyle from '../shared/gap';
import { Text } from '../shared/text';
import useTabWithin from '../shared/use-tab-within';

const DEFAULT_BLOCK = { name: 'gaffr/match-stat' };

export default function Edit( { attributes, setAttributes } ) {
	const { homeName, awayName } = attributes;
	const innerBlocksProps = useInnerBlocksProps(
		{ className: 'gaffr-match-stats__rows' },
		{ defaultBlock: DEFAULT_BLOCK, directInsert: true }
	);

	return (
		<div
			{ ...useBlockProps( {
				ref: useTabWithin(),
				style: getGapStyle( attributes ),
			} ) }
		>
			<div className="gaffr-match-stats__sides">
				<Text
					identifier="homeName"
					className="gaffr-match-stats__side gaffr-match-stats__side--home"
					label={ __( 'Home team', 'gaffr' ) }
					value={ homeName }
					onChange={ ( value ) =>
						setAttributes( { homeName: value } )
					}
				/>
				<Text
					identifier="awayName"
					className="gaffr-match-stats__side gaffr-match-stats__side--away"
					label={ __( 'Away team', 'gaffr' ) }
					value={ awayName }
					onChange={ ( value ) =>
						setAttributes( { awayName: value } )
					}
				/>
			</div>
			<ul { ...innerBlocksProps } />
		</div>
	);
}
