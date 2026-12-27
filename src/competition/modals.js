import {
	Button,
	Modal,
	Notice,
	SelectControl,
	TextControl,
	TextareaControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalHStack as HStack,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { useMemo, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';

import { toTimestamp } from './match';
import { matchNames, readPastedTable, replaceTable } from './teams';

/**
 * Adds a match to the competition. It is published at once.
 *
 * @param {Object}   props
 * @param {Object}   props.data    See useCompetition().
 * @param {number}   props.until   Up to when the starting table goes. For a match from before
 *                                 that, the round decides whether it is added to the table.
 * @param {string}   props.kickoff Kickoff to start with, as a field has it.
 * @param {Function} props.onAdd   Gets the match. Rejects with an error.
 * @param {Function} props.onClose Closes the dialog.
 */
export function AddMatch( { data, until, kickoff: proposed, onAdd, onClose } ) {
	const [ home, setHome ] = useState( '' );
	const [ away, setAway ] = useState( '' );
	const [ kickoff, setKickoff ] = useState( proposed );
	const [ number, setNumber ] = useState( '' );
	const [ error, setError ] = useState( '' );
	const [ isBusy, setIsBusy ] = useState( false );
	const playing = new Set(
		data.matches.flatMap( ( matchup ) => [ matchup.home, matchup.away ] )
	);
	const getOptions = ( other ) => [
		{ value: '', label: __( 'Choose a team', 'gaffr' ) },
		...data.teams.map( ( { id, name } ) => ( {
			value: id,
			label: playing.has( id )
				? sprintf(
						/* translators: 1: team, 2: round, such as "Matchday 18". */
						__( '%1$s (plays in %2$s)', 'gaffr' ),
						name,
						data.round
					)
				: name,
			disabled: id === other,
		} ) ),
	];
	const isAsked =
		data.rounds.length > 0 && kickoff && toTimestamp( kickoff ) <= until;
	const isReady = home && away && kickoff && ( number || ! isAsked );
	const earlier =
		Math.min( ...data.rounds.map( ( round ) => round.number ) ) - 1;
	const add = async ( event ) => {
		event.preventDefault();
		if ( ! isReady || isBusy ) {
			return;
		}
		setIsBusy( true );
		try {
			await onAdd( {
				home,
				away,
				kickoff: toTimestamp( kickoff ),
				number: Number( number ),
			} );
			onClose();
		} catch ( { message } ) {
			setError( message );
			setIsBusy( false );
		}
	};
	return (
		<Modal
			title={ __( 'Add Match', 'gaffr' ) }
			onRequestClose={ onClose }
			size="medium"
		>
			<VStack as="form" spacing={ 4 } onSubmit={ add }>
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error }
					</Notice>
				) }
				<SelectControl
					__next40pxDefaultSize
					label={ __( 'Home team', 'gaffr' ) }
					options={ getOptions( away ) }
					value={ home }
					onChange={ setHome }
				/>
				<SelectControl
					__next40pxDefaultSize
					label={ __( 'Away team', 'gaffr' ) }
					options={ getOptions( home ) }
					value={ away }
					onChange={ setAway }
				/>
				<TextControl
					__next40pxDefaultSize
					type="datetime-local"
					label={ __( 'Kickoff', 'gaffr' ) }
					value={ kickoff }
					onChange={ ( value ) => {
						setKickoff( value );
						if ( Number( number ) === earlier ) {
							setNumber( '' );
						}
					} }
				/>
				<SelectControl
					__next40pxDefaultSize
					label={ __( 'Round', 'gaffr' ) }
					help={
						isAsked
							? __(
									'The starting table is from after this kickoff. Choose the round, so that the match does not count twice.',
									'gaffr'
								)
							: undefined
					}
					options={ [
						{
							value: '',
							label: isAsked
								? __( 'Choose a round', 'gaffr' )
								: __( 'From the date', 'gaffr' ),
						},
						...( isAsked && earlier > 0
							? [
									{
										value: String( earlier ),
										label: __(
											'An earlier round',
											'gaffr'
										),
									},
								]
							: [] ),
						...data.rounds.map( ( round ) => ( {
							value: String( round.number ),
							label: round.name,
						} ) ),
					] }
					value={ number }
					onChange={ setNumber }
				/>
				<HStack justify="right">
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ onClose }
					>
						{ __( 'Cancel', 'gaffr' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						type="submit"
						disabled={ ! isReady }
						accessibleWhenDisabled
						isBusy={ isBusy }
					>
						{ __( 'Add Match', 'gaffr' ) }
					</Button>
				</HStack>
			</VStack>
		</Modal>
	);
}

/**
 * Reads a table from the clipboard and asks which team each unknown name is.
 *
 * @param {Object}   props
 * @param {Object[]} props.teams     Teams of the competition.
 * @param {Array[]}  props.columns   Columns of the sport.
 * @param {string[]} props.busy      IDs of teams with matches.
 * @param {Object[]} props.rounds    Rounds that have matches.
 * @param {Function} props.onReplace Gets the teams, and what the table is from before: the
 *                                   number of a round, "today" or "now".
 * @param {Function} props.onClose   Closes the dialog.
 */
export function PasteTable( {
	teams,
	columns,
	busy,
	rounds,
	onReplace,
	onClose,
} ) {
	const [ text, setText ] = useState( '' );
	const [ chosen, setChosen ] = useState( {} );
	const [ from, setFrom ] = useState( () =>
		rounds.length
			? String(
					rounds.find( ( { isOver } ) => ! isOver )?.number ?? 'now'
				)
			: 'today'
	);
	const { rows, missed, isSure } = useMemo(
		() => readPastedTable( text, columns ),
		[ text, columns ]
	);
	const choices = useMemo(
		() => matchNames( teams, rows, chosen ),
		[ teams, rows, chosen ]
	);
	const nameOf = ( id ) => teams.find( ( team ) => team.id === id )?.name;
	const unknown = teams.length
		? rows.filter( ( { name } ) => nameOf( choices[ name ] ) !== name )
		: [];
	const on = from === 'now' && rounds.find( ( { isOn } ) => isOn );
	const used = Object.values( choices ).filter( Boolean );
	const isTwice =
		new Set( used ).size !== used.length ||
		new Set( rows.map( ( { name } ) => name ) ).size !== rows.length;
	return (
		<Modal
			title={ __( 'Paste Table', 'gaffr' ) }
			onRequestClose={ onClose }
			size="large"
		>
			<VStack spacing={ 4 }>
				<TextareaControl
					className="gaffr-paste"
					label={ __( 'Table', 'gaffr' ) }
					help={ sprintf(
						/* translators: %s: headings of columns, such as "P, W, D". */
						__(
							'Copy it from a spreadsheet or a web page: the team, then %s. Headings help if it has other columns.',
							'gaffr'
						),
						columns.map( ( [ , short ] ) => short ).join( ', ' )
					) }
					rows={ 9 }
					value={ text }
					onChange={ setText }
				/>
				<p role="status" className="gaffr-paste__status">
					{ rows.length > 0 &&
						sprintf(
							/* translators: %d: number of teams. */
							_n(
								'%d team read.',
								'%d teams read.',
								rows.length,
								'gaffr'
							),
							rows.length
						) }
					{ missed > 0 &&
						' ' +
							sprintf(
								/* translators: %d: number of lines. */
								_n(
									'%d line was not understood.',
									'%d lines were not understood.',
									missed,
									'gaffr'
								),
								missed
							) }
				</p>
				{ rows.length > 0 && ! isSure && (
					<Notice status="warning" isDismissible={ false }>
						{ __(
							'It is not clear what each column is. Check the numbers after you replace the table, or paste it again with its headings.',
							'gaffr'
						) }
					</Notice>
				) }
				{ unknown.map( ( { name } ) => (
					<SelectControl
						key={ name }
						__next40pxDefaultSize
						label={ sprintf(
							/* translators: %s: name of a team. */
							__( '“%s” is not in the competition yet', 'gaffr' ),
							name
						) }
						value={ choices[ name ] }
						options={ [
							{
								value: '',
								label: __( 'Add as a new team', 'gaffr' ),
							},
							...teams.map( ( team ) => ( {
								value: team.id,
								label: sprintf(
									/* translators: %s: name of a team. */
									__( 'Same as %s', 'gaffr' ),
									team.name
								),
							} ) ),
						] }
						onChange={ ( id ) =>
							setChosen( { ...chosen, [ name ]: id } )
						}
					/>
				) ) }
				{ isTwice && (
					<Notice status="error" isDismissible={ false }>
						{ __( 'A team is in the table twice.', 'gaffr' ) }
					</Notice>
				) }
				<SelectControl
					__next40pxDefaultSize
					label={ __( 'This is the table before', 'gaffr' ) }
					help={ __(
						'Results from then on are added to it. Earlier ones are in it already, also those that you type later.',
						'gaffr'
					) }
					value={ from }
					options={ [
						...rounds.map( ( { number, name } ) => ( {
							value: String( number ),
							label: name,
						} ) ),
						...( rounds.length
							? []
							: [
									{
										value: 'today',
										label: __( 'Today’s matches', 'gaffr' ),
									},
								] ),
						{
							value: 'now',
							label: __( 'The next round', 'gaffr' ),
						},
					] }
					onChange={ setFrom }
				/>
				{ on && (
					<Notice status="warning" isDismissible={ false }>
						{ sprintf(
							/* translators: %s: round, such as "Matchday 18". */
							__(
								'A match is on. Its score is only added to the table if you choose %s.',
								'gaffr'
							),
							on.name
						) }
					</Notice>
				) }
				<HStack justify="right">
					<Button
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ onClose }
					>
						{ __( 'Cancel', 'gaffr' ) }
					</Button>
					<Button
						__next40pxDefaultSize
						variant="primary"
						disabled={ rows.length < 2 || isTwice }
						accessibleWhenDisabled
						onClick={ () => {
							onReplace(
								replaceTable( teams, rows, choices, busy ),
								from
							);
							onClose();
						} }
					>
						{ __( 'Replace Table', 'gaffr' ) }
					</Button>
				</HStack>
			</VStack>
		</Modal>
	);
}
