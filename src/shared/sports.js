export const SOCCER = 'soccer';

/**
 * Get a sport that another plugin adds, printed by gaffr_editor_data() in PHP.
 *
 * @param {string} slug Slug of the sport.
 * @return {?{columns: Array, formations: Object[], field: Object}} The sport. Undefined
 *         for soccer, and for a sport whose plugin is turned off.
 */
export const getSport = ( slug ) =>
	slug === SOCCER ? undefined : window.gaffrEditor?.sports?.[ slug ];

/**
 * Entry kinds, printed by gaffr_editor_data() in PHP.
 */
export const getKinds = () => window.gaffrEditor?.kinds ?? [];

/**
 * Get the kinds that a site has for a sport.
 *
 * @param {string} sport Slug of the sport.
 * @return {Object[]} Kinds.
 */
export const getSportKinds = ( sport ) => {
	const shared = getSport( sport )?.kinds;
	return getKinds().filter(
		( kind ) =>
			! kind.removed &&
			( kind.sport
				? kind.sport === sport
				: ! kind.own || ! shared || shared.includes( kind.slug ) )
	);
};

/**
 * Get the kinds to offer: optional ones only once they are renamed or used, or when the
 * sport lists them.
 *
 * @param {Object} labels  Replacement labels.
 * @param {string} current Kind that is selected.
 * @param {string} sport   Slug of the sport.
 * @return {Object[]} Kinds.
 */
export function getOfferedKinds( labels = {}, current = '', sport = SOCCER ) {
	const kinds = getSportKinds( sport );
	const listed = getSport( sport )?.kinds ?? [];
	return getKinds().filter(
		( kind ) =>
			kind.slug === current ||
			( kinds.includes( kind ) &&
				( ! kind.optional ||
					labels[ kind.slug ] ||
					listed.includes( kind.slug ) ) )
	);
}
