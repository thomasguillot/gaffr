import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { changelogSection, notesToReadmeLines } from '../bin/set-version';

const changelog = `# Changelog

## [2.1.0](https://github.com/o/r/compare/2.0.0...2.1.0) (2027-01-10)

### Features

* **editor:** add a link field ([abc1234](https://github.com/o/r/commit/abc1234)), closes [#12](https://github.com/o/r/issues/12)

### Bug Fixes

* keep [alt text](https://example.com) in sync ([def5678](https://github.com/o/r/commit/def5678))

## 2.0.0

- older entry
`;

describe( 'changelogSection', () => {
	it( 'returns only the requested version', () => {
		const section = changelogSection( changelog, '2.1.0' );
		expect( section ).toContain( 'add a link field' );
		expect( section ).not.toContain( 'older entry' );
	} );

	it( 'does not match a version that merely contains the number', () => {
		expect( changelogSection( changelog, '1.0' ) ).toBe( '' );
		expect( changelogSection( changelog, '2.0.0' ) ).toContain(
			'older entry'
		);
	} );
} );

describe( 'notesToReadmeLines', () => {
	it( 'strips links, scopes and headings', () => {
		expect(
			notesToReadmeLines( changelogSection( changelog, '2.1.0' ) )
		).toEqual( [ '* Add a link field', '* Keep alt text in sync' ] );
	} );

	it( 'leaves out changes to the demo content', () => {
		expect(
			notesToReadmeLines(
				'* **demo:** add a page\n* **editor:** add a link field'
			)
		).toEqual( [ '* Add a link field' ] );
	} );

	it( 'strips every kind of issue reference', () => {
		expect(
			notesToReadmeLines(
				'* match the banner, references [#101010](https://github.com/o/r/issues/101010)\n* fix the row, closes [#1](https://github.com/o/r/issues/1) [#2](https://github.com/o/r/issues/2)'
			)
		).toEqual( [ '* Match the banner', '* Fix the row' ] );
	} );

	it( 'returns nothing for empty notes', () => {
		expect( notesToReadmeLines( '' ) ).toEqual( [] );
		expect( notesToReadmeLines( undefined ) ).toEqual( [] );
	} );
} );

describe( 'release commit', () => {
	it( 'has the version of every block, also of those inside another', () => {
		const root = path.join( __dirname, '..' );
		const { plugins } = JSON.parse(
			fs.readFileSync( path.join( root, '.releaserc.json' ), 'utf8' )
		);
		const [ , { assets } ] = plugins.find(
			( [ name ] ) => name === '@semantic-release/git'
		);
		const blocks = fs
			.readdirSync( path.join( root, 'src' ), { recursive: true } )
			.filter( ( file ) => path.basename( file ) === 'block.json' )
			.map( ( file ) => path.posix.join( 'src', file ) );
		expect( blocks.length ).toBeGreaterThan( 8 );
		expect(
			blocks.filter(
				( block ) =>
					! assets.some( ( asset ) =>
						path.matchesGlob( block, asset )
					)
			)
		).toEqual( [] );
	} );
} );
