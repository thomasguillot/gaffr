import { describeMarks, getParts } from './marks';
import { hasMarks } from '../shared/lineups';

/**
 * Shows the goals and cards of a player.
 *
 * Mirrors gaffr_render_marks() in includes/players.php.
 *
 * @param {Object} props
 * @param {Object} props.marks Marks: goals, ownGoals and card.
 */
export default function PlayerMarks( { marks } ) {
	if ( ! hasMarks( marks ) ) {
		return null;
	}
	return (
		<span className="gaffr-lineup__marks">
			<span className="gaffr-visually-hidden">
				{ describeMarks( marks ) }
			</span>
			{ getParts( marks ).map( ( { type, label } ) => (
				<span
					key={ type }
					className={
						'gaffr-lineup__mark gaffr-lineup__mark--' + type
					}
					aria-hidden="true"
				>
					<span
						className="gaffr-lineup__mark-icon"
						dangerouslySetInnerHTML={ {
							__html: window.gaffrEditor?.marks?.[ type ] ?? '',
						} }
					/>
					{ label }
				</span>
			) ) }
		</span>
	);
}
