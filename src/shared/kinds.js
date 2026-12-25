/**
 * Entry kinds, printed by gaffr_editor_data() in PHP.
 */
export const getKinds = () => window.gaffrEditor?.kinds ?? [];

/**
 * Get the kinds to offer: optional ones only once they are renamed or used.
 *
 * @param {Object} labels  Replacement labels.
 * @param {string} current Kind that is selected.
 * @return {Object[]} Kinds.
 */
export const getOfferedKinds = ( labels = {}, current = '' ) =>
	getKinds().filter(
		( { slug, optional } ) =>
			! optional || labels[ slug ] || slug === current
	);

export function getKindLabel( slug, labels = {} ) {
	return (
		labels[ slug ] ||
		getKinds().find( ( kind ) => kind.slug === slug )?.label ||
		''
	);
}

export function KindChip( { slug, labels } ) {
	const kind = getKinds().find( ( item ) => item.slug === slug );
	if ( ! kind ) {
		return null;
	}
	return (
		<span className={ 'gaffr-chip gaffr-chip--' + slug }>
			<span
				className="gaffr-chip__icon"
				dangerouslySetInnerHTML={ { __html: kind.icon } }
			/>
			<span className="gaffr-chip__label">
				{ getKindLabel( slug, labels ) }
			</span>
		</span>
	);
}
