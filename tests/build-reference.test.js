import { describe, expect, it } from 'vitest';

import { findClasses, findHooks, getProperties } from '../bin/build-reference';

describe( 'getProperties', () => {
	const shared = `@mixin tokens {
	--_accent: var(--gaffr-accent, currentColor);
	--_home: var(--gaffr-home, var(--_accent));

	margin: 0;
}

@mixin numeric($weight: null) {
	font-family: inherit;

	@if $weight {
		font-weight: var(--gaffr-weight, #{$weight});
	}
}
`;

	it( 'follows a default to the block that uses it', () => {
		const properties = getProperties( shared, {
			Stats: '.a {\n\t@include tokens;\n\tcolor: var(--_home);\n}',
			Lineup: '.b {\n\t@include tokens;\n}',
		} );

		expect( properties ).toEqual( [
			{
				name: 'accent',
				fallbacks: [ 'currentColor' ],
				blocks: [ 'Stats' ],
			},
			{
				name: 'home',
				fallbacks: [ '--gaffr-accent' ],
				blocks: [ 'Stats' ],
			},
		] );
	} );

	it( 'lists every default when a mixin gets different values', () => {
		const properties = getProperties( shared, {
			Score: '.a {\n\t@include numeric(800);\n\t@include numeric(700);\n\t@include numeric;\n}',
		} );

		expect( properties[ 0 ].fallbacks ).toEqual( [ '800', '700' ] );
	} );
} );

describe( 'findClasses', () => {
	it( 'keeps the open end of a class name that continues with a value', () => {
		expect(
			findClasses(
				`'class="gaffr-chip gaffr-chip--' . $slug . '" id="gaffr-entry-%1$d" data-gaffr-x="gaffr-lineup__name"'`
			)
		).toEqual( [ 'gaffr-chip--', 'gaffr-lineup__name' ] );
	} );
} );

describe( 'findHooks', () => {
	it( 'reads the comment above a hook and skips one that points elsewhere', () => {
		const php = `
	/**
	 * Filters the interval
	 * between checks.
	 *
	 * @param int $seconds Seconds.
	 */
	$config['interval'] = max( 5, (int) apply_filters( 'gaffr_interval', 60 ) );
	/** This action is documented in includes/entries.php */
	do_action( 'gaffr_saved', $entry );`;

		expect( findHooks( php, 'a.php' ) ).toEqual( [
			{
				type: 'filter',
				name: 'gaffr_interval',
				file: 'a.php',
				summary: 'Filters the interval between checks.',
				parameters: [
					{
						type: 'int',
						variable: '$seconds',
						description: 'Seconds.',
					},
				],
			},
		] );
	} );
} );
