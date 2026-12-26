import { Circle, Path, SVG } from '@wordpress/primitives';

import { getLines, getPlaces } from './formation';

const getIcon = ( formation ) => {
	const size = getLines( formation, true ).reduce(
		( sum, count ) => sum + count,
		0
	);
	return (
		<SVG viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg">
			<Path
				fillRule="evenodd"
				clipRule="evenodd"
				d="M9 6h30v36H9zm1 1v34h28V7z"
			/>
			{ getPlaces( formation, true, size ).map( ( { x, y }, index ) => (
				<Circle
					key={ index }
					cx={ 10 + x * 0.28 }
					cy={ 7 + y * 0.34 }
					r="1.75"
				/>
			) ) }
		</SVG>
	);
};

export default [ '4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2' ].map(
	( formation ) => ( {
		name: formation,
		title: formation,
		icon: getIcon( formation ),
		attributes: { formation },
		scope: [ 'block' ],
	} )
);
