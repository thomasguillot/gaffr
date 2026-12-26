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
	foreach ( get_posts( array( 'post_type' => 'post', 'post_status' => 'any', 'numberposts' => -1 ) ) as $post ) { if ( 0 === strpos( $post->post_title, 'E2E ' ) ) { wp_delete_post( $post->ID, true ); } }
	foreach ( get_users( array( 'search' => 'gaffr-e2e-*' ) ) as $user ) { wp_delete_user( $user->ID ); }
	echo '@@1';
	` );

export const browser = await chromium.launch( {
	executablePath: process.env.CHROMIUM || undefined,
} );
export const newContext = ( options = {} ) =>
	browser.newContext( {
		ignoreHTTPSErrors: true,
		viewport: { width: 1280, height: 900 },
		...options,
	} );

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
