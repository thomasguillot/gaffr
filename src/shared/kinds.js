import { tag } from '@wordpress/icons';
import { G, SVG } from '@wordpress/primitives';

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
		( { slug, optional, removed } ) =>
			slug === current ||
			( ! removed && ( ! optional || labels[ slug ] ) )
	);

/**
 * Whether entries of a kind can belong to a team and a player.
 *
 * @param {string} slug Kind slug.
 * @return {boolean} Whether they can.
 */
export const hasTeam = ( slug ) =>
	!! getKinds().find( ( kind ) => kind.slug === slug )?.team;

/**
 * Whether entries of a kind count in the score, as a goal does.
 *
 * @param {string} slug Kind slug.
 * @return {boolean} Whether they do.
 */
export const hasPoints = ( slug ) =>
	getKinds().find( ( kind ) => kind.slug === slug )?.points > 0;

/**
 * Whether play starts with an entry of a kind, such as a kick-off.
 *
 * @param {string} slug Kind slug.
 * @return {boolean} Whether it does.
 */
export const startsPlay = ( slug ) =>
	getKinds().find( ( kind ) => kind.slug === slug )?.period === 'start';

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

/**
 * Get a kind's icon for a toolbar button or a menu.
 *
 * @param {string} slug Kind slug.
 * @return {Element} The icon, or a tag for no kind or an unknown one.
 */
export function getKindIcon( slug ) {
	const kind = getKinds().find( ( item ) => item.slug === slug );
	if ( ! kind?.icon ) {
		return tag;
	}
	return (
		<SVG viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
			<G
				dangerouslySetInnerHTML={ {
					// The class would size the icon with the text around it.
					__html: kind.icon.replace( / class="[^"]*"/, '' ),
				} }
			/>
		</SVG>
	);
}
