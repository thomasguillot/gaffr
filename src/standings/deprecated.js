import { splitGoals, getGoalDifference, toNumber } from './difference';

/**
 * Give a team its goals for and against in columns of their own.
 *
 * @param {Object} row       Row with "goals", such as "36:18".
 * @param {string} row.goals Goals for and against.
 * @return {Object} New row.
 */
function splitRow( { goals, ...row } ) {
	const [ scored, against ] = splitGoals( goals ) ?? [];
	const next = scored ? { ...row, for: scored, against } : row;
	const { difference, ...others } = next;
	const isSame =
		toNumber( difference ) === toNumber( getGoalDifference( next ) );
	return isSame ? others : next;
}

/**
 * Tables that had goals for and against in one column.
 *
 * @param {Object} metadata Contents of block.json.
 * @return {Object[]} Deprecations.
 */
const getDeprecated = ( metadata ) => [
	{
		attributes: metadata.attributes,
		supports: metadata.supports,
		isEligible: ( { sport = 'soccer', rows = [], hiddenColumns = [] } ) =>
			sport === 'soccer' &&
			( hiddenColumns.includes( 'goals' ) ||
				rows.some( ( { goals } ) => goals !== undefined ) ),
		migrate: ( saved ) => ( {
			...saved,
			rows: saved.rows.map( splitRow ),
			hiddenColumns: saved.hiddenColumns.flatMap( ( key ) =>
				key === 'goals' ? [ 'for', 'against' ] : key
			),
		} ),
		save: () => null,
	},
];

export default getDeprecated;
