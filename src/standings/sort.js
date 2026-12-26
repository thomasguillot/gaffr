import { getGoalDifference } from './difference';

const toNumber = ( value ) =>
	parseFloat(
		String( value ?? '' )
			.replace( '−', '-' )
			.replace( ',', '.' )
	) || 0;

/**
 * Sort teams by points, then by goal difference, typed or worked out. Teams level on both keep
 * their order.
 *
 * @param {Object[]} rows Rows of the table.
 * @return {Object[]} Sorted copy.
 */
export function sortRows( rows ) {
	return [ ...rows ].sort(
		( a, b ) =>
			toNumber( b.points ) - toNumber( a.points ) ||
			toNumber( b.difference || getGoalDifference( b ) ) -
				toNumber( a.difference || getGoalDifference( a ) )
	);
}
