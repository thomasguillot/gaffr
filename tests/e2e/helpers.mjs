/**
 * What the browser tests share.
 *
 * SITE_URL  Site address. Default: http://localhost:8888
 * WP_CLI    Command that runs WP-CLI on the site. Default: wp
 * CHROMIUM  Path to a Chromium binary. Default: the one Playwright installed.
 */

/* eslint-disable no-console -- command-line script. */
import { execSync } from 'node:child_process';
import { chromium } from 'playwright';

export const SITE = process.env.SITE_URL || 'http://localhost:8888';
const WP = process.env.WP_CLI || 'wp';
export const EDITOR = 'iframe[name="editor-canvas"]';

let passed = 0;
const failures = [];
export function check( label, ok, detail = '' ) {
	if ( ok ) {
		passed++;
	} else {
		failures.push( label );
	}
	console.log(
		( ok ? 'ok    ' : 'FAIL  ' ) +
			label +
			( detail !== '' ? ' (' + detail + ')' : '' )
	);
}

export const php = ( code ) => {
	const out = execSync( WP + ' eval-file -', {
		input: '<?php ' + code,
		encoding: 'utf8',
	} );
	return JSON.parse( out.slice( out.indexOf( '@@' ) + 2 ) || 'null' );
};
export const returns = ( code ) =>
	php( code + ' echo "@@" . wp_json_encode( $r );' );

export const cleanUp = () =>
	php( `
	require_once ABSPATH . 'wp-admin/includes/user.php';
	foreach ( get_posts( array( 'post_type' => array( 'post', 'page', 'gaffr_competition', 'wp_template_part' ), 'post_status' => array( 'any', 'trash' ), 'numberposts' => -1 ) ) as $post ) { if ( 0 === strpos( $post->post_title, 'E2E ' ) ) { wp_delete_post( $post->ID, true ); } }
	foreach ( get_users( array( 'search' => 'gaffr-e2e-*' ) ) as $user ) { wp_delete_user( $user->ID ); }
	echo '@@1';
	` );

export const browser = await chromium.launch( {
	executablePath: process.env.CHROMIUM || undefined,
	// So that a request that is not answered below fails everywhere, and not only
	// on the day that a host is down.
	args: [
		'--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ' +
			new URL( SITE ).hostname,
	],
} );

const EMPTY_FILES = {
	script: { contentType: 'text/javascript' },
	stylesheet: { contentType: 'text/css' },
	image: {
		contentType: 'image/svg+xml',
		body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
	},
};

export async function newContext( options = {} ) {
	const context = await browser.newContext( {
		ignoreHTTPSErrors: true,
		viewport: { width: 1280, height: 900 },
		...options,
	} );
	// WordPress loads avatars and pictures from other hosts, which are not what is
	// tested here.
	await context.route(
		( { protocol, origin } ) =>
			protocol.startsWith( 'http' ) && origin !== new URL( SITE ).origin,
		( route ) =>
			route.fulfill( {
				headers: { 'access-control-allow-origin': '*' },
				body: '',
				...EMPTY_FILES[ route.request().resourceType() ],
			} )
	);
	return context;
}

export async function logIn( userId ) {
	const context = await newContext();
	const cookies = returns( `
		$expires = time() + HOUR_IN_SECONDS;
		$token   = WP_Session_Tokens::get_instance( ${ userId } )->create( $expires );
		$secure  = 'https' === wp_parse_url( home_url(), PHP_URL_SCHEME );
		$r       = array( array( $secure ? SECURE_AUTH_COOKIE : AUTH_COOKIE, wp_generate_auth_cookie( ${ userId }, $expires, $secure ? 'secure_auth' : 'auth', $token ) ), array( LOGGED_IN_COOKIE, wp_generate_auth_cookie( ${ userId }, $expires, 'logged_in', $token ) ) );
	` );
	await context.addCookies(
		cookies.map( ( [ name, value ] ) => ( {
			name,
			value: encodeURIComponent( value ),
			url: SITE,
		} ) )
	);
	return context;
}

/**
 * Opens a post in the editor.
 *
 * @param {Object} context Browser context of someone who is logged in.
 * @param {number} post    Post ID.
 * @return {Object} The page. Its `problems` are the errors and warnings so far.
 */
export async function openEditor( context, post ) {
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

// Counts polls and replaces the clock, so an interval passes in an instant.
export async function openReader( url, { fakeClock = true, viewport } = {} ) {
	const context = await newContext( viewport ? { viewport } : {} );
	const page = await context.newPage();
	page.polls = 0;
	page.unanswered = 0;
	page.on( 'request', ( request ) => {
		if ( request.url().includes( '/updates' ) ) {
			page.polls++;
			page.unanswered++;
		}
	} );
	for ( const event of [ 'requestfinished', 'requestfailed' ] ) {
		page.on( event, ( request ) => {
			if ( request.url().includes( '/updates' ) ) {
				page.unanswered--;
			}
		} );
	}
	if ( fakeClock ) {
		await page.clock.install();
	}
	const first = page.waitForResponse( ( response ) =>
		response.url().includes( '/updates' )
	);
	await page.goto( url );
	page.firstPoll = first.catch( () => null );
	return page;
}
// The toolbar and menus are outside the canvas.
export const chooseOption = async ( page, target, button, item ) => {
	await target.getByRole( 'button', { name: button } ).click();
	await page.getByRole( 'menu' ).getByText( item, { exact: true } ).click();
};
export const settle = () =>
	new Promise( ( resolve ) => setTimeout( resolve, 700 ) );
export async function nextPoll( page, seconds = 0 ) {
	// In small steps that wait for the answer to a request, because the next
	// interval and the page's own 20-second limit both run on this clock. An
	// answer can seem to take 10 seconds on it, and the page then asks again after
	// up to 100, so without a time this goes on until it has.
	const before = page.polls;
	const limit = seconds || 121;
	for (
		let elapsed = 0;
		elapsed < limit && ( seconds || page.polls === before );
		elapsed += 10
	) {
		await page.clock.runFor( Math.min( 10, limit - elapsed ) * 1000 );
		const deadline = Date.now() + 10000;
		do {
			await new Promise( ( resolve ) => setTimeout( resolve, 120 ) );
		} while ( page.unanswered > 0 && Date.now() < deadline );
	}
	await settle();
}

/**
 * Runs a test, then removes what it created and ends the process.
 *
 * @param {Function} test The test.
 */
export async function run( test ) {
	try {
		cleanUp();
		await test();
	} catch ( error ) {
		failures.push( error.message );
		console.error( error );
	} finally {
		await browser.close();
		cleanUp();
	}
	console.log( '\n' + passed + ' passed, ' + failures.length + ' failed' );
	process.exit( failures.length ? 1 : 0 );
}
