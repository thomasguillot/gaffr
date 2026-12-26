import { __, _n, _x, sprintf } from '@wordpress/i18n';

import { getKinds } from '../shared/sports';
import { getPlayers, getTypedMarks } from '../shared/lineups';

// Shows a minute as gaffr_match_minute() and gaffr_minute() do in PHP.
const toMinute = ( text ) =>
	text
		.trim()
		.replace( /^(\p{Nd}{1,3}(?:\s*\+\s*\p{Nd}{1,2})?)['’′]?$/u, '$1′' )
		.replace( /\s*\+\s*/, '+' );

/**
 * Describe the goals, cards and substitutions of a player.
 *
 * Mirrors gaffr_render_marks() in includes/players.php.
 *
 * @param {Object}  marks          Marks.
 * @param {number}  marks.goals    Goals.
 * @param {number}  marks.ownGoals Own goals.
 * @param {string}  marks.card     Card.
 * @param {?string} marks.on       Minute in which the player came on.
 * @param {?string} marks.off      Minute in which the player went off.
 * @param {?Object} marks.others   Number of each kind that another plugin adds.
 * @return {Object[]} Parts: type, text, and the label next to the icon.
 */
export function getParts( { goals, ownGoals, card, on, off, others } ) {
	const yellow = {
		type: 'yellow-card',
		text: __( 'yellow card', 'gaffr' ),
	};
	const red = { type: 'red-card', text: __( 'red card', 'gaffr' ) };
	const cards = {
		yellow: [ yellow ],
		'second-yellow': [
			{
				type: 'second-yellow-card',
				text: __( 'second yellow card', 'gaffr' ),
			},
		],
		red: [ red ],
		'yellow-red': [ yellow, red ],
	};
	const times = ( count ) => ( count > 1 ? '×' + count : '' );
	const getMinute = ( type, minute, text, withMinute ) =>
		minute !== null && {
			type,
			text: minute ? sprintf( withMinute, toMinute( minute ) ) : text,
			label: toMinute( minute ),
		};
	const getOthers = ( hasPoints ) =>
		( others ? getKinds() : [] )
			.filter(
				( { slug, points, lineup } ) =>
					lineup && others[ slug ] && !! points === hasPoints
			)
			.map( ( { slug, label } ) => ( {
				type: slug,
				text:
					others[ slug ] > 1
						? sprintf(
								/* translators: 1: such as "Try", 2: how many. */
								__( '%1$s: %2$s', 'gaffr' ),
								label,
								others[ slug ]
							)
						: label,
				label: times( others[ slug ] ),
			} ) );
	return [
		...getOthers( true ),
		goals > 0 && {
			type: 'goal',
			text: sprintf(
				/* translators: %s: number of goals. */
				_n( '%s goal', '%s goals', goals, 'gaffr' ),
				goals
			),
			label: times( goals ),
		},
		ownGoals > 0 && {
			type: 'own-goal',
			text: sprintf(
				/* translators: %s: number of own goals. */
				_n( '%s own goal', '%s own goals', ownGoals, 'gaffr' ),
				ownGoals
			),
			label: [
				_x( 'OG', 'own goal, abbreviated', 'gaffr' ),
				times( ownGoals ),
			]
				.filter( Boolean )
				.join( ' ' ),
		},
		...( cards[ card ] ?? [] ),
		...getOthers( false ),
		getMinute(
			'sub-on',
			on,
			__( 'came on', 'gaffr' ),
			/* translators: %s: minute, such as 64'. */
			__( 'came on %s', 'gaffr' )
		),
		getMinute(
			'sub-off',
			off,
			__( 'went off', 'gaffr' ),
			/* translators: %s: minute, such as 64'. */
			__( 'went off %s', 'gaffr' )
		),
	].filter( Boolean );
}

export const describeMarks = ( marks ) =>
	getParts( marks )
		.map( ( { text } ) => text )
		.reduce( ( list, text ) =>
			sprintf(
				/* translators: 1: such as "2 goals", 2: such as "yellow card". */
				__( '%1$s, %2$s', 'gaffr' ),
				list,
				text
			)
		);

/**
 * Set what a player did, without fields for what there is not.
 *
 * @param {Object} player Player.
 * @param {Object} marks  See getTypedMarks().
 * @return {Object} Player.
 */
export function setMarks( player, marks ) {
	const { goals, ownGoals, card, on, off, others, ...rest } = player;
	const counted = getTypedMarks( { others: marks.others } ).others;
	return {
		...rest,
		...Object.fromEntries(
			Object.entries( { ...marks, others: counted } ).filter(
				( [ key, value ] ) =>
					value || ( value === '' && key !== 'card' )
			)
		),
	};
}

/**
 * Enter marks for all players of a lineup.
 *
 * @param {Object} attributes Block attributes.
 * @param {Object} marks      Marks keyed by place, substitutes last.
 * @return {Object} New `players` and `bench`.
 */
export function typeMarks( attributes, marks ) {
	const all = getPlayers( attributes ).map( ( player, place ) =>
		setMarks( player, marks[ place ] ?? {} )
	);
	const size = attributes.players.length;
	return { players: all.slice( 0, size ), bench: all.slice( size ) };
}

export const readTypedMarks = ( attributes ) =>
	getPlayers( attributes ).map( getTypedMarks );
