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
