import {
	Button,
	Notice,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { useDispatch } from '@wordpress/data';
import { getDate } from '@wordpress/date';
import { useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { lineSolid, plus, trash } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';

import { getRules } from '../shared/competitions';

export const getMatchStatuses = () => [
	{ value: 'scheduled', label: __( 'Not started', 'gaffr' ) },
	{ value: 'live', label: __( 'Live', 'gaffr' ) },
	{ value: 'half-time', label: __( 'Halftime', 'gaffr' ) },
	{ value: 'full-time', label: __( 'Full time', 'gaffr' ) },
	{ value: 'postponed', label: __( 'Postponed', 'gaffr' ) },
	{ value: 'abandoned', label: __( 'Abandoned', 'gaffr' ) },
];

export const toTimestamp = ( local ) =>
	Math.floor( getDate( local ).getTime() / 1000 );

/**
 * A number with buttons for one more and one less.
 *
 * The buttons add, whatever the number is on the server by now. What is typed replaces the
 * number that is shown.
 *
 * @param {Object}   props
 * @param {string}   props.label Whose number it is.
 * @param {number}   props.value Number.
 * @param {Function} props.onAdd Gets 1 or -1.
 * @param {Function} props.onSet Gets the new number and the one it replaces.
 */
function Stepper( { label, value, onAdd, onSet } ) {
	const [ typed, setTyped ] = useState( null );
	const commit = () => {
		if ( typed?.text && Number( typed.text ) !== typed.seen ) {
			onSet( Number( typed.text ), typed.seen );
		}
		setTyped( null );
	};
	return (
		<div className="gaffr-stepper" role="group" aria-label={ label }>
			<Button
				__next40pxDefaultSize
				icon={ lineSolid }
				label={ sprintf(
					/* translators: %s: such as "Port Ellery, Goals". */
					__( '%s: one less', 'gaffr' ),
					label
				) }
				disabled={ value < 1 }
				accessibleWhenDisabled
				onClick={ () => onAdd( -1 ) }
			/>
			<TextControl
				__next40pxDefaultSize
				label={ label }
				hideLabelFromVision
				inputMode="numeric"
				autoComplete="off"
				maxLength={ 3 }
				value={ typed?.text ?? String( value ) }
				onFocus={ ( event ) => event.target.select() }
				onChange={ ( text ) =>
					setTyped( {
						text: text.replace( /\D/g, '' ),
						seen: typed?.seen ?? value,
					} )
				}
				onBlur={ commit }
				onKeyDown={ ( event ) => {
					if ( event.key === 'Enter' ) {
						commit();
					}
				} }
			/>
			<Button
				__next40pxDefaultSize
				icon={ plus }
				label={ sprintf(
					/* translators: %s: such as "Port Ellery, Goals". */
					__( '%s: one more', 'gaffr' ),
					label
				) }
				onClick={ () => onAdd( 1 ) }
			/>
		</div>
	);
}

/**
 * A text that is published when the field is left.
 *
 * @param {Object}   props
 * @param {string}   props.value    Saved text.
 * @param {Function} props.onChange Gets the new one.
 */
export function CommittedText( { value, onChange, ...props } ) {
	const [ text, setText ] = useState( null );
	const commit = () => {
		if ( text !== null && text !== value ) {
			onChange( text );
		}
		setText( null );
	};
	return (
		<TextControl
			__next40pxDefaultSize
			{ ...props }
			value={ text ?? value }
			onChange={ setText }
			onBlur={ commit }
			onKeyDown={ ( event ) => {
				if ( event.key === 'Enter' ) {
					commit();
				}
			} }
		/>
	);
}

/**
 * One match of a round: its score, status and what else is asked about it.
 *
 * @param {Object}  props
 * @param {Object}  props.matchup     Match.
 * @param {Object}  props.competition See useCompetition().
 * @param {boolean} props.isCompact   Whether it is in the sidebar of a live blog.
 * @param {boolean} props.isLast      Whether all other matches of the round are over.
 */
export default function Match( { matchup, competition, isCompact, isLast } ) {
	const { data, changeMatch, removeMatch, restoreMatch } = competition;
	const { createNotice } = useDispatch( noticesStore );
	const { id, title, status, numbers, liveblog } = matchup;
	// Said in the row and not at the bottom of a phone, where the next button is.
	const [ progress, setProgress ] = useState( '' );
	useEffect( () => {
		if ( progress !== 'sent' ) {
			return;
		}
		const timer = setTimeout( () => setProgress( '' ), 4000 );
		return () => clearTimeout( timer );
	}, [ progress ] );
	const rules = getRules( data.sport );
	const statuses = getMatchStatuses();
	const isFed = liveblog !== '';
	const isTyped = ! isFed && data.canEdit;
	const isOff = status === 'postponed' || status === 'abandoned';
	const hasScore = status !== 'postponed';
	const isOver = status === 'full-time' || status === 'abandoned';
	const nameOf = ( side ) =>
		data.teams.find( ( team ) => team.id === matchup[ side ] )?.name ?? '?';
	const label = statuses.find( ( { value } ) => value === status ).label;

	const fail = ( { message } ) =>
		createNotice(
			'warning',
			sprintf(
				/* translators: 1: match, such as "Lakemont Athletic v Port Ellery", 2: error message. */
				__( '%1$s was not changed. %2$s', 'gaffr' ),
				title,
				message
			),
			{ id: 'gaffr-match', type: 'snackbar', explicitDismiss: true }
		);
	const say = ( message, actions = [] ) =>
		createNotice( 'info', message, {
			id: 'gaffr-match',
			type: 'snackbar',
			actions,
		} );
	const change = ( changes, message ) =>
		changeMatch( id, changes ).then( () => say( message ), fail );
	const setStatus = ( value ) =>
		change(
			{ status: value, seen: { status } },
			sprintf(
				/* translators: 1: match, such as "Lakemont Athletic v Port Ellery", 2: status, such as "Halftime". */
				__( '%1$s: %2$s.', 'gaffr' ),
				title,
				statuses.find( ( option ) => option.value === value )?.label ??
					__( 'From the live blog', 'gaffr' )
			)
		);
	const changeScore = ( changes ) => {
		setProgress( 'sending' );
		changeMatch( id, changes ).then(
			() => setProgress( 'sent' ),
			( failure ) => {
				setProgress( '' );
				fail( failure );
			}
		);
	};
	const fields = [
		...Object.entries( rules?.numbers ?? {} ),
		[ 'score', rules?.words.score ?? __( 'Goals', 'gaffr' ) ],
	];

	return (
		<li className="gaffr-match">
			{ [ 'home', 'away' ].map( ( side ) => (
				<div className="gaffr-match__team" key={ side }>
					<span className="gaffr-match__name">
						{ nameOf( side ) }
					</span>
					{ hasScore &&
						isTyped &&
						fields.map( ( [ key, name ] ) => (
							<span className="gaffr-match__number" key={ key }>
								{ fields.length > 1 && (
									<span aria-hidden="true">{ name }</span>
								) }
								<Stepper
									label={ nameOf( side ) + ', ' + name }
									value={ numbers[ side ][ key ] ?? 0 }
									onAdd={ ( step ) =>
										changeScore( {
											add: {
												[ side ]: { [ key ]: step },
											},
										} )
									}
									onSet={ ( value, seen ) =>
										changeScore( {
											[ side ]: { [ key ]: value },
											seen: {
												[ side ]: { [ key ]: seen },
											},
										} )
									}
								/>
							</span>
						) ) }
					{ hasScore && ! isTyped && (
						<span className="gaffr-match__score">
							{ status === 'scheduled'
								? '–'
								: numbers[ side ].score }
						</span>
					) }
				</div>
			) ) }
			<div className="gaffr-match__foot">
				{ isTyped && (
					<SelectControl
						__next40pxDefaultSize
						label={ sprintf(
							/* translators: %s: match, such as "Lakemont Athletic v Port Ellery". */
							__( 'Status of %s', 'gaffr' ),
							title
						) }
						hideLabelFromVision
						options={ statuses }
						value={ status }
						onChange={ setStatus }
					/>
				) }
				{ isFed && data.canEdit && ! isCompact && (
					<SelectControl
						__next40pxDefaultSize
						label={ sprintf(
							/* translators: %s: match, such as "Lakemont Athletic v Port Ellery". */
							__( 'Status of %s', 'gaffr' ),
							title
						) }
						hideLabelFromVision
						options={ [
							{
								value: '',
								label: isOff
									? __( 'From the live blog', 'gaffr' )
									: label,
							},
							...statuses.filter( ( { value } ) =>
								[ 'postponed', 'abandoned' ].includes( value )
							),
						] }
						value={ isOff ? status : '' }
						onChange={ setStatus }
					/>
				) }
				{ ! isTyped && ( isCompact || ! data.canEdit ) && (
					<strong>{ label }</strong>
				) }
				<span className="gaffr-match__source" role="status">
					{ progress === 'sending' && __( 'Publishing…', 'gaffr' ) }
					{ progress === 'sent' && __( 'Score published.', 'gaffr' ) }
					{ isFed && __( 'From the live blog', 'gaffr' ) }
					{ isFed && ! isCompact && matchup.editUrl && (
						<>
							{ ' · ' }
							<a href={ matchup.editUrl }>
								{ __( 'Open', 'gaffr' ) }
								<span className="gaffr-visually-hidden">
									{ ': ' + title }
								</span>
							</a>
						</>
					) }
					{ ! isFed &&
						! progress &&
						! isCompact &&
						( status === 'scheduled'
							? matchup.time
							: ! isOff && __( 'Typed here', 'gaffr' ) ) }
				</span>
				{ isTyped && ! isCompact && (
					<Button
						__next40pxDefaultSize
						icon={ trash }
						label={ sprintf(
							/* translators: %s: match, such as "Lakemont Athletic v Port Ellery". */
							__( 'Remove %s', 'gaffr' ),
							title
						) }
						onClick={ () =>
							removeMatch( id ).then(
								() =>
									say(
										sprintf(
											/* translators: %s: match, such as "Lakemont Athletic v Port Ellery". */
											__( '%s removed.', 'gaffr' ),
											title
										),
										[
											{
												label: __( 'Undo', 'gaffr' ),
												onClick: () =>
													restoreMatch( id ).catch(
														fail
													),
											},
										]
									),
								fail
							)
						}
					/>
				) }
			</div>
			{ data.canEdit && ! isCompact && ! isOver && (
				<CommittedText
					type="datetime-local"
					label={
						status === 'postponed'
							? __( 'New kickoff', 'gaffr' )
							: __( 'Kickoff', 'gaffr' )
					}
					help={
						status === 'postponed'
							? __(
									'The match keeps its round, and counts from the day it is played.',
									'gaffr'
								)
							: undefined
					}
					value={ matchup.local }
					onChange={ ( local ) =>
						local &&
						change(
							{ kickoff: toTimestamp( local ) },
							__( 'Kickoff published.', 'gaffr' )
						)
					}
				/>
			) }
			{ data.canEdit && ! isCompact && status === 'abandoned' && (
				<ToggleControl
					label={ __( 'Count the score in the table', 'gaffr' ) }
					checked={ matchup.counts }
					onChange={ ( counts ) =>
						change( { counts }, __( 'Table published.', 'gaffr' ) )
					}
				/>
			) }
			{ data.canEdit && ! isCompact && isOff && (
				<CommittedText
					label={ __( 'Note for readers', 'gaffr' ) }
					maxLength={ 200 }
					value={ matchup.note }
					onChange={ ( note ) =>
						change( { note }, __( 'Note published.', 'gaffr' ) )
					}
				/>
			) }
			{ ! matchup.isAdded && ! isCompact && status !== 'postponed' && (
				<Notice status="info" isDismissible={ false }>
					{ __(
						'This match does not change the table, because the starting table is from after it.',
						'gaffr'
					) }
				</Notice>
			) }
			{ isTyped &&
				[ 'live', 'half-time' ].includes( status ) &&
				( matchup.isForgotten || isLast ) && (
					<Notice
						status="warning"
						isDismissible={ false }
						actions={ [
							{
								label: __( 'Set to Full Time', 'gaffr' ),
								onClick: () => setStatus( 'full-time' ),
							},
						] }
					>
						{ matchup.isForgotten
							? __(
									'This match began a long time ago, and pages no longer say that it is live. Is it over?',
									'gaffr'
								)
							: __(
									'The other matches are over. Is this one too?',
									'gaffr'
								) }
					</Notice>
				) }
		</li>
	);
}

/**
 * Whether a match is the only one of its round that is still on.
 *
 * @param {Object}   matchup Match.
 * @param {Object[]} matches Matches of the round.
 * @return {boolean} Whether the others are over.
 */
export function isLastOne( matchup, matches ) {
	const others = matches.filter(
		( { id, status } ) => id !== matchup.id && status !== 'postponed'
	);
	return (
		others.length > 0 &&
		others.every( ( { status } ) =>
			[ 'full-time', 'abandoned' ].includes( status )
		)
	);
}
