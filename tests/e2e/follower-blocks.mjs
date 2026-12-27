#!/usr/bin/env node
/**
 * Checks how an open page takes in the new markup of a block of another plugin. Needs a
 * browser, and nothing from the site. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/follower-blocks.mjs
 */

import { readFileSync } from 'node:fs';

import { browser, check, run } from './helpers.mjs';

const NAME = 'racing/results';
const SOURCE = readFileSync(
	new URL( '../../src/liveblog/blocks.js', import.meta.url ),
	'utf8'
);
const getHTML = ( rows, id = 'title-1' ) =>
	`<div class="block" data-gaffr-follows="7/abc" data-gaffr-block="${ NAME }"><div role="region" tabindex="0" aria-labelledby="${ id }"><p id="${ id }">Results</p><ol>` +
	rows
		.map(
			( [ name, gap = '' ] ) =>
				`<li data-gaffr-key="${ name }"><b>${ name }</b><i>${ gap }</i></li>`
		)
		.join( '' ) +
	'</ol></div></div>';

await run( async () => {
	const page = await browser.newPage();
	// Marks each row, to see whether it is still the same element.
	const start = ( html ) =>
		page.evaluate( ( content ) => {
			document.body.innerHTML = content;
			document.querySelectorAll( 'li' ).forEach( ( row ) => {
				row.mark = row.textContent.toLowerCase();
			} );
			document.querySelector( '[role="region"]' )?.focus();
		}, html );
	const update = ( html, { key = '7/abc', isStill = true } = {} ) =>
		page.evaluate(
			async ( [ source, name, content, target, still ] ) => {
				const { updateBlocks } = await import(
					'data:text/javascript;charset=utf-8,' +
						encodeURIComponent( source )
				);
				let changes = 0;
				const observer = new window.MutationObserver( () => {} );
				observer.observe( document.body, {
					attributes: true,
					characterData: true,
					childList: true,
					subtree: true,
				} );
				updateBlocks( target, { [ name ]: content }, still );
				changes = observer.takeRecords().length;
				return {
					changes,
					rows: Array.from(
						document.querySelectorAll( 'li' ),
						( row ) => row.textContent + '=' + row.mark
					).join( ' ' ),
					sliding: document.getAnimations().length,
					hasFocus: !! document.querySelector(
						'[role="region"]:focus'
					),
					label: document
						.querySelector( '[role="region"]' )
						?.getAttribute( 'aria-labelledby' ),
					title: document.querySelector( 'p' )?.id,
				};
			},
			[ SOURCE, NAME, html, key, isStill ]
		);

	const before = getHTML( [ [ 'Ann' ], [ 'Bob' ], [ 'Cy' ] ] );
	const after = getHTML(
		[ [ 'Cy' ], [ 'Ann', '+3' ], [ 'Dee' ] ],
		'title-9'
	);

	await start( before );
	const moved = await update( after );
	check(
		'A part with a key is moved, and the others are added and removed',
		moved.rows === 'Cy=cy Ann+3=ann Dee=undefined',
		moved.rows
	);
	check( 'The focus stays where it was', moved.hasFocus );
	check(
		'IDs stay as they are on the page',
		moved.label === 'title-1' && moved.title === 'title-1'
	);
	check( 'Nothing slides for less motion', moved.sliding === 0 );

	await start( before );
	const sliding = await update( after, { isStill: false } );
	check(
		'The parts that change places slide',
		sliding.sliding === 2,
		sliding.sliding
	);

	await start( before );
	const same = await update( before );
	const other = await update( after, { key: '7/other' } );
	check(
		'Nothing is touched without a change, or for another live blog',
		same.changes + other.changes === 0
	);

	await start( getHTML( [ [ 'Ann', 'a' ], [ 'Ann', 'b' ], [ 'Bob' ] ] ) );
	const twins = await update(
		getHTML( [ [ 'Bob' ], [ 'Ann', 'a' ], [ 'Ann', 'b' ] ] )
	);
	check(
		'Two parts with the same key stay two',
		twins.rows === 'Bob=bob Anna=anna Annb=annb',
		twins.rows
	);

	await start( before.replace( '<b>Cy</b>', '<b><a href="#cy">Cy</a></b>' ) );
	await page.locator( 'a' ).focus();
	await update( after.replace( '<b>Cy</b>', '<b><a href="#cy">Cy</a></b>' ) );
	check(
		'The focus stays in a part that moves',
		await page
			.locator( 'a' )
			.evaluate( ( link ) => link.matches( ':focus' ) )
	);

	const getOwn = ( rows, share, title = 'Laps' ) =>
		getHTML( rows )
			.replace(
				'class="block"',
				`class="block share-${ share }" style="--share:${ share }"`
			)
			.replace(
				'<ol>',
				`<details><summary title="${ title }">More</summary></details><ol>`
			);
	await start( getOwn( [ [ 'Ann' ], [ 'Bob' ] ], 1 ) );
	await page.evaluate( ( source ) => {
		// As the page does when it opens.
		return import(
			'data:text/javascript;charset=utf-8,' + encodeURIComponent( source )
		).then( ( { rememberBlocks } ) => {
			rememberBlocks();
			window.isRemembered = true;
			document.querySelector( 'details' ).open = true;
			document.querySelector( '.block' ).classList.add( 'is-dark' );
		} );
	}, SOURCE );
	const readOwn = () =>
		page.evaluate( () => [
			document.querySelector( 'details' ).open,
			document.querySelector( '.block' ).className,
			document.querySelector( '.block' ).style.cssText,
			document.querySelector( 'summary' ).title,
		] );
	const unchanged = await update( getOwn( [ [ 'Ann' ], [ 'Bob' ] ], 1 ) );
	const first = await readOwn();
	await update( getOwn( [ [ 'Bob' ], [ 'Ann' ] ], 2, 'Gaps' ) );
	const second = await readOwn();
	check(
		'What a reader or a script changed stays, and the rest follows the server',
		unchanged.changes === 0 &&
			first.join() === 'true,block share-1 is-dark,--share: 1;,Laps' &&
			second.join() === 'true,block is-dark share-2,--share: 2;,Gaps',
		JSON.stringify( [ unchanged.changes, first, second ] )
	);

	const line = ( text, until ) =>
		getHTML( [ [ 'Ann' ] ] ).replace(
			'<ol>',
			`<p data-gaffr-until="${ until }" data-gaffr-late="Live">${ text }</p><ol>`
		);
	await start( line( 'Lap 41', 1000 ) );
	const readLine = ( now ) =>
		page.evaluate(
			async ( [ source, time ] ) => {
				const { dropOldText } = await import(
					'data:text/javascript;charset=utf-8,' +
						encodeURIComponent( source )
				);
				dropOldText( '7/abc', time );
				return document.querySelector( '[data-gaffr-until]' )
					.textContent;
			},
			[ SOURCE, now ]
		);
	const lines = [ await readLine( 999000 ), await readLine( 1000000 ) ];
	await update( line( 'Lap 42', 2000 ) );
	lines.push( await readLine( 1001000 ) );
	check(
		'A text that is only true for a while goes by itself',
		lines.join() === 'Lap 41,Live,Lap 42',
		lines.join()
	);

	const nested = ( names ) =>
		`<div data-gaffr-follows="7/abc" data-gaffr-block="${ NAME }">` +
		names
			.map(
				( name ) =>
					`<section data-gaffr-key="${ name }"><p data-gaffr-key="${ name }-1">${ name }</p></section>`
			)
			.join( '' ) +
		'</div>';
	await start( nested( [ 'Ann', 'Bob' ] ) );
	const inside = await update( nested( [ 'Bob', 'Ann' ] ), {
		isStill: false,
	} );
	check(
		'A part inside another one slides only once',
		inside.sliding === 2,
		inside.sliding
	);

	await start(
		`<div hidden data-gaffr-follows="7/abc" data-gaffr-block="${ NAME }"></div>`
	);
	const filled = await update( before );
	check(
		'A block that had nothing to show is filled',
		filled.rows.startsWith( 'Ann=' ),
		filled.rows
	);
} );
