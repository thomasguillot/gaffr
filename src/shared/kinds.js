import { tag } from '@wordpress/icons';
import { G, SVG } from '@wordpress/primitives';

import { getKinds } from './sports';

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
 * Get what entries of a kind ask for besides a team and a player, for a block of another
 * plugin that follows the live blog.
 *
 * @param {string} slug Kind slug.
 * @return {{subject: string, value: string}} Labels of the fields. Empty for none.
 */
export const getExtraFields = ( slug ) => {
	const kind = getKinds().find( ( item ) => item.slug === slug );
	return { subject: kind?.subject ?? '', value: kind?.value ?? '' };
};

/**
 * Whether play starts with an entry of a kind, such as a kickoff.
 *
 * @param {string} slug Kind slug.
 * @return {boolean} Whether it does.
 */
export const startsPlay = ( slug ) => getPeriod( slug ) === 'start';

/**
 * Get whether a period starts or ends with an entry of a kind.
 *
 * @param {string} slug Kind slug.
 * @return {string|undefined} "start" or "end". Empty for neither, undefined for no kind.
 */
export const getPeriod = ( slug ) =>
	getKinds().find( ( kind ) => kind.slug === slug )?.period;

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
