#!/usr/bin/env node
/**
 * Checks the captain of a lineup, in the editor and on the page, on a throwaway
 * site with the plugin active. It creates its own post and user, and deletes
 * them. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/lineup.mjs
 */

/* eslint-disable no-console -- command-line script. */
import {
	EDITOR,
	SITE,
	check,
	logIn,
	newContext,
	returns,
	run,
} from './helpers.mjs';

const NAME = 'Holloway-Reed';
const player = ( number, name ) => ( { number, name, note: '' } );
const LINEUP = {
	teamName: 'Home Side',
	formation: '1-2',
	players: [
		player( '1', 'Abney' ),
		player( '2', 'Birch' ),
		player( '3', 'Castellan' ),
		player( '4', 'Dembinski' ),
	],
	bench: [ player( '12', NAME ), player( '13', 'Fairlark' ) ],
};

const setup = ( lineup ) =>
	returns( `
	$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-author', 'user_email' => 'gaffr-e2e-author@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'author' ) );
	$post = wp_insert_post( array( 'post_title' => 'E2E lineup', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => '<!-- wp:gaffr/lineup ${ JSON.stringify(
		lineup
	) } /-->' ) );
	$r = array( 'user' => $user, 'post' => $post, 'url' => get_permalink( $post ) );
	` );

async function openEditor( context, post ) {
	const page = await context.newPage();
	page.problems = [];
	page.on( 'pageerror', ( error ) => page.problems.push( error.message ) );
	page.on( 'console', ( message ) => {
		// WordPress warns about its own global styles on every theme.
		if (
			[ 'error', 'warning' ].includes( message.type() ) &&
			! message.text().startsWith( 'global-styles-' )
		) {
			page.problems.push( message.text().slice( 0, 300 ) );
		}
	} );
	await page.goto(
		SITE + '/wp-admin/post.php?post=' + post + '&action=edit'
	);
	await page.waitForFunction(
		() =>
			window.wp?.data?.select( 'core/block-editor' )?.getBlockCount() > 0
	);
	await page.evaluate( () => {
		const { set } = window.wp.data.dispatch( 'core/preferences' );
		set( 'core/edit-post', 'welcomeGuide', false );
		set( 'core', 'fixedToolbar', true );
	} );
	return page;
}

async function checkEditor( context, post ) {
	const page = await openEditor( context, post );
	const block = page
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-lineup' );
	const button = ( name ) =>
		page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button', { name, exact: true } );
	const captain = button( 'Captain' );
	const focus = ( place ) =>
		block
			.locator(
				'[data-gaffr-player="' + place + '"][data-gaffr-field="name"]'
			)
			.focus();
	const captains = async () =>
		(
			await block.locator( '.gaffr-lineup__captain' ).allInnerTexts()
		).join();
	const isPressed = () => captain.getAttribute( 'aria-pressed' );
	const isSpoken = async ( text ) => {
		const region = page.locator( '#a11y-speak-polite' );
		return region
			.filter( { hasText: text } )
			.waitFor( { state: 'attached', timeout: 2000 } )
			.then(
				() => true,
				() => false
			);
	};

	await focus( 1 );
	check(
		'A starting player can be the captain',
		( await isPressed() ) === 'false'
	);
	await captain.click();
	check(
		'The button marks the captain and stays pressed',
		( await isPressed() ) === 'true' && ( await captains() ) === 'Birch',
		await captains()
	);
	check(
		'The new captain is announced',
		await isSpoken( 'Birch is now the captain.' )
	);

	await focus( 4 );
	check( 'Another player is not pressed', ( await isPressed() ) === 'false' );
	await captain.press( 'Enter' );
	check(
		'A substitute takes the armband',
		( await captains() ) === NAME,
		await captains()
	);

	await button( 'Swap with previous player' ).click();
	check(
		'The armband follows a swap onto the pitch',
		( await isPressed() ) === 'true' &&
			( await block
				.locator( '.gaffr-lineup__players .gaffr-lineup__captain' )
				.innerText() ) === NAME
	);
	await button( 'Swap with next player' ).click();
	await focus( 5 );
	await button( 'Delete substitute' ).click();
	check(
		'Deleting another substitute keeps the captain',
		( await captains() ) === NAME
	);

	await button( 'Change formation' ).click();
	await page
		.getByRole( 'menuitemradio', { name: '4-4-2', exact: true } )
		.click();
	await page.waitForFunction(
		( frame ) =>
			document
				.querySelector( frame )
				.contentDocument.querySelectorAll( '.gaffr-lineup__player' )
				.length === 11,
		EDITOR
	);
	check(
		'Changing the formation keeps the captain',
		( await captains() ) === NAME
	);

	await focus( 11 );
	await captain.click();
	check(
		'Pressing again leaves the team without a captain',
		( await captains() ) === '' && ( await isPressed() ) === 'false'
	);
	check( 'That is announced', await isSpoken( 'Captain removed.' ) );
	check(
		'No warnings or errors in the console',
		! page.problems.length,
		[ ...new Set( page.problems ) ].join( ' | ' )
	);
}

// Widths of the block at which the armband leaves the end of the name.
const findBreaks = ( page, dir ) =>
	page.evaluate( ( direction ) => {
		document.documentElement.dir = direction;
		const block = document.querySelector( '.wp-block-gaffr-lineup' );
		const name = block.querySelector( '.gaffr-lineup__captain' );
		const armband = block.querySelector( '.gaffr-lineup__armband' );
		const broken = [];
		for ( let width = 80; width <= 420; width += 3 ) {
			block.style.cssText =
				'margin:0;max-width:none;width:' + width + 'px';
			const line = [ ...name.getClientRects() ].at( -1 );
			const badge = armband.getBoundingClientRect();
			const middle = ( badge.top + badge.bottom ) / 2;
			if (
				middle < line.top ||
				middle > line.bottom ||
				badge.left < line.left - 1 ||
				badge.right > line.right + 1
			) {
				broken.push( width );
			}
		}
		return broken;
	}, dir );

async function checkPage( url ) {
	const page = await ( await newContext() ).newPage();
	await page.goto( url );
	for ( const dir of [ 'ltr', 'rtl' ] ) {
		const breaks = await findBreaks( page, dir );
		check(
			'The armband stays next to the name at every width, ' + dir,
			! breaks.length,
			breaks.join()
		);
	}
	const item = page.locator( 'li', {
		has: page.locator( '.gaffr-lineup__armband' ),
	} );
	const heard = await item.ariaSnapshot();
	check(
		'Assistive technology gets the word instead of the letter',
		/Captain/.test( heard ) && ! /\bC\b/.test( heard ),
		heard
	);
}

await run( async () => {
	const bench = LINEUP.bench.map( ( substitute, index ) =>
		index ? substitute : { ...substitute, note: '52’', captain: true }
	);
	const { user, post, url } = setup( LINEUP );
	await checkEditor( await logIn( user ), post );
	returns(
		"$r = wp_update_post( array( 'ID' => " +
			post +
			", 'post_content' => '<!-- wp:gaffr/lineup " +
			JSON.stringify( { ...LINEUP, bench } ) +
			" /-->' ) );"
	);
	await checkPage( url );
} );
