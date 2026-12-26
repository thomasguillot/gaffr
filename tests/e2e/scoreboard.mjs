#!/usr/bin/env node
/**
 * Checks that a scoreboard on a phone keeps the names of the teams in one piece, on a
 * throwaway site with the plugin active. It creates its own posts and user, and deletes
 * them. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/scoreboard.mjs
 */

/* eslint-disable no-console -- command-line script. */
import {
	EDITOR,
	check,
	logIn,
	newContext,
	nextPoll,
	openEditor,
	openReader,
	returns,
	run,
} from './helpers.mjs';

const CREST =
	'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 9 9%22/%3E';
const NAMES = [
	[ 'Arden', 'Imber' ],
	[ 'Tarrow Bay', 'Lantern Falls' ],
	[ 'Saltmarrow', 'Tidemouths' ],
	[ 'Brackenholt', 'Wintermarsh' ],
	[ 'Port Vessel Athletic', 'Upper Sandrell Rovers' ],
	[ 'Northwaterfields', 'Lambermarshwood' ],
	[ 'Northwaterburyfields', 'Cinderbridgehampton' ],
];
const SCORES = [
	[ '1', '0' ],
	[ '27', '21' ],
	[ '104', '98' ],
];

const block = ( name, attributes ) =>
	'<!-- wp:gaffr/' + name + ' ' + JSON.stringify( attributes ) + ' /-->';

const BOARDS = NAMES.flatMap( ( [ homeName, awayName ] ) =>
	SCORES.flatMap( ( [ homeScore, awayScore ] ) =>
		[ true, false ].map( ( isLive ) =>
			block( 'scoreboard', {
				source: 'manual',
				homeName,
				awayName,
				homeScore,
				awayScore,
				state: isLive ? 'live' : 'ended',
				status: isLive ? '64’' : 'After extra time',
				...( isLive && {
					homeCrest: { url: CREST },
					awayCrest: { url: CREST },
				} ),
			} )
		)
	)
)
	.concat(
		NAMES.map( ( [ homeName, awayName ] ) =>
			block( 'scoreboard', {
				source: 'manual',
				homeName,
				awayName,
				versus: 'Postponed until further notice',
				homeCrest: { url: CREST },
				awayCrest: { url: CREST },
			} )
		)
	)
	.join( '' );

const setUp = () =>
	returns( `
	$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-author', 'user_email' => 'gaffr-e2e-author@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'author' ) );
	$make = static fn( $title, $content ) => wp_insert_post( array( 'post_title' => 'E2E ' . $title, 'post_status' => 'publish', 'post_author' => $user, 'post_content' => $content ) );
	$all  = $make( 'scoreboards', '${ BOARDS }' );
	$live = $make( 'live score', '${ block( 'scoreboard', {
		homeName: 'Saltmarrow',
		awayName: 'Arden',
	} ) }${ block( 'liveblog', { liveblogId: 'e2e-board-0001' } ) }' );
	gaffr_update_state( $live, 'e2e-board-0001', array( 'status' => 'live' ) );
	gaffr_update_score( $live, 'e2e-board-0001', array( 'homeScore' => '9', 'awayScore' => '7' ) );
	$r = array( 'user' => $user, 'all' => get_permalink( $all ), 'live' => $live, 'liveUrl' => get_permalink( $live ) );
	` );

/**
 * Find the names that are broken inside a word, and what sticks out of its scoreboard.
 *
 * @param {Object} page Page.
 * @return {Promise<string[]>} Names and scores.
 */
const findProblems = ( page ) =>
	page.locator( '.wp-block-gaffr-scoreboard' ).evaluateAll( ( boards ) =>
		boards.flatMap( ( board ) => {
			const names = board.querySelectorAll( '.gaffr-scoreboard__name' );
			const isBroken = ( { firstChild: text } ) =>
				[ ...text.data.matchAll( /\S+/g ) ].some( ( match ) => {
					const range = document.createRange();
					range.setStart( text, match.index );
					range.setEnd( text, match.index + match[ 0 ].length );
					return range.getClientRects().length > 1;
				} );
			const { left, right } = board.getBoundingClientRect();
			const sticksOut = ( element ) => {
				const box = element.getBoundingClientRect();
				return box.left < left - 1 || box.right > right + 1;
			};
			const parts = board.querySelectorAll(
				'.gaffr-scoreboard__name, .gaffr-scoreboard__digits, .gaffr-scoreboard__crest'
			);
			return [ ...names ].some( isBroken ) ||
				[ ...parts ].some( sticksOut )
				? board.innerText.replace( /\s+/g, ' ' )
				: [];
		} )
	);

const getLayout = ( root ) =>
	root.evaluate( ( board ) => {
		const [ home, away ] = [
			...board.querySelectorAll( '.gaffr-scoreboard__name' ),
		].map( ( name ) => name.getBoundingClientRect().top );
		return Math.abs( home - away ) < 4 ? 'side by side' : 'rows';
	} );

await run( async () => {
	const { user, all, live, liveUrl } = setUp();
	const context = await newContext();
	const page = await context.newPage();
	for ( const width of [ 320, 360, 390, 430, 700, 1280 ] ) {
		await page.setViewportSize( { width, height: 900 } );
		await page.goto( all );
		await page.evaluate( () => document.fonts.ready );
		const problems = await findProblems( page );
		check(
			'No name breaks inside a word at ' + width,
			! problems.length,
			problems.join( ' | ' )
		);
	}
	await page.setViewportSize( { width: 390, height: 900 } );
	const boards = page.locator( '.wp-block-gaffr-scoreboard' );
	check(
		'Short names stay next to the score on a phone',
		( await getLayout( boards.nth( 0 ) ) ) === 'side by side' &&
			( await getLayout( boards.nth( SCORES.length * 2 ) ) ) ===
				'side by side'
	);

	const reader = await openReader( liveUrl, {
		viewport: { width: 390, height: 900 },
	} );
	await reader.firstPoll;
	const board = reader.locator( '.wp-block-gaffr-scoreboard' );
	const setScore = async ( values ) => {
		returns(
			`gaffr_update_score( ${ live }, 'e2e-board-0001', array( ${ values } ) ); $r = 1;`
		);
		await nextPoll( reader );
		return getLayout( board );
	};
	const before = await getLayout( board );
	const layouts = [];
	for ( const status of [ 'Half-time', '46’', 'After extra time' ] ) {
		layouts.push( await setScore( `'status' => '${ status }'` ) );
	}
	check(
		'The layout stays whatever the status says',
		layouts.every( ( layout ) => layout === before ),
		layouts.join( ', ' )
	);
	const after = await setScore( "'homeScore' => '27', 'awayScore' => '21'" );
	check(
		'An open page makes room when the score gets longer',
		before === 'side by side' && after === 'rows',
		before + ', ' + after
	);

	const editor = await openEditor( await logIn( user ), live );
	const canvasBoard = editor
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-scoreboard[data-gaffr-fit="1"]' );
	await canvasBoard.waitFor();
	check(
		'The editor knows how much room the names need',
		( await canvasBoard.count() ) === 1 && ! editor.problems.length,
		editor.problems.join( ' | ' )
	);
} );
