#!/usr/bin/env node
/**
 * Checks that no block changes height when it is selected, filled or empty, on
 * a throwaway site with the plugin active. It creates its own post and user,
 * and deletes them. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/editor.mjs
 */

import { EDITOR, SITE, check, logIn, returns, run } from './helpers.mjs';

const LIVEBLOG = 'e2e-editor-0001';
const WIDTHS = [ 640, 360 ];

const setup = () =>
	returns( `
	$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-author', 'user_email' => 'gaffr-e2e-author@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'author' ) );
	$post = wp_insert_post( array( 'post_title' => 'E2E editor', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"${ LIVEBLOG }"} /-->' ) );
	foreach ( array( 'goal', 'half-time', '' ) as $i => $kind ) {
		gaffr_save_entry( $post, '${ LIVEBLOG }', array( 'minute' => ( 20 + $i ) . "'", 'kind' => $kind, 'content' => 'Entry with enough words to fill more than one line on a phone.', 'pinned' => 0 === $i, 'date' => time() - 600 + $i ) );
	}
	$r = array( 'user' => $user, 'post' => $post );
	` );

const players = [ 'Abney', 'Birch', 'Castellan', 'Dembinski' ].map(
	( name, index ) => ( { number: String( index + 1 ), name } )
);
const teams = { homeName: 'Home Side', awayName: 'Away Side' };

// Name, attributes and inner blocks of each block with everything filled in.
const FILLED = {
	liveblog: [ { liveblogId: LIVEBLOG } ],
	scoreboard: [
		{
			...teams,
			homeScore: '2',
			awayScore: '1',
			state: 'live',
			status: "67'",
			competition: 'Example League',
			venue: 'Example Park',
			homeScorers: [ { text: "Abney 12'" }, { text: "Birch 60'" } ],
			awayScorers: [ { text: "Castellan 30'" } ],
		},
	],
	timeline: [
		teams,
		[
			[
				'timeline-event',
				{
					minute: "12'",
					kind: 'goal',
					side: 'home',
					text: 'Abney, 1–0',
				},
			],
			[ 'timeline-event', { minute: "45'", kind: 'half-time' } ],
			[
				'timeline-event',
				{
					minute: "60'",
					kind: 'red-card',
					side: 'away',
					text: 'Castellan',
				},
			],
		],
	],
	'match-stats': [
		teams,
		[
			[ 'match-stat', { label: 'Shots', home: '9', away: '15' } ],
			[ 'match-stat', { label: 'Possession', home: '58%', away: '42%' } ],
		],
	],
	lineup: [
		{
			teamName: 'Home Side',
			formation: '1-2',
			players,
			bench: players.slice( 0, 2 ),
			coach: 'Whitfield',
		},
	],
	'form-guide': [
		{ teamName: 'Home Side' },
		[
			[
				'form-result',
				{ result: 'win', opponent: 'Away Side', score: '2–1' },
			],
			[ 'form-result', { result: 'loss' } ],
		],
	],
	'player-card': [
		{
			photo: {
				url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
				alt: '',
			},
			name: 'Abney',
			number: '9',
			position: 'Forward',
			team: 'Home Side',
		},
		[
			[ 'player-stat', { label: 'Goals', value: '7' } ],
			[ 'player-stat', { label: 'Assists', value: '3' } ],
		],
	],
	standings: [
		{
			caption: 'Example League',
			rows: [ 'Home Side', 'Away Side' ].map( ( team ) => ( {
				team,
				played: '17',
				points: '37',
				zone: 'zone-1',
			} ) ),
			zones: [ { slug: 'zone-1', label: 'Promotion' } ],
		},
	],
};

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
	await page.evaluate( () =>
		window.wp.data
			.dispatch( 'core/preferences' )
			.set( 'core/edit-post', 'welcomeGuide', false )
	);
	return page;
}

// Puts one block between two paragraphs.
const show = ( page, name, attributes, innerBlocks ) =>
	page.evaluate(
		( content ) => {
			const { createBlock } = window.wp.blocks;
			const create = ( [ child, values, children = [] ] ) =>
				createBlock( 'gaffr/' + child, values, children.map( create ) );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.resetBlocks( [
					createBlock( 'core/paragraph', { content: 'Before' } ),
					create( content ),
					createBlock( 'core/paragraph', { content: 'After' } ),
				] );
		},
		[ name, attributes, innerBlocks ]
	);

// Waits until the block has kept its height for a while, and returns it.
const getHeight = ( block ) =>
	block.evaluate( async ( element ) => {
		const read = () => element.getBoundingClientRect().height;
		let height = read();
		for ( let still = 0; still < 10; still++ ) {
			await new Promise( ( resolve ) => setTimeout( resolve, 30 ) );
			if ( read() !== height ) {
				height = read();
				still = 0;
			}
		}
		return Math.round( height * 10 ) / 10;
	} );

async function checkHeights( page, name, state, width ) {
	const block = page
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-' + name );
	await block.waitFor();
	await block.locator( '.components-spinner' ).waitFor( { state: 'hidden' } );
	const before = await getHeight( block );
	const changes = [];
	const compare = async ( what ) => {
		const height = await getHeight( block );
		if ( height !== before ) {
			changes.push( what + ': ' + before + ' to ' + height );
		}
	};

	const ids = await page.evaluate( () => {
		const { getBlockOrder } = window.wp.data.select( 'core/block-editor' );
		const [ , id ] = getBlockOrder();
		return [ id, ...getBlockOrder( id ) ];
	} );
	for ( const [ index, id ] of ids.entries() ) {
		await page.evaluate(
			( clientId ) =>
				window.wp.data
					.dispatch( 'core/block-editor' )
					.selectBlock( clientId ),
			id
		);
		await compare( index ? 'child ' + index : 'selected' );
	}
	const fields = block.locator( '[contenteditable="true"]' );
	for ( let index = 0; index < ( await fields.count() ); index++ ) {
		await fields.nth( index ).focus();
		await compare( 'field ' + ( index + 1 ) );
	}
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
	);
	await compare( 'deselected' );
	check(
		name + ', ' + state + ', keeps its height at ' + width + ' pixels',
		! changes.length,
		changes.join( ', ' ) || before
	);
}

await run( async () => {
	const { user, post } = setup();
	const page = await openEditor( await logIn( user ), post );
	for ( const width of WIDTHS ) {
		await page.locator( EDITOR ).evaluate( ( frame, value ) => {
			frame.style.width = value + 'px';
		}, width );
		for ( const [ name, content ] of Object.entries( FILLED ) ) {
			await show( page, name, ...content );
			await checkHeights( page, name, 'filled', width );
			await show( page, name );
			await checkHeights( page, name, 'empty', width );
		}
	}
	check(
		'No warnings or errors in the console',
		! page.problems.length,
		[ ...new Set( page.problems ) ].join( ' | ' )
	);
} );
