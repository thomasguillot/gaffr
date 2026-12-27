import {
	InspectorControls,
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Notice,
	PanelBody,
	RadioControl,
	Spinner,
	ToggleControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { __ } from '@wordpress/i18n';

import { getColumns } from './columns';
import CompetitionSelect from '../shared/competition-select';
import { findCompetition, useCompetitions } from '../shared/competitions';
import { useLiveblogCompetition } from '../shared/follow';
import useServerHTML from '../shared/server-html';

/**
 * Choose between a table that is typed in the block and one that follows a competition.
 *
 * What was typed stays in the block, so that the choice can be taken back.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Changes them.
 */
export function SourceSettings( { attributes, setAttributes } ) {
	const { source, competition } = attributes;
	const competitions = useCompetitions();
	const fromLiveblog = useLiveblogCompetition();
	const isFollowing = source === 'competition';
	return (
		<InspectorControls>
			<PanelBody title={ __( 'Source', 'gaffr' ) }>
				<RadioControl
					label={ __( 'Table', 'gaffr' ) }
					hideLabelFromVision
					selected={ source }
					options={ [
						{
							value: '',
							label: __( 'Typed in this block', 'gaffr' ),
						},
						{
							value: 'competition',
							label: __( 'Follow a competition', 'gaffr' ),
						},
					] }
					onChange={ ( value ) =>
						setAttributes( {
							source: value,
							...( value &&
								! competition && {
									competition: fromLiveblog
										? 0
										: ( competitions?.[ 0 ]?.id ?? 0 ),
									showMovement: true,
								} ),
						} )
					}
				/>
				{ isFollowing && (
					<CompetitionSelect
						value={ competition }
						competitions={ competitions }
						none={ __( 'Choose a competition', 'gaffr' ) }
						help={ __(
							'Teams, points and zones are set in the competition.',
							'gaffr'
						) }
						onChange={ ( id ) =>
							setAttributes( { competition: id } )
						}
					/>
				) }
			</PanelBody>
		</InspectorControls>
	);
}

/**
 * A table that follows a competition, as readers see it.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Changes them.
 */
export default function FollowingTable( { attributes, setAttributes } ) {
	const {
		source,
		caption,
		labels,
		hiddenColumns,
		showMovement,
		showPlaying,
	} = attributes;
	const fromLiveblog = useLiveblogCompetition();
	const competition = attributes.competition || fromLiveblog;
	const { postId, isPreview } = useSelect(
		( select ) => ( {
			postId: select( 'core/editor' )?.getCurrentPostId?.(),
			isPreview:
				!! select( blockEditorStore ).getSettings().isPreviewMode,
		} ),
		[]
	);
	useCompetitions();
	const { element, isLoading, error } = useServerHTML(
		'gaffr/standings',
		{
			source,
			competition,
			caption,
			labels,
			hiddenColumns,
			showMovement,
			showPlaying,
		},
		Number.isInteger( postId ) ? postId : 0,
		competition > 0
	);
	const blockProps = useBlockProps();
	return (
		<>
			{ ! isPreview && (
				<SourceSettings { ...{ attributes, setAttributes } } />
			) }
			<InspectorControls>
				<PanelBody title={ __( 'Columns', 'gaffr' ) }>
					<ToggleControl
						label={ __( 'Movement', 'gaffr' ) }
						help={ __(
							'Places up or down since the last round.',
							'gaffr'
						) }
						checked={ showMovement }
						onChange={ ( value ) =>
							setAttributes( { showMovement: value } )
						}
					/>
					<ToggleControl
						label={ __( 'Playing now', 'gaffr' ) }
						help={ __(
							'A dot beside teams that are playing.',
							'gaffr'
						) }
						checked={ showPlaying }
						onChange={ ( value ) =>
							setAttributes( { showPlaying: value } )
						}
					/>
					{ getColumns( findCompetition( competition )?.sport ).map(
						( [ key, , full ] ) => (
							<ToggleControl
								key={ key }
								label={ full }
								checked={ ! hiddenColumns.includes( key ) }
								onChange={ ( isShown ) =>
									setAttributes( {
										hiddenColumns: isShown
											? hiddenColumns.filter(
													( item ) => item !== key
												)
											: [ ...hiddenColumns, key ],
									} )
								}
							/>
						)
					) }
				</PanelBody>
			</InspectorControls>
			<div { ...blockProps }>
				{ competition > 0 && isLoading && <Spinner /> }
				{ ( ! competition || ( ! isLoading && ! element ) ) && (
					<Notice status="warning" isDismissible={ false }>
						{ error ||
							( competition
								? __(
										'Readers see nothing here, because the competition is not published or has no teams.',
										'gaffr'
									)
								: __(
										'Choose a competition in the settings of this block, or of the live blog.',
										'gaffr'
									) ) }
					</Notice>
				) }
				{ competition > 0 && element && (
					<div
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
