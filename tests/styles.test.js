import { readdirSync, readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const styles = readdirSync( 'src', { recursive: true } )
	.map( String )
	.filter( ( file ) => /(^|\/)(style|tokens)\.scss$/.test( file ) );

describe( 'styles', () => {
	it.each( styles )(
		'takes no color from a palette that a theme may not have: %s',
		( file ) => {
			expect( readFileSync( 'src/' + file, 'utf8' ) ).not.toContain(
				'--wp--preset--color--'
			);
		}
	);
} );
