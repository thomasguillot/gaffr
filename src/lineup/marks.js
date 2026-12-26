import { __, _n, _x, sprintf } from '@wordpress/i18n';

import { getPlayers, getTypedMarks } from '../shared/lineups';

/**
 * Describe the goals and cards of a player.
 *
 * Mirrors gaffr_render_marks() in includes/players.php.
 *
 * @param {Object} marks          Marks.
 * @param {number} marks.goals    Goals.
 * @param {number} marks.ownGoals Own goals.
 * @param {string} marks.card     Card.
 * @return {Object[]} Parts: type, text, and the label next to the icon.
 */
export function getParts( { goals, ownGoals, card } ) {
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
	return [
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
 * Set the goals and card of a player, without fields for what there is not.
 *
 * @param {Object} player Player.
 * @param {Object} marks  Marks: goals, ownGoals and card.
 * @return {Object} Player.
 */
export function setMarks( player, marks ) {
	const { goals, ownGoals, card, ...others } = player;
	return {
		...others,
		...Object.fromEntries(
			Object.entries( marks ).filter( ( [ , value ] ) => value )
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
