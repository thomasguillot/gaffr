const ZEROS = [
	0x0660, 0x06f0, 0x07c0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6,
	0x0c66, 0x0ce6, 0x0d66, 0x0e50, 0x0ed0, 0x0f20, 0x1040, 0x17e0, 0x1810,
	0xff10,
];

/**
 * Write the digits of other scripts, and full-width ones, as 0 to 9.
 *
 * Mirrors gaffr_ascii_digits() in includes/helpers.php.
 *
 * @param {string} text Text.
 * @return {string} Text.
 */
export const toAsciiDigits = ( text ) =>
	text.replace( /\p{Nd}/gu, ( digit ) => {
		const code = digit.codePointAt( 0 );
		const zero = ZEROS.find(
			( first ) => code >= first && code <= first + 9
		);
		return zero ? String( code - zero ) : digit;
	} );
