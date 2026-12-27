/**
 * The time of the server, which the entries have. The clock of this device can be wrong.
 */

let offset = null;

/**
 * Remember what the server said just now.
 *
 * @param {number} time Unix timestamp from an answer.
 */
export const setServerTime = ( time ) => {
	offset = time - Date.now() / 1000;
};

/**
 * Get the time that it is on the server.
 *
 * @return {number} Unix timestamp. 0 without an answer yet.
 */
export const getServerTime = () =>
	offset === null ? 0 : Math.floor( Date.now() / 1000 + offset );
