import { ExternalLink, SelectControl } from '@wordpress/components';
import { createInterpolateElement } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';

import { useLiveblogCompetition } from './follow';

const NEW_URL = addQueryArgs( 'post-new.php', {
	post_type: 'gaffr_competition',
} );

/**
 * Picks a competition.
 *
 * @param {Object}    props
 * @param {number}    props.value        ID of the competition, or 0.
 * @param {?Object[]} props.competitions See useCompetitions().
 * @param {string}    props.none         Label for no competition.
 * @param {string}    props.help         Text under the field. Optional.
 * @param {boolean}   props.isShown      Whether the block shows it, and does not belong to it.
 * @param {Function}  props.onChange     Gets the new ID.
 */
export default function CompetitionSelect( {
	value,
	competitions,
	none,
	help,
	isShown = true,
	onChange,
} ) {
	const fromLiveblog = useLiveblogCompetition();
	const isEmpty = competitions?.length === 0;
	const isKnown = competitions?.some( ( { id } ) => id === value );
	const getHelp = () => {
		if ( isEmpty ) {
			return createInterpolateElement(
				__( 'There is no competition yet. <a>Add one</a>', 'gaffr' ),
				{ a: <ExternalLink href={ NEW_URL } /> }
			);
		}
		return value && competitions && ! isKnown
			? __(
					'This competition is not published, or it was deleted.',
					'gaffr'
				)
			: help;
	};
	return (
		<SelectControl
			__next40pxDefaultSize
			label={ __( 'Competition', 'gaffr' ) }
			help={ getHelp() }
			value={ String( value ) }
			disabled={ ! competitions }
			options={ [
				{
					value: '0',
					label:
						isShown && fromLiveblog
							? __( 'That of the live blog', 'gaffr' )
							: none,
				},
				...( value && competitions && ! isKnown
					? [
							{
								value: String( value ),
								label: __( 'Not available', 'gaffr' ),
							},
						]
					: [] ),
				...( competitions ?? [] ).map( ( { id, title } ) => ( {
					value: String( id ),
					label: title,
				} ) ),
			] }
			onChange={ ( id ) => onChange( Number( id ) ) }
		/>
	);
}
