/**
 * Decide whether an entry is a key event after its type, team or player has changed.
 *
 * Goals, and what sends a player off, belong in the timeline, which shows the key events. A
 * new entry with a team waits for a block that knows the teams, and one that is published
 * already for its own team. A type without a team, such as a safety car, waits for nothing.
 *
 * @param {Object}   before           Entry before the change.
 * @param {Object}   after            Entry after it.
 * @param {Object}   options
 * @param {Function} options.isKey    Gets an entry, and returns whether its type is a key event.
 * @param {Function} options.hasTeam  Gets a type, and returns whether it can have a team.
 * @param {boolean}  options.isNew    Whether it is not published yet.
 * @param {boolean}  options.hasTeams Whether a block in the post knows the teams.
 * @return {boolean} Whether it is one.
 */
export default function getPinned(
	before,
	after,
	{ isKey, hasTeam, isNew, hasTeams }
) {
	const isKeyEvent = ( entry ) =>
		( isNew || !! entry.team || ! hasTeam( entry.kind ) ) && isKey( entry );
	const isNow = isKeyEvent( after );
	if ( isNow === isKeyEvent( before ) ) {
		return after.pinned;
	}
	// The type that is a key event: the new one, or the one that was taken away.
	const { kind } = isNow ? after : before;
	const isFollowed = isNew ? hasTeams || ! hasTeam( kind ) : isNow;
	return isFollowed ? isNow : after.pinned;
}
