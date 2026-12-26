import { useEffect, useState } from '@wordpress/element';

/**
 * Remembers which part of a block last had focus, so that the block toolbar can
 * act on it.
 *
 * It stays the same while focus is in the toolbar or the sidebar, and is
 * forgotten when the block is no longer selected.
 *
 * @param {boolean} isSelected Whether the block is selected.
 * @return {Object} `activeCell`, null when there is none, `setActiveCell`, and
 *                  `getCellProps`, which returns the props for a cell's element.
 */
export default function useActiveCell( isSelected ) {
	const [ cell, setActiveCell ] = useState( null );

	useEffect( () => {
		if ( ! isSelected ) {
			setActiveCell( null );
		}
	}, [ isSelected ] );

	return {
		activeCell: isSelected ? cell : null,
		setActiveCell,
		getCellProps: ( key ) => ( { onFocus: () => setActiveCell( key ) } ),
	};
}
