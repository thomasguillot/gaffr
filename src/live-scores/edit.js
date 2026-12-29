import {
	BlockIcon,
	InspectorControls,
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Notice,
	PanelBody,
	Placeholder,
	Spinner,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';

import CompetitionSelect from '../shared/competition-select';
import { useCompetitions } from '../shared/competitions';
import { useLiveblogCompetition } from '../shared/follow';
import { liveScoresIcon } from '../shared/icons';
import useServerHTML from '../shared/server-html';

// An example for the inserter and for the styles of the site.
function Preview() {
	const games = [
		[ __( 'FT', 'gaffr' ), 'Fort Adeline', 1, 'Bell River', 0 ],
		[ '71′', 'Lakemont Athletic', 1, 'Port Ellery', 2 ],
	];
	return (
		<>
			<p className="gaffr-live-scores__caption">
				<span className="gaffr-live-scores__title">
					Seaboard League
				</span>
				<span className="gaffr-live-scores__round">
					{ sprintf(
						/* translators: %s: number of a round in a league. */
						__( 'Matchday %s', 'gaffr' ),
						'18'
					) }
				</span>
			</p>
			<ul className="gaffr-live-scores__games">
				{ games.map( ( [ status, home, first, away, second ] ) => (
					<li className="gaffr-live-scores__game" key={ home }>
						<span className="gaffr-live-scores__status">
							{ status }
						</span>
						<span className="gaffr-live-scores__teams">
							<span className="gaffr-live-scores__name gaffr-live-scores__name--home">
								{ home }
							</span>
							<span className="gaffr-live-scores__digits gaffr-live-scores__digits--home">
								{ first }
							</span>
							<span className="gaffr-live-scores__between">
								–
							</span>
							<span className="gaffr-live-scores__name gaffr-live-scores__name--away">
								{ away }
							</span>
							<span className="gaffr-live-scores__digits gaffr-live-scores__digits--away">
								{ second }
							</span>
						</span>
					</li>
				) ) }
			</ul>
		</>
	);
}

export default function Edit( {
	attributes,
	setAttributes,
	context: { postId },
} ) {
	const { showPostponed, showLinks } = attributes;
	const fromLiveblog = useLiveblogCompetition();
	const competition = attributes.competition || fromLiveblog;
	const isPreview = useSelect(
		( select ) => !! select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);
	const competitions = useCompetitions( ! isPreview );
	const { element, isLoading, error } = useServerHTML(
		'gaffr/live-scores',
		{ competition, showPostponed, showLinks },
		postId,
		! isPreview && competition > 0
	);
	const blockProps = useBlockProps( {
		className: Array.from( element?.classList ?? [] )
			.filter( ( name ) => name.startsWith( 'has-no-' ) )
			.join( ' ' ),
	} );
	const choose = ( id ) => setAttributes( { competition: id } );

	if ( isPreview ) {
		return (
			<div { ...blockProps }>
				<Preview />
			</div>
		);
	}
	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Settings', 'gaffr' ) }>
					<CompetitionSelect
						value={ attributes.competition }
						competitions={ competitions }
						none={ __( 'Choose a competition', 'gaffr' ) }
						help={ __(
							'Shows the round that is on, or else the next one.',
							'gaffr'
						) }
						onChange={ choose }
					/>
					<ToggleControl
						label={ __( 'Show postponed matches', 'gaffr' ) }
						checked={ showPostponed }
						onChange={ ( value ) =>
							setAttributes( { showPostponed: value } )
						}
					/>
					<ToggleControl
						label={ __( 'Link to live blogs', 'gaffr' ) }
						checked={ showLinks }
						onChange={ ( value ) =>
							setAttributes( { showLinks: value } )
						}
					/>
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ ! competition && (
					<Placeholder
						icon={ <BlockIcon icon={ liveScoresIcon } /> }
						label={ __( 'Live Scores', 'gaffr' ) }
						instructions={ __(
							'The scores of all matches of a round, up to date while they are played.',
							'gaffr'
						) }
					>
						<CompetitionSelect
							value={ 0 }
							competitions={ competitions }
							none={ __( 'Choose a competition', 'gaffr' ) }
							onChange={ choose }
						/>
					</Placeholder>
				) }
				{ competition > 0 && isLoading && <Spinner /> }
				{ competition > 0 && ! isLoading && ! element && (
					<Notice status="warning" isDismissible={ false }>
						{ error ||
							__(
								'Readers see nothing here, because the competition is not published.',
								'gaffr'
							) }
					</Notice>
				) }
				{ competition > 0 && element && (
					<div
						className="gaffr-live-scores__server"
						inert=""
						dangerouslySetInnerHTML={ {
							__html: element.innerHTML,
						} }
					/>
				) }
			</div>
		</>
	);
}
