#!/usr/bin/env node
/**
 * Checks the captain of a lineup, and its goals and cards next to a live blog, in
 * the editor and on the page, on a throwaway site with the plugin active. It
 * creates its own posts and user, and deletes them. See helpers.mjs for the
 * settings.
 *
 * Usage: node tests/e2e/lineup.mjs
 */

import {
	EDITOR,
	check,
	chooseOption,
	logIn,
	newContext,
	nextPoll,
	openEditor,
	openReader,
	returns,
	run,
	settle,
} from './helpers.mjs';

const NAME = 'Holloway-Reed';
const player = ( number, name ) => ( { number, name, note: '' } );
const LINEUP = {
	teamName: 'Home Side',
	formation: '1-2',
	players: [
		player( '1', 'Abvell' ),
		player( '2', 'Birch' ),
		player( '3', 'Castorley' ),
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

async function openLineup( context, post ) {
	const page = await openEditor( context, post );
	await page.evaluate( () =>
		window.wp.data
			.dispatch( 'core/preferences' )
			.set( 'core', 'fixedToolbar', true )
	);
	return page;
}

async function checkEditor( context, post ) {
	const page = await openLineup( context, post );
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

async function checkEmptyPlaces( context, user ) {
	const post = returns( `
	$r = wp_insert_post( array( 'post_title' => 'E2E empty lineup', 'post_status' => 'publish', 'post_author' => ${ user }, 'post_content' => '<!-- wp:gaffr/lineup {"formation":"1-2","bench":[{"name":"Sorrel","goals":2}]} /-->' ) );
	` );
	const page = await openLineup( context, post );
	const block = page
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-lineup' );
	const marked = ( list ) =>
		block.locator( list + ' .gaffr-lineup__marks:not([hidden])' ).count();
	await block.locator( '.gaffr-lineup__substitutes' ).waitFor();
	await settle();
	check(
		'An empty place shows nothing of what a substitute has',
		( await marked( '.gaffr-lineup__players' ) ) === 0 &&
			( await marked( '.gaffr-lineup__substitutes' ) ) === 1
	);
	await page.close();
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

const setUpMatch = ( user ) => {
	const block = ( name, attributes ) =>
		'<!-- wp:gaffr/' + name + ' ' + JSON.stringify( attributes ) + ' /-->';
	const team = ( teamName, players, bench ) =>
		block( 'lineup', {
			teamName,
			formation: '1',
			players: players.map( ( name ) => player( '', name ) ),
			bench: bench.map( ( name ) => player( '', name ) ),
		} );
	const content =
		block( 'scoreboard', {
			homeName: 'Home Side',
			awayName: 'Away Side',
		} ) +
		block( 'liveblog', { liveblogId: 'e2e-lineup-0001' } ) +
		team( 'Away Side', [ 'Birch', 'Finch' ], [ 'Dale' ] ) +
		team( 'Home Side', [ 'Abvell', 'Romy Finch' ], [ 'Sorrel' ] );
	return returns( `
	$post = wp_insert_post( array( 'post_title' => 'E2E lineups', 'post_status' => 'publish', 'post_author' => ${ user }, 'post_content' => '${ content }' ) );
	gaffr_update_state( $post, 'e2e-lineup-0001', array( 'status' => 'live' ) );
	$r = array( 'post' => $post, 'url' => get_permalink( $post ) );
	` );
};

const readMarks = ( root ) =>
	root
		.locator( '.gaffr-lineup__marks:not([hidden])' )
		.evaluateAll( ( marks ) =>
			marks
				.map( ( element ) => {
					const text = ( selector ) =>
						element
							.closest( 'li' )
							.querySelector( selector )
							.firstChild.textContent.trim();
					return (
						text( '.gaffr-lineup__name' ) +
						': ' +
						text( '.gaffr-lineup__marks' )
					);
				} )
				.join( '; ' )
		);

async function checkMatch( context, { post, url } ) {
	const page = await openLineup( context, post );
	const canvas = page.frameLocator( EDITOR );
	const form = canvas.locator( '.gaffr-liveblog__composer' );
	const lineups = canvas.locator( '.wp-block-gaffr-lineup' );
	await form.getByRole( 'textbox', { name: 'Entry text' } ).waitFor();
	const reader = await openReader( url );
	await reader.firstPoll;
	await settle();
	await reader.evaluate( () => {
		window.announced = [];
		const statuses = document.querySelectorAll(
			'[role="status"], [aria-live]'
		);
		for ( const status of statuses ) {
			new window.MutationObserver( () => {
				if ( status.textContent ) {
					window.announced.push( status.textContent );
				}
			} ).observe( status, { childList: true } );
		}
	} );

	const publish = async ( { minute, kind, team, name, off } ) => {
		await form.getByLabel( 'Minute or time' ).fill( minute );
		await chooseOption( page, form, 'Change type', kind );
		await form.getByRole( 'radio', { name: team, exact: true } ).click();
		await form.getByLabel( off ? 'Player on' : 'Player' ).fill( name );
		if ( off ) {
			await form.getByLabel( 'Player off' ).fill( off );
		}
		await page.keyboard.press( 'ControlOrMeta+Enter' );
		await getRow( name ).waitFor();
		await settle();
	};
	const getRow = ( name ) =>
		canvas.locator( '.gaffr-liveblog__entry', { hasText: name } ).first();
	const checkMarks = async ( label, expected ) => {
		// The editor asks the server after a change, and has to wait for the answer.
		let edited = await readMarks( lineups );
		for ( let tries = 0; tries < 25 && edited !== expected; tries++ ) {
			await page.waitForTimeout( 200 );
			edited = await readMarks( lineups );
		}
		await nextPoll( reader );
		const shown = await readMarks( reader );
		check(
			label,
			edited === expected && shown === expected,
			edited === shown ? shown : edited + ' in the editor, ' + shown
		);
	};

	await chooseOption( page, form, 'Change type', 'Goal' );
	await form.getByRole( 'radio', { name: 'Home Side', exact: true } ).click();
	const playerField = form.getByRole( 'combobox', { name: 'Player' } );
	await playerField.focus();
	const suggested = await form
		.getByRole( 'option' )
		.evaluateAll( ( options ) =>
			options.map( ( { firstChild } ) => firstChild.textContent ).join()
		);
	check(
		'The composer suggests the team, the others for an own goal, and penalties',
		suggested ===
			'Abvell,Romy Finch,Sorrel,Birch (og),Finch (og),Dale (og),Abvell (pen),Romy Finch (pen)',
		suggested
	);
	const selected = () =>
		page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getSelectedBlockClientId()
		);
	const blockBefore = await selected();
	await page.keyboard.type( 'fin' );
	await page.keyboard.press( 'ArrowDown' );
	await page.keyboard.press( 'ArrowDown' );
	await page.keyboard.press( 'ArrowUp' );
	await page.keyboard.press( 'Enter' );
	check(
		'Arrow keys and Enter choose a player, and stay in the block',
		( await playerField.inputValue() ) === 'Romy Finch' &&
			( await selected() ) === blockBefore,
		await playerField.inputValue()
	);
	await playerField.fill( '' );
	await form.getByRole( 'radio', { name: 'Home Side', exact: true } ).click();

	await publish( {
		minute: '13',
		kind: 'Goal',
		team: 'Home Side',
		name: 'R. Finch',
	} );
	await checkMarks(
		'A goal marks the player of its team, not the one with the same surname',
		'Romy Finch: 1 goal'
	);
	const announced = await reader.evaluate( () => window.announced );
	check(
		'Readers get one announcement for it',
		announced.join( ' | ' ) === 'Home Side 1, Away Side 0. 1 new update',
		announced.join( ' | ' )
	);
	await publish( {
		minute: '20',
		kind: 'Yellow card',
		team: 'Away Side',
		name: 'Dale',
	} );
	await checkMarks(
		'A card marks a substitute',
		'Dale: yellow card; Romy Finch: 1 goal'
	);
	await publish( {
		minute: '30',
		kind: 'Goal',
		team: 'Away Side',
		name: 'Abvell (og)',
	} );
	await checkMarks(
		'An own goal is with the player who scored it',
		'Dale: yellow card; Abvell: 1 own goal; Romy Finch: 1 goal'
	);

	await chooseOption( page, getRow( 'R. Finch' ), 'Options', 'Edit' );
	const edit = canvas.getByRole( 'group', { name: 'Edit entry' } );
	await edit.getByRole( 'radio', { name: 'Away Side', exact: true } ).click();
	await edit.getByLabel( 'Player' ).fill( 'Finch' );
	await edit.getByRole( 'button', { name: 'Save' } ).click();
	await edit.waitFor( { state: 'detached' } );
	await settle();
	await checkMarks(
		'Editing the entry moves the goal',
		'Finch: 1 goal; Dale: yellow card; Abvell: 1 own goal'
	);
	await chooseOption( page, getRow( 'Dale' ), 'Options', 'Delete' );
	await getRow( 'Dale' ).waitFor( { state: 'detached' } );
	await settle();
	await checkMarks(
		'Deleting an entry takes the card back',
		'Finch: 1 goal; Abvell: 1 own goal'
	);
	await page
		.locator( '.components-snackbar' )
		.getByRole( 'button', { name: 'Undo' } )
		.click();
	await getRow( 'Dale' ).waitFor();
	await settle();
	await checkMarks(
		'Undo brings it back',
		'Finch: 1 goal; Dale: yellow card; Abvell: 1 own goal'
	);

	await publish( {
		minute: '35',
		kind: 'Substitution',
		team: 'Home Side',
		name: 'Sorrel',
		off: 'Abvell',
	} );
	await checkMarks(
		'A substitution marks who comes on and who goes off',
		'Finch: 1 goal; Dale: yellow card; Abvell: 1 own goal, went off 35′; Sorrel: came on 35′'
	);

	await publish( {
		minute: '40',
		kind: 'Red card',
		team: 'Home Side',
		name: 'Vintner',
	} );
	check(
		'The editor says at the entry that nobody in the lineup has the name',
		/no player with this name/.test( await getRow( 'Vintner' ).innerText() )
	);

	await lineups
		.first()
		.locator( '[data-gaffr-field="name"]' )
		.first()
		.focus();
	const tools = page.getByRole( 'toolbar', { name: 'Block tools' } );
	const popover = page.locator( '.gaffr-lineup-popover' );
	await tools
		.getByRole( 'button', { name: 'Goals, cards, and substitutions' } )
		.click();
	await popover.getByRole( 'button', { name: 'Enter Manually' } ).click();
	await popover.getByRole( 'button', { name: 'Increment' } ).first().click();
	await popover.getByLabel( 'Card' ).selectOption( 'Red card' );
	await popover.getByLabel( 'Came on' ).fill( '50' );
	const typed =
		'Birch: 1 goal, red card, came on 50′; Finch: 1 goal; Dale: yellow card; Abvell: 1 own goal, went off 35′; Sorrel: came on 35′';
	check(
		'Entered manually, a player gets a goal, a card and a minute, and the others keep theirs',
		( await readMarks( lineups ) ) === typed,
		await readMarks( lineups )
	);
	await page.keyboard.press( 'Escape' );

	await page.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		const { getBlocksByName } = select( 'core/block-editor' );
		dispatch( 'core/block-editor' ).removeBlock(
			getBlocksByName( 'gaffr/liveblog' )[ 0 ]
		);
	} );
	await settle();
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).savePost()
	);
	const later = await ( await newContext() ).newPage();
	await later.goto( url );
	const kept = await readMarks( later );
	check(
		'Without the live blog, both lineups keep what they showed',
		kept === typed,
		kept
	);
	check(
		'No warnings or errors in the console next to a live blog',
		! page.problems.length,
		[ ...new Set( page.problems ) ].join( ' | ' )
	);
}

await run( async () => {
	const bench = LINEUP.bench.map( ( substitute, index ) =>
		index ? substitute : { ...substitute, note: '52’', captain: true }
	);
	const { user, post, url } = setup( LINEUP );
	const context = await logIn( user );
	await checkEditor( context, post );
	returns(
		"$r = wp_update_post( array( 'ID' => " +
			post +
			", 'post_content' => '<!-- wp:gaffr/lineup " +
			JSON.stringify( { ...LINEUP, bench } ) +
			" /-->' ) );"
	);
	await checkPage( url );
	await checkEmptyPlaces( context, user );
	await checkMatch( context, setUpMatch( user ) );
} );
