import {
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	Notice,
	SelectControl,
	Spinner,
	/* eslint-disable @wordpress/no-unsafe-wp-apis -- they have no other names. */
	__experimentalHStack as HStack,
	__experimentalToggleGroupControl as ToggleGroupControl,
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
	/* eslint-enable @wordpress/no-unsafe-wp-apis */
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { dateI18n } from '@wordpress/date';
import { useEffect, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';

import Match, { isLastOne } from './match';
import { AddMatch, PasteTable } from './modals';
import Settings from './settings';
import StartingTable from './starting-table';
import { createTeamId, getTableTime } from './teams';
import { getColumns } from '../standings/columns';
import { getRules, useCompetition } from '../shared/competitions';
import useServerHTML from '../shared/server-html';
import useAfterSave from '../shared/use-after-save';

const FIELD_FORMAT = 'Y-m-d\\TH:i';

function Matches( { competition, hasUnsavedTeams, tableUntil } ) {
	const { data, error, addMatch } = competition;
	const [ isAdding, setIsAdding ] = useState( false );
	const { createNotice } = useDispatch( noticesStore );
	if ( ! data ) {
		return error ? (
			<Notice status="error" isDismissible={ false }>
				{ error.message }
			</Notice>
		) : (
			<Spinner />
		);
	}
	const last = data.matches[ data.matches.length - 1 ];
	return (
		<section aria-label={ data.round || __( 'Matches', 'gaffr' ) }>
			<HStack className="gaffr-competition__head" wrap>
				<h2>{ data.round || __( 'Matches', 'gaffr' ) }</h2>
				<Button
					__next40pxDefaultSize
					variant="secondary"
					disabled={ data.teams.length < 2 }
					accessibleWhenDisabled
					onClick={ () => setIsAdding( true ) }
				>
					{ __( 'Add Match', 'gaffr' ) }
				</Button>
			</HStack>
			{ data.rounds.length > 1 && (
				<SelectControl
					__next40pxDefaultSize
					className="gaffr-competition__rounds"
					label={ __( 'Show', 'gaffr' ) }
					labelPosition="side"
					value={ String( data.number ) }
					options={ data.rounds.map( ( { number, name } ) => ( {
						value: String( number ),
						label: name,
					} ) ) }
					onChange={ ( value ) =>
						competition.setNumber( Number( value ) )
					}
				/>
			) }
			{ error && (
				<Notice status="warning" isDismissible={ false }>
					{ sprintf(
						/* translators: %s: error message. */
						__(
							'The scores here may be old, because the site does not answer. %s',
							'gaffr'
						),
						error.message
					) }
				</Notice>
			) }
			{ ! data.isPublic && (
				<Notice status="info" isDismissible={ false }>
					{ __(
						'Readers see the scores and the table once this competition is published without a password.',
						'gaffr'
					) }
				</Notice>
			) }
			<p className="gaffr-hint">
				{ data.teams.length < 2 || hasUnsavedTeams
					? __(
							'Save the competition to use new teams in matches.',
							'gaffr'
						)
					: __(
							'Scores are published at once. You do not have to save.',
							'gaffr'
						) }
			</p>
			{ data.matches.length > 0 && (
				<ul className="gaffr-matches">
					{ data.matches.map( ( matchup ) => (
						<Match
							key={ matchup.id }
							matchup={ matchup }
							competition={ competition }
							isLast={ isLastOne( matchup, data.matches ) }
						/>
					) ) }
				</ul>
			) }
			{ isAdding && (
				<AddMatch
					data={ data }
					until={ tableUntil }
					kickoff={
						last && last.status === 'scheduled'
							? last.local
							: dateI18n( FIELD_FORMAT, new Date() ).replace(
									/\d\d$/,
									'00'
								)
					}
					onAdd={ async ( matchup ) => {
						const { title, round } = await addMatch( matchup );
						competition.setNumber( round );
						createNotice(
							'info',
							sprintf(
								/* translators: %s: match, such as "Lakemont Athletic v Port Ellery". */
								__( '%s added.', 'gaffr' ),
								title
							),
							{ id: 'gaffr-match', type: 'snackbar' }
						);
					} }
					onClose={ () => setIsAdding( false ) }
				/>
			) }
		</section>
	);
}

function Table( { attributes, setAttributes, postId, data } ) {
	const { sport, teams, rules: given, tableUntil, tableBefore } = attributes;
	const rules = getRules( sport );
	const columns = useMemo( () => getColumns( sport ), [ sport ] );
	const [ which, setWhich ] = useState( 'now' );
	const [ isPasting, setIsPasting ] = useState( false );
	const { createNotice } = useDispatch( noticesStore );
	const { element, isLoading, error } = useServerHTML(
		'gaffr/competition',
		attributes,
		postId,
		teams.length > 0 && which === 'now'
	);
	const busy = data?.busy ?? [];
	const first = data?.rounds.find( ( { number, start } ) =>
		tableBefore ? number === tableBefore : start > tableUntil
	);
	const missing = busy.some(
		( id ) => ! teams.some( ( team ) => team.id === id )
	);
	const setTeams = ( value ) => setAttributes( { teams: value } );

	const rows = Array.from( element?.querySelectorAll( 'tbody tr' ) ?? [] );
	const levelIndex = rows.findIndex( ( row ) => 'gaffrLevel' in row.dataset );
	const getTeam = ( row ) =>
		teams.find( ( { id } ) => id === row?.dataset.gaffrKey );
	const [ above, below ] = [ rows[ levelIndex - 1 ], rows[ levelIndex ] ].map(
		getTeam
	);
	const paste = (
		<Button
			__next40pxDefaultSize
			variant={ teams.length ? 'secondary' : 'primary' }
			onClick={ () => setIsPasting( true ) }
		>
			{ __( 'Paste Table', 'gaffr' ) }
		</Button>
	);
	const add = (
		<Button
			__next40pxDefaultSize
			variant="secondary"
			onClick={ () => {
				setTeams( [
					...teams,
					{
						id: createTeamId(),
						name: sprintf(
							/* translators: %d: number of the team. */
							__( 'Team %d', 'gaffr' ),
							teams.length + 1
						),
						start: {},
					},
				] );
				setWhich( 'before' );
			} }
		>
			{ __( 'Add Team', 'gaffr' ) }
		</Button>
	);

	return (
		<section aria-label={ __( 'Table', 'gaffr' ) }>
			<HStack className="gaffr-competition__head" wrap>
				<h2>{ __( 'Table', 'gaffr' ) }</h2>
				{ teams.length > 0 && paste }
			</HStack>
			{ ! rules && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'The plugin for this sport is turned off. Readers see the scores, and no table until it is back.',
						'gaffr'
					) }
				</Notice>
			) }
			{ ! teams.length && (
				<>
					<p>
						{ __(
							'Paste the table of the league, or add the teams one by one. Results are added to it from then on.',
							'gaffr'
						) }
					</p>
					<HStack justify="left">
						{ paste }
						{ add }
					</HStack>
				</>
			) }
			{ rules && teams.length > 0 && (
				<>
					<ToggleGroupControl
						__next40pxDefaultSize
						label={ __( 'Table to show', 'gaffr' ) }
						hideLabelFromVision
						isBlock
						value={ which }
						onChange={ setWhich }
					>
						<ToggleGroupControlOption
							value="now"
							label={ __( 'What Readers See', 'gaffr' ) }
						/>
						<ToggleGroupControlOption
							value="before"
							label={ __( 'Starting Table', 'gaffr' ) }
						/>
					</ToggleGroupControl>
					{ missing && (
						<Notice status="warning" isDismissible={ false }>
							{ __(
								'A team with matches is not in the table any more. Its matches count for nobody. Undo the change, or go back to a revision that has the team.',
								'gaffr'
							) }
						</Notice>
					) }
					{ which === 'now' && above && below && (
						<Notice
							status="info"
							isDismissible={ false }
							actions={ [
								{
									label: sprintf(
										/* translators: %s: name of a team. */
										__( 'Put %s First', 'gaffr' ),
										below.name
									),
									onClick: () => {
										const others = teams.filter(
											( team ) => team !== below
										);
										others.splice(
											others.indexOf( above ),
											0,
											below
										);
										setTeams( others );
									},
								},
							] }
						>
							{ sprintf(
								/* translators: 1 and 2: names of teams. */
								__(
									'%1$s and %2$s are level. They keep the order of the starting table.',
									'gaffr'
								),
								above.name,
								below.name
							) }
						</Notice>
					) }
					{ which === 'now' && error && (
						<Notice status="error" isDismissible={ false }>
							{ error }
						</Notice>
					) }
					{ which === 'now' && isLoading && <Spinner /> }
					{ which === 'now' && element && (
						<div
							className={ element.className }
							dangerouslySetInnerHTML={ {
								__html: element.innerHTML,
							} }
						/>
					) }
					{ which === 'before' && (
						<>
							<p className="gaffr-hint">
								{ first
									? sprintf(
											/* translators: %s: round, such as "Matchday 18". */
											__(
												'The table before %s. Results from then on are added to it. Changes wait until you save.',
												'gaffr'
											),
											first.name
										)
									: __(
											'Results are added to this table. Changes wait until you save.',
											'gaffr'
										) }
							</p>
							<StartingTable
								teams={ teams }
								columns={ columns }
								given={ {
									win: rules.win,
									draw: rules.draw,
									loss: rules.loss,
									...given,
								} }
								bonus={ rules.bonus_column }
								busy={ busy }
								onChange={ setTeams }
							/>
							{ add }
						</>
					) }
				</>
			) }
			{ isPasting && (
				<PasteTable
					teams={ teams }
					columns={ columns }
					busy={ busy }
					rounds={ data?.rounds ?? [] }
					onReplace={ ( value, from ) => {
						setAttributes( {
							teams: value,
							...getTableTime( from, data ),
						} );
						setWhich( 'before' );
						createNotice(
							'info',
							__(
								'Table replaced. Save the competition to publish it.',
								'gaffr'
							),
							{ id: 'gaffr-table', type: 'snackbar' }
						);
					} }
					onClose={ () => setIsPasting( false ) }
				/>
			) }
		</section>
	);
}

export default function Edit( {
	attributes,
	setAttributes,
	clientId,
	context: { postId, postType },
} ) {
	const [ number, setNumber ] = useState( 0 );
	const competition = useCompetition( postId ?? 0, { number } );
	const { data, refresh } = competition;
	// New teams can play from now on.
	useAfterSave( refresh );
	const { selectBlock } = useDispatch( blockEditorStore );
	const { hasSelection, isPreview } = useSelect( ( select ) => {
		const { getSelectedBlockClientId, getSettings } =
			select( blockEditorStore );
		return {
			hasSelection: !! getSelectedBlockClientId(),
			isPreview: !! getSettings().isPreviewMode,
		};
	}, [] );
	// The settings of the competition are those of its only block.
	useEffect( () => {
		if ( ! hasSelection && ! isPreview ) {
			selectBlock( clientId, null );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- once, and not when somebody leaves the block.
	}, [] );
	const blockProps = useBlockProps( { className: 'gaffr-ui' } );
	if ( isPreview || postType !== 'gaffr_competition' ) {
		return <div { ...blockProps } />;
	}
	const saved = ( data?.teams ?? [] ).map( ( { id } ) => id );
	return (
		<div { ...blockProps }>
			<Settings
				attributes={ attributes }
				setAttributes={ setAttributes }
				data={ data }
				onRename={ ( name ) =>
					competition.renameRound( data.number, name )
				}
			/>
			<Matches
				competition={ { ...competition, setNumber } }
				tableUntil={ attributes.tableUntil }
				hasUnsavedTeams={ attributes.teams.some(
					( { id } ) => ! saved.includes( id )
				) }
			/>
			<Table
				attributes={ attributes }
				setAttributes={ setAttributes }
				postId={ postId }
				data={ data }
			/>
		</div>
	);
}
