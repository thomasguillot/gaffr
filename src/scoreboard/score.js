export const EMPTY = {
	homeScore: '',
	awayScore: '',
	status: '',
	homeScorers: [],
	awayScorers: [],
};

const isFilled = ( value ) =>
	Array.isArray( value ) ? value.some( ( { text } ) => text ) : !! value;

/**
 * Put together what a scoreboard shows, as gaffr_get_match() does in PHP.
 *
 * @param {Object}  sources
 * @param {Object}  sources.counted Counted from the entries.
 * @param {Object}  sources.typed   Typed into the scoreboard.
 * @param {?Object} sources.edited  Set through the live blog. An empty value
 *                                  stands for the counted one.
 * @param {Object}  sources.changes Not saved yet.
 * @return {{score: Object, manual: string[]}} The values, and the fields that do
 *                                             not come from the entries.
 */
export function mergeScore( { counted, typed, edited, changes } ) {
	const score = {};
	const manual = [];
	for ( const key of Object.keys( EMPTY ) ) {
		const byHand = edited?.[ key ] ?? typed[ key ];
		if ( key in changes ) {
			score[ key ] = changes[ key ];
		} else {
			score[ key ] = isFilled( byHand ) ? byHand : counted[ key ];
		}
		if ( isFilled( changes[ key ] ?? byHand ) ) {
			manual.push( key );
		}
	}
	return { score, manual };
}
