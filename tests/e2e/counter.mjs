#!/usr/bin/env node
/**
 * Checks the buttons that count laps, on a throwaway site with the plugin active. The
 * plugin has no sport with laps, so the page and the answers of the server get one here.
 * It creates its own post and user, and deletes them. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/counter.mjs
 */

import { EDITOR, check, logIn, openEditor, returns, run } from './helpers.mjs';

const LIVEBLOG = 'counter-e2e-1';

await run( async () => {
	const { user, post } = returns( `
	$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-author', 'user_email' => 'gaffr-e2e-author@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'author' ) );
	$post = wp_insert_post( array( 'post_title' => 'E2E counter', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"${ LIVEBLOG }","sport":"laps"} /--><!-- wp:spacer --><div style="height:100px" aria-hidden="true" class="wp-block-spacer"></div><!-- /wp:spacer -->' ) );
	gaffr_update_state( $post, '${ LIVEBLOG }', array( 'status' => 'live' ) );
	$r = array( 'user' => $user, 'post' => $post );
	` );
	const context = await logIn( user );
	await context.addInitScript( () => {
		let data;
		Object.defineProperty( window, 'gaffrEditor', {
			get: () => data,
			set: ( value ) => {
				data = {
					...value,
					sports: {
						laps: {
							kinds: [],
							units: {
								lap: {
									label: 'Lap',
									text: 'Lap %s',
									help: '',
									lasts: 0,
								},
							},
							columns: [],
							formations: [],
							field: {},
						},
					},
					// Any block will do as the one that follows.
					followers: [ 'core/spacer' ],
				};
			},
		} );
	} );
	let number = 41;
	let until = 0;
	let answer = 'at once';
	const sent = [];
	await context.route(
		( { href } ) =>
			decodeURIComponent( href ).includes( '/' + LIVEBLOG ) &&
			! href.includes( '/entries' ),
		async ( route ) => {
			const { count } = route.request().postDataJSON() ?? {};
			if ( count ) {
				sent.push( count.number );
				if ( answer === 'never' ) {
					return route.fulfill( {
						status: 500,
						json: { code: 'broken', message: 'Broken' },
					} );
				}
				if ( answer === 'late' ) {
					await new Promise( ( resolve ) =>
						setTimeout( resolve, 1200 )
					);
				}
				number = count.number;
				return route.fulfill( {
					json: { count: { number, until } },
				} );
			}
			const response = await route.fetch();
			return route.fulfill( {
				response,
				json: {
					...( await response.json() ),
					count: { number, until },
					followers: {},
				},
			} );
		}
	);

	const page = await openEditor( context, post );
	const canvas = page.frameLocator( EDITOR );
	const counter = canvas.getByRole( 'group', { name: 'Lap', exact: true } );
	const field = counter.getByRole( 'textbox' );
	const more = counter.getByRole( 'button', { name: 'Lap: one more' } );
	const see = ( state ) =>
		counter.getByText( state, { exact: true } ).waitFor();
	await see( 'Published' );

	// Longer than the wait after a click.
	const pause = () => page.waitForTimeout( 1400 );
	const isFocused = ( locator ) =>
		locator.evaluate( ( element ) => element.matches( ':focus' ) );
	await field.fill( '33' );
	await see( 'Not published yet' );
	await field.press( 'Escape' );
	const stayed = await isFocused( field );
	await pause();
	check(
		'Escape goes back to the published lap, and publishes nothing',
		sent.length === 0 && ( await field.inputValue() ) === '41' && stayed,
		sent.join() + ' ' + ( await field.inputValue() )
	);
	await more.click();
	await more.press( 'Escape' );
	await pause();
	check(
		'Escape also takes back a click',
		sent.length === 0 && ( await field.inputValue() ) === '41'
	);

	answer = 'late';
	await field.fill( '42' );
	await field.press( 'Enter' );
	await see( 'Publishing…' );
	const isStill = await isFocused( field );
	await field.press( 'Tab' );
	await see( 'Published' );
	answer = 'at once';
	check(
		'Enter publishes once and stays in the field, and Tab after it adds nothing',
		sent.join() === '42' && isStill,
		sent.join()
	);
	await field.fill( '43' );
	await field.press( 'Tab' );
	await see( 'Published' );
	const isNext = await isFocused( more );
	await field.fill( '44' );
	await canvas.getByRole( 'textbox', { name: 'Entry text' } ).click();
	await see( 'Published' );
	check(
		'Tab goes to the next button and publishes, and so does a click elsewhere',
		sent.join() === '42,43,44' && isNext,
		sent.join()
	);
	await field.fill( '' );
	await field.press( 'Enter' );
	await pause();
	check(
		'An empty field goes back to the published lap',
		sent.length === 3 && ( await field.inputValue() ) === '44'
	);

	// A new entry starts with the lap, for as long as readers see it.
	const form = canvas.locator(
		'.gaffr-liveblog__composer .gaffr-entry-form'
	);
	const lap = form.getByRole( 'textbox', { name: 'Lap or time' } );
	const text = form.getByRole( 'textbox', { name: 'Entry text' } );
	const published = [];
	page.on( 'request', ( request ) => {
		const { minute } = request.postDataJSON?.() ?? {};
		if ( request.url().includes( 'entries' ) && minute !== undefined ) {
			published.push( minute );
		}
	} );
	const publish = async () => {
		const saved = page.waitForResponse(
			( response ) =>
				response.url().includes( 'entries' ) &&
				response.request().method() === 'POST'
		);
		await form.getByRole( 'button', { name: 'Publish Entry' } ).click();
		await saved;
	};
	const lasts = async ( value, seconds ) => {
		until = Math.floor( Date.now() / 1000 ) + seconds;
		await field.fill( String( value ) );
		await field.press( 'Enter' );
		await see( 'Published' );
	};
	const waitUntilOld = () => see( 'Readers see “Live” now' );
	await lasts( 45, 60 );
	const start = await lap.inputValue();
	await text.click();
	await page.keyboard.type( 'Right after the lap' );
	await publish();
	check(
		'An entry gets the lap that readers see',
		start === '45' && published.join() === '45',
		start + ' ' + published.join()
	);

	await lasts( 46, 5 );
	await text.click();
	await page.keyboard.type( 'Written slowly' );
	const during = await lap.inputValue();
	await waitUntilOld();
	await page.waitForTimeout( 100 );
	const after = [
		await lap.inputValue(),
		await lap.getAttribute( 'placeholder' ),
		await field.inputValue(),
	].join();
	await publish();
	check(
		'A lap that gets old while somebody writes goes out of the entry, and stays in the counter',
		during === '46' && after === ',Lap,46' && published.at( -1 ) === '',
		during + ' ' + after + ' ' + published.at( -1 )
	);

	await lasts( 47, 5 );
	await text.click();
	await page.keyboard.type( 'One' );
	await page.waitForTimeout( 700 );
	await page.keyboard.type( ' two' );
	await waitUntilOld();
	await page.keyboard.press( 'ControlOrMeta+z' );
	await page.waitForTimeout( 100 );
	check(
		'Undo does not bring an old lap back',
		( await lap.inputValue() ) === '',
		await lap.inputValue()
	);
	await lap.press( 'ArrowUp' );
	const counted = await lap.inputValue();
	await publish();
	check(
		'The arrow keys still count from it, and a chosen lap is published',
		counted === '48' && published.at( -1 ) === '48',
		counted + ' ' + published.at( -1 )
	);

	await lasts( 49, 5 );
	await lap.fill( '' );
	await lap.fill( '49' );
	await text.click();
	await page.keyboard.type( 'Typed' );
	await waitUntilOld();
	await publish();
	check(
		'A lap that was typed stays, however old it is',
		published.at( -1 ) === '49',
		published.at( -1 )
	);
	until = 0;
	await more.click();
	await see( 'Published' );
	check(
		'Plus counts from the last lap',
		sent.at( -1 ) === 50,
		sent.at( -1 )
	);

	const measure = () =>
		counter.evaluate( ( element ) =>
			[ 'button:first-of-type', 'input', 'button:last-of-type' ]
				.map( ( selector ) => {
					const { x, y, width } = element
						.querySelector( selector )
						.getBoundingClientRect();
					return [ x, y, width ].join();
				} )
				.join( ' ' )
		);
	const moved = [];
	for ( const [ width, dir ] of [
		[ 1280, 'ltr' ],
		[ 390, 'ltr' ],
		[ 320, 'rtl' ],
	] ) {
		await page.setViewportSize( { width, height: 900 } );
		await canvas.locator( 'body' ).evaluate( ( body, direction ) => {
			body.ownerDocument.documentElement.dir = direction;
		}, dir );
		for ( const from of [ 9, 99 ] ) {
			const places = [];
			const look = async ( state ) => {
				await see( state );
				places.push( await measure() );
			};
			await field.fill( String( from ) );
			await field.press( 'Enter' );
			await look( 'Published' );
			answer = 'late';
			await more.click();
			await look( 'Not published yet' );
			await look( 'Publishing…' );
			await look( 'Published' );
			answer = 'never';
			await more.click();
			await look( 'Could not be published' );
			answer = 'at once';
			await field.press( 'Enter' );
			await look( 'Published' );
			if ( new Set( places ).size > 1 ) {
				moved.push( width + ': ' + places.join( ' | ' ) );
			}
		}
	}
	check(
		'The buttons and the number never move, whatever the state says',
		moved.length === 0,
		moved.join( ' ' )
	);
	await context.unrouteAll( { behavior: 'ignoreErrors' } );
} );
