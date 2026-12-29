import { InspectorControls } from '@wordpress/block-editor';
import {
	ExternalLink,
	Notice,
	PanelBody,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useSelect } from '@wordpress/data';
import { dateI18n } from '@wordpress/date';
import { createInterpolateElement } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';

import Match, { isLastOne, toTimestamp } from '../competition/match';
import CompetitionSelect from '../shared/competition-select';
import {
	getRules,
	useCompetition,
	useCompetitions,
} from '../shared/competitions';
import useAfterSave from '../shared/use-after-save';

const NO_MATCH = { competition: 0, homeTeam: '', awayTeam: '', kickoff: 0 };

/**
 * Get the text about a match that the competition does not have yet.
 *
 * @param {number}  kickoff  Kickoff, or 0.
 * @param {boolean} isPublic Whether the post is published.
 * @return {string} Text with a place for the round.
 */
function getNewText( kickoff, isPublic ) {
	if ( ! kickoff ) {
		/* translators: %s: round, such as "Matchday 18". */
		return __(
			'This match is new. It is added to %s when it begins.',
			'gaffr'
		);
	}
	return isPublic
		? /* translators: %s: round, such as "Matchday 18". */
			__(
				'This match is new. It is added to %s when you save the post.',
				'gaffr'
			)
		: /* translators: %s: round, such as "Matchday 18". */
			__(
				'This match is new. It is added to %s when you publish the post.',
				'gaffr'
			);
}

/**
 * Get the text under the kickoff of a match that another live blog has.
 *
 * @param {string} status  Status of that match.
 * @param {number} kickoff Kickoff in the post, or 0.
 * @return {string|undefined} Text, where another kickoff can help.
 */
function getTakenHelp( status, kickoff ) {
	if ( status === 'abandoned' ) {
		return __(
			'That match was abandoned. The replay needs a kickoff of its own: type it here.',
			'gaffr'
		);
	}
	if ( status === 'postponed' ) {
		return __(
			'That match is postponed. To go on with it here, type the new kickoff.',
			'gaffr'
		);
	}
	return kickoff
		? undefined
		: __( 'For another match of these teams, type its kickoff.', 'gaffr' );
}

/**
 * Say which post has the match, and how this one can have it.
 *
 * @param {Object}  props
 * @param {Object}  props.found   What the server has found.
 * @param {boolean} props.canHave Whether it can be this one, once the other lets go.
 */
function Taken( { found, canHave } ) {
	const { had, other } = found;
	const post = other ? (
		<ExternalLink href={ other.url }>{ other.title }</ExternalLink>
	) : (
		<>{ __( 'a post that you cannot see', 'gaffr' ) }</>
	);
	return (
		<Notice status="warning" isDismissible={ false }>
			<p>
				{ createInterpolateElement(
					had
						? /* translators: <post />: title of a post. */
							__(
								'Another live blog has gone on with this match: <post />. This one no longer changes the score or the table.',
								'gaffr'
							)
						: /* translators: <post />: title of a post. */
							__(
								'Another live blog has this match: <post />. This one does not change the score or the table.',
								'gaffr'
							),
					{ post }
				) }
			</p>
			{ canHave && (
				<p>
					{ other?.canEdit
						? __(
								'Should it be this one? Move the other post to the trash, or set Competition to None in it and save it. Then save this post again.',
								'gaffr'
							)
						: __(
								'Should it be this one? Ask an editor to move the other post to the trash, or to set Competition to None in it. Then save this post again.',
								'gaffr'
							) }
				</p>
			) }
			{ canHave && other?.canEdit && (
				<p>
					{ __(
						'If you keep the other post, type the teams in its scoreboard, and set its live blog to Ended.',
						'gaffr'
					) }
				</p>
			) }
		</Notice>
	);
}

function Kickoff( { value, help, onChange } ) {
	return (
		<TextControl
			__next40pxDefaultSize
			type="datetime-local"
			label={ __( 'Kickoff', 'gaffr' ) }
			help={ help }
			value={ value }
			onChange={ ( local ) =>
				onChange( local ? toTimestamp( local ) : 0 )
			}
		/>
	);
}

const toLocal = ( time ) =>
	time ? dateI18n( 'Y-m-d\\TH:i', new Date( time * 1000 ) ) : '';

/**
 * Get the text under the kickoff of a match that was found.
 *
 * @param {Object}  matchup   Match.
 * @param {boolean} isWaiting Whether the post has another kickoff that is not saved yet.
 * @return {string|undefined} Text, if there is something to say.
 */
function getFoundHelp( matchup, isWaiting ) {
	if ( isWaiting ) {
		return __(
			'Readers see the new time when you save the post.',
			'gaffr'
		);
	}
	return matchup.status === 'postponed'
		? __( 'This match is postponed. Type the new kickoff.', 'gaffr' )
		: undefined;
}

/**
 * Say which match was found, with its date when that is another day than the one in the post.
 *
 * @param {Object}  matchup   Match.
 * @param {string}  day       Day of the kickoff in the post, or else today.
 * @param {boolean} isWaiting Whether the post has another kickoff that is not saved yet.
 * @return {string} Sentences.
 */
function getFoundText( matchup, day, isWaiting ) {
	const { roundName, date, time, local } = matchup;
	if ( local.startsWith( day ) ) {
		return sprintf(
			/* translators: 1: round, such as "Matchday 18", 2: time. */
			__( 'Found in %1$s, kickoff %2$s.', 'gaffr' ),
			roundName,
			time
		);
	}
	const found = sprintf(
		/* translators: 1: round, such as "Matchday 18", 2: date, 3: time. */
		__( 'Found in %1$s, kickoff %2$s at %3$s.', 'gaffr' ),
		roundName,
		date,
		time
	);
	return isWaiting
		? found +
				' ' +
				__(
					'Saving the post moves the match to the kickoff above.',
					'gaffr'
				)
		: found;
}

function Found( {
	found,
	liveblog,
	isPublic,
	kickoff,
	onKickoff,
	onSwap,
	teams,
} ) {
	const { state, match: matchup } = found;
	const names = __(
		'The scoreboard in this post takes its names from here.',
		'gaffr'
	);
	if (
		state === 'found' &&
		matchup.status === 'abandoned' &&
		( found.had || matchup.liveblog === liveblog )
	) {
		return (
			<p className="gaffr-hint">
				{ __(
					'This match was abandoned. For the replay, make a new post.',
					'gaffr'
				) }{ ' ' }
				{ names }
			</p>
		);
	}
	if ( state === 'found' ) {
		// The competition can have moved the match since the block did.
		const isWaiting = kickoff > 0 && kickoff !== matchup.asked;
		const hasScore = ! [ 'scheduled', 'postponed' ].includes(
			matchup.status
		);
		return (
			<>
				{ matchup.status !== 'full-time' && (
					<Kickoff
						value={ isWaiting ? toLocal( kickoff ) : matchup.local }
						help={ getFoundHelp( matchup, isWaiting ) }
						onChange={ onKickoff }
					/>
				) }
				<p className="gaffr-hint">
					{ matchup.status === 'postponed' &&
						isWaiting &&
						__( 'This match is postponed.', 'gaffr' ) + ' ' }
					{ getFoundText(
						matchup,
						dateI18n(
							'Y-m-d',
							kickoff ? new Date( kickoff * 1000 ) : new Date()
						),
						isWaiting
					) }{ ' ' }
					{ names }
				</p>
				{ matchup.liveblog === '' && hasScore && (
					<p className="gaffr-hint">
						{ sprintf(
							/* translators: %s: score, such as "2–1". */
							__(
								'It has a score already, %s. The live blog replaces it as soon as it has one.',
								'gaffr'
							),
							matchup.numbers.home.score +
								'–' +
								matchup.numbers.away.score
						) }
					</p>
				) }
			</>
		);
	}
	if ( state === 'add' ) {
		return (
			<>
				<Kickoff
					value={ toLocal( kickoff ) }
					help={
						kickoff
							? undefined
							: __(
									'Type the kickoff. Without it, readers do not see the match before it begins.',
									'gaffr'
								)
					}
					onChange={ onKickoff }
				/>
				<p className="gaffr-hint">
					{ sprintf( getNewText( kickoff, isPublic ), found.round ) }{ ' ' }
					{ names }
				</p>
			</>
		);
	}
	if ( state === 'unknown' ) {
		return null;
	}
	if ( state === 'taken' ) {
		return (
			<>
				{ ! found.had && (
					<Kickoff
						value={ toLocal( kickoff ) }
						help={ getTakenHelp( matchup.status, kickoff ) }
						onChange={ onKickoff }
					/>
				) }
				<Taken
					found={ found }
					canHave={
						! found.had ||
						[ 'scheduled', 'postponed' ].includes( matchup.status )
					}
				/>
			</>
		);
	}
	const isSwapped =
		matchup.home === teams.away && matchup.away === teams.home;
	const notice = (
		<Notice
			status="warning"
			isDismissible={ false }
			actions={
				isSwapped
					? [
							{
								label: __( 'Swap Teams', 'gaffr' ),
								onClick: onSwap,
							},
						]
					: []
			}
		>
			{ sprintf(
				/* translators: %s: match, such as "Lakemont Athletic v Port Ellery". */
				__(
					'There is a match with one of these teams at that time: %s. This live blog does not change the table.',
					'gaffr'
				),
				matchup.title
			) }
		</Notice>
	);
	return (
		<>
			<Kickoff value={ toLocal( kickoff ) } onChange={ onKickoff } />
			{ notice }
		</>
	);
}

/**
 * The match that a live blog is about, and the others of its round.
 *
 * @param {Object}   props
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Changes them.
 * @param {number}   props.postId        Post that contains the block.
 */
export default function MatchSettings( { attributes, setAttributes, postId } ) {
	const { sport, liveblogId, competition, homeTeam, awayTeam, kickoff } =
		attributes;
	const hasTable = !! getRules( sport );
	const competitions = useCompetitions( hasTable )?.filter(
		( item ) => item.sport === sport
	);
	const isPublic = useSelect(
		( select ) =>
			select( 'core/editor' )?.isCurrentPostPublished?.() ?? false,
		[]
	);
	const hasTeams = homeTeam !== '' && awayTeam !== '';
	const round = useCompetition( hasTable ? competition : 0, {
		...( hasTeams && {
			home: homeTeam,
			away: awayTeam,
			kickoff,
			liveblog: postId + '/' + liveblogId,
		} ),
	} );
	const { data, refresh } = round;
	// The match can have been added or moved by saving the post.
	useAfterSave( refresh );
	if ( ! hasTable ) {
		return null;
	}
	const own = data?.found?.state === 'found' ? data.found.match.id : 0;
	const others = ( data?.matches ?? [] ).filter(
		( { id, status } ) => id !== own && status !== 'postponed'
	);
	const teams = data?.teams ?? [];
	const setTeam = ( key, other ) => ( id ) =>
		setAttributes( {
			[ key ]: id,
			...( id &&
				id === attributes[ other ] && {
					[ other ]: attributes[ key ],
				} ),
		} );
	const getTeamProps = ( key, other ) => ( {
		__next40pxDefaultSize: true,
		value: attributes[ key ],
		options: [
			{ value: '', label: __( 'Choose a team', 'gaffr' ) },
			...teams.map( ( { id, name } ) => ( { value: id, label: name } ) ),
		],
		onChange: setTeam( key, other ),
	} );
	return (
		<InspectorControls>
			<PanelBody
				title={ __( 'Competition', 'gaffr' ) }
				initialOpen={ competition > 0 || competitions?.length > 0 }
			>
				<CompetitionSelect
					value={ competition }
					competitions={ competitions }
					isShown={ false }
					none={ __( 'None', 'gaffr' ) }
					help={
						competition
							? undefined
							: __(
									'With a competition, goals in this live blog change its table and the live scores.',
									'gaffr'
								)
					}
					onChange={ ( id ) =>
						setAttributes( { ...NO_MATCH, competition: id } )
					}
				/>
				{ competition > 0 && data && (
					<>
						<SelectControl
							label={ __( 'Home team', 'gaffr' ) }
							{ ...getTeamProps( 'homeTeam', 'awayTeam' ) }
						/>
						<SelectControl
							label={ __( 'Away team', 'gaffr' ) }
							{ ...getTeamProps( 'awayTeam', 'homeTeam' ) }
						/>
						{ hasTeams && data.found && (
							<Found
								found={ data.found }
								liveblog={ postId + '/' + liveblogId }
								isPublic={ isPublic }
								kickoff={ kickoff }
								teams={ { home: homeTeam, away: awayTeam } }
								onKickoff={ ( time ) =>
									setAttributes( { kickoff: time } )
								}
								onSwap={ () =>
									setAttributes( {
										homeTeam: awayTeam,
										awayTeam: homeTeam,
									} )
								}
							/>
						) }
					</>
				) }
			</PanelBody>
			{ others.length > 0 && (
				<PanelBody title={ __( 'Other Matches', 'gaffr' ) }>
					<p className="gaffr-hint">
						{ data.canEdit
							? __(
									'Published at once, without saving the post.',
									'gaffr'
								)
							: __(
									'Only people who can edit the posts of others can change these.',
									'gaffr'
								) }
					</p>
					<ul className="gaffr-matches is-compact">
						{ others.map( ( matchup ) => (
							<Match
								key={ matchup.id }
								matchup={ matchup }
								competition={ round }
								isCompact
								isLast={ isLastOne( matchup, data.matches ) }
							/>
						) ) }
					</ul>
				</PanelBody>
			) }
		</InspectorControls>
	);
}
