import { getPeriod } from '../shared/kinds';

/**
 * Whether an entry has no minute while the match is on and the others have one.
 *
 * @param {Object}   draft                 Entry that is being written, with something in it.
 * @param {Object[]} entries               Published entries, newest first.
 * @param {Object}   attributes            Block attributes.
 * @param {string}   attributes.timeFormat "label" or "clock".
 * @return {boolean} Whether it is.
 */
export default function isMinuteForgotten( draft, entries, { timeFormat } ) {
	const period = entries.find( ( { kind } ) => getPeriod( kind ) );
	return (
		timeFormat === 'label' &&
		! draft.minute.trim() &&
		! getPeriod( draft.kind ) &&
		getPeriod( period?.kind ) !== 'end' &&
		entries.some( ( { minute } ) => /^\p{Nd}/u.test( minute ) )
	);
}
