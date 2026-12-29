export const SOCCER = 'soccer';

/**
 * Get a sport that another plugin adds, printed by gaffr_editor_data() in PHP.
 *
 * @param {string} slug Slug of the sport.
 * @return {?{units: Object, columns: Array, formations: Object[], field: Object}} The sport. Undefined
 *         for soccer, and for a sport whose plugin is turned off.
 */
export const getSport = ( slug ) =>
	! slug || slug === SOCCER
		? undefined
		: window.gaffrEditor?.sports?.[ slug ];

/**
 * Get what a live blog counts in place of minutes, such as laps.
 *
 * Mirrors gaffr_get_unit() in PHP.
 *
 * @param {string} sport Slug of the sport.
 * @param {string} slug  Slug of the unit. The first one without it.
 * @return {Object|undefined} label, text, help and lasts. Undefined for minutes.
 */
export const getUnit = ( sport, slug ) => {
	const units = getSport( sport )?.units ?? {};
	return units[ slug ] ?? Object.values( units )[ 0 ];
};

/**
 * Get what an entry shows for its minute.
 *
 * Mirrors gaffr_get_time_label() in PHP. The server knows the unit only once the post is
 * saved with the block.
 *
 * @param {Object}           entry        Entry.
 * @param {string}           entry.minute What was typed.
 * @param {string}           entry.label  What the server shows for it.
 * @param {Object|undefined} unit         See getUnit().
 * @return {string} A number as the sport says it, such as "Lap 23", or the label.
 */
export const getTimeLabel = ( { minute, label }, unit ) =>
	unit && /^\p{Nd}+$/u.test( minute )
		? unit.text.replace( '%s', () => minute )
		: label;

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

/**
 * Whether a new entry of a kind is a key event without anybody choosing that: one that changes
 * the score, or that says so itself, such as a red card.
 *
 * @param {string} slug Kind slug.
 * @return {boolean} Whether it is.
 */
export function isKeyKind( slug ) {
	const kind = getKinds().find( ( item ) => item.slug === slug );
	return kind?.points > 0 || !! kind?.keyEvent;
}
