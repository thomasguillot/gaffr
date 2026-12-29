#!/usr/bin/env node
/**
 * Checks competitions in a browser: what readers see while two editors work, and the
 * screens of the editor. It creates its own posts and users on a throwaway site, and deletes
 * them. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/competition.mjs
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import {
	EDITOR,
	check,
	logIn,
	newContext,
	openEditor,
	php,
	returns,
	run,
	settle,
} from './helpers.mjs';

const AXE = readFileSync(
	createRequire( import.meta.url ).resolve( 'axe-core/axe.min.js' ),
	'utf8'
);
const ID = 'e2e0matchday';

const setUp = () =>
	returns( `
	$r = array();
	foreach ( array( 'editor', 'author' ) as $role ) {
		$r[ $role ] = wp_insert_user( array( 'user_login' => 'gaffr-e2e-' . $role, 'user_email' => 'gaffr-e2e-' . $role . '@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => $role ) );
	}
	$teams = array();
	foreach ( array( 'alder' => array( 3, 2, 1, 0, 6, 2, 7 ), 'birch' => array( 3, 2, 0, 1, 5, 4, 6 ), 'cedar' => array( 3, 1, 0, 2, 3, 5, 3 ), 'dogwood' => array( 3, 0, 1, 2, 2, 5, 1 ) ) as $id => $row ) {
		$teams[] = array( 'id' => $id, 'name' => ucfirst( $id ) . ' Athletic', 'start' => array_combine( array( 'played', 'won', 'drawn', 'lost', 'for', 'against', 'points' ), $row ) );
	}
	$block = static fn( $name, $attributes ) => get_comment_delimited_block_content( 'gaffr/' . $name, $attributes, '' );
	$c     = wp_insert_post( array( 'post_type' => 'gaffr_competition', 'post_status' => 'publish', 'post_title' => 'E2E League', 'post_content' => wp_slash( $block( 'competition', array( 'teams' => $teams, 'zones' => array( array( 'label' => 'Champions', 'from' => 1, 'to' => 1 ) ) ) ) ) ) );
	$both  = $block( 'live-scores', array( 'competition' => $c ) ) . $block( 'standings', array( 'source' => 'competition', 'competition' => $c, 'showMovement' => true ) );
	$other = gaffr_create_match( $c, array( 'home' => 'cedar', 'away' => 'dogwood', 'kickoff' => time() - 600 ) );
	$own   = gaffr_create_match( $c, array( 'home' => 'alder', 'away' => 'birch', 'kickoff' => time() - 600 ) );
	gaffr_update_match( $c, $other['id'], array( 'status' => 'live' ) );
	$post = wp_insert_post( array( 'post_title' => 'E2E match', 'post_status' => 'publish', 'post_author' => $r['author'], 'post_content' => wp_slash( $block( 'scoreboard', array() ) . $both . $block( 'liveblog', array( 'liveblogId' => '${ ID }', 'competition' => $c, 'homeTeam' => 'alder', 'awayTeam' => 'birch', 'interval' => 30 ) ) ) ) );
	$wide = $block( 'live-scores', array( 'competition' => $c, 'align' => 'wide' ) ) . $block( 'standings', array( 'source' => 'competition', 'competition' => $c, 'showMovement' => true ) );
	$page = wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'E2E front', 'post_status' => 'publish', 'post_content' => wp_slash( $wide ) ) );
	$r += array( 'competition' => $c, 'other' => $other['id'], 'own' => $own['id'], 'post' => $post, 'page' => $page, 'postUrl' => get_permalink( $post ), 'pageUrl' => get_permalink( $page ) );
` );

async function openPage( url, { width = 1280, ...options } = {} ) {
	const context = await newContext( {
		viewport: { width, height: 900 },
		...options,
	} );
	const page = await context.newPage();
	page.asked = { liveblogs: 0, competitions: 0 };
	page.unanswered = 0;
	page.problems = [];
	page.on( 'pageerror', ( { message } ) => {
		// The clock of the test has no navigation timing, which WordPress reads.
		if ( ! message.includes( 'domContentLoadedEventStart' ) ) {
			page.problems.push( message );
		}
	} );
	page.on( 'request', ( request ) => {
		const [ , route ] =
			request.url().match( /gaffr\/v1\/(\w+)\/.*updates/ ) ?? [];
		if ( route ) {
			page.asked[ route ]++;
			page.unanswered++;
		}
	} );
	for ( const event of [ 'requestfinished', 'requestfailed' ] ) {
		page.on( event, ( request ) => {
			if ( /gaffr\/v1\/.*updates/.test( request.url() ) ) {
				page.unanswered--;
			}
		} );
	}
	await page.clock.install();
	await page.goto( url );
	await settle();
	return page;
}

async function pass( page, seconds ) {
	for ( let elapsed = 0; elapsed < seconds; elapsed += 10 ) {
		await page.clock.runFor( 10000 );
		// On the clock of the page, an answer that is still on its way would seem slow, and the
		// page would wait longer before it asks again.
		const deadline = Date.now() + 10000;
		do {
			await new Promise( ( resolve ) => setTimeout( resolve, 150 ) );
		} while ( page.unanswered > 0 && Date.now() < deadline );
	}
	await settle();
}

const readTable = ( page ) =>
	page.evaluate( () =>
		Array.from(
			document.querySelectorAll( '.gaffr-standings__row' ),
			( row ) =>
				[
					row
						.querySelector( '.gaffr-standings__position' )
						.firstChild.nodeValue.trim(),
					row.dataset.gaffrKey,
					row.querySelector( '.gaffr-standings__points' ).textContent,
				].join( ' ' ) +
				( row.className.includes( 'zone-1' ) ? ' zone' : '' )
		).join( ', ' )
	);
const readScores = ( page ) =>
	page.evaluate( () =>
		Array.from(
			document.querySelectorAll( '.gaffr-live-scores__game' ),
			( game ) =>
				Array.from(
					game.querySelectorAll( '.gaffr-live-scores__digits' ),
					( digits ) => digits.textContent
				).join( '-' )
		).join( ' ' )
	);
const getHeights = ( page ) =>
	page.evaluate( () =>
		[ 'scoreboard', 'live-scores', 'standings' ].map( ( name ) =>
			Math.round(
				document
					.querySelector( '.wp-block-gaffr-' + name )
					?.getBoundingClientRect().height ?? 0
			)
		)
	);

const publish = ( { post }, data ) =>
	returns(
		`$r = gaffr_save_entry( ${ post }, '${ ID }', json_decode( '${ JSON.stringify(
			data
		) }', true ) );`
	);
const setStatus = ( { post }, status ) =>
	php(
		`gaffr_update_state( ${ post }, '${ ID }', array( 'status' => '${ status }' ) ); echo '@@1';`
	);

async function checkAxe( page, label, scope ) {
	await page.evaluate( AXE );
	const violations = await page.evaluate(
		( selector ) =>
			window.axe
				.run( selector, {
					runOnly: [ 'wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa' ],
				} )
				.then( ( result ) =>
					result.violations.map(
						( { id, nodes } ) => id + ' ' + nodes[ 0 ].target
					)
				),
		scope
	);
	check( label, violations.length === 0, violations.join( ', ' ) );
}

async function checkReaders( ids ) {
	const pages = [];
	for ( const width of [ 320, 390, 782, 1440 ] ) {
		pages.push( await openPage( ids.postUrl, { width } ) );
	}
	const front = await openPage( ids.pageUrl );
	const calm = await openPage( ids.pageUrl, { reducedMotion: 'reduce' } );
	check(
		'in a wide block both teams are on one line with the score',
		await front.evaluate( () => {
			const { offsetHeight } = document.querySelector(
				'.gaffr-live-scores__teams'
			);
			const { lineHeight } = window.getComputedStyle(
				document.querySelector( '.gaffr-live-scores__name' )
			);
			return offsetHeight < parseFloat( lineHeight ) * 1.5;
		} )
	);
	const before = await Promise.all( pages.map( getHeights ) );
	check(
		'a match without a score has none in the list',
		( await readScores( front ) ) === '0-0 -',
		await readScores( front )
	);

	setStatus( ids, 'live' );
	publish( ids, {
		kind: 'goal',
		team: 'away',
		minute: '9',
		player: 'Kestrelby (og)',
	} );
	for ( const page of [ ...pages, front, calm ] ) {
		await pass( page, 330 );
	}
	const table = '1 birch 9 zone, 2 alder 7, 3 cedar 4, 4 dogwood 2';
	for ( const page of [ pages[ 0 ], front, calm ] ) {
		check(
			'a goal changes the table of open pages',
			( await readTable( page ) ) === table,
			await readTable( page )
		);
		check(
			'a goal changes the scores of open pages',
			( await readScores( page ) ) === '0-0 0-1',
			await readScores( page )
		);
	}
	const after = await Promise.all( pages.map( getHeights ) );
	check(
		'nothing grows with the first score and scorer',
		JSON.stringify( before ) === JSON.stringify( after ),
		JSON.stringify( [ before, after ] )
	);
	check(
		'no page scrolls sideways',
		(
			await Promise.all(
				pages.map( ( page ) =>
					page.evaluate(
						() =>
							document.documentElement.scrollWidth <=
							window.innerWidth
					)
				)
			)
		).every( Boolean )
	);

	const asked = { ...pages[ 3 ].asked };
	await pass( pages[ 3 ], 180 );
	check(
		'a page with a live blog asks for nothing more',
		pages[ 3 ].asked.competitions === asked.competitions &&
			pages[ 3 ].asked.liveblogs > asked.liveblogs,
		JSON.stringify( [ asked, pages[ 3 ].asked ] )
	);

	const listen = ( page ) =>
		page.evaluate( () => {
			window.heard = [];
			document.querySelectorAll( '[role="status"]' ).forEach( ( node ) =>
				new window.MutationObserver( () => {
					if ( node.textContent ) {
						window.heard.push( node.textContent );
					}
				} ).observe( node, { childList: true } )
			);
			window.moves = 0;
			const { animate } = window.Element.prototype;
			window.Element.prototype.animate = function ( ...options ) {
				window.moves++;
				return animate.apply( this, options );
			};
		} );
	await Promise.all( [ pages[ 3 ], front, calm ].map( listen ) );
	php(
		`gaffr_update_match( ${ ids.competition }, ${ ids.other }, array( 'add' => array( 'away' => array( 'score' => 1 ) ) ) ); echo '@@1';`
	);
	for ( const page of [ pages[ 3 ], front, calm ] ) {
		await passUntil( page, () =>
			page.evaluate( () => window.heard.length > 0 )
		);
		// Once more, to hear whether it says it twice.
		await pass( page, 80 );
		const heard = await page.evaluate( () => window.heard );
		check(
			'a goal elsewhere is announced once',
			heard.join() === 'Cedar Athletic 0, Dogwood Athletic 1.',
			heard.join( ' | ' )
		);
		check(
			'the table follows',
			( await readTable( page ) ) ===
				'1 birch 9 zone, 2 alder 7, 3 dogwood 4, 4 cedar 3',
			await readTable( page )
		);
	}
	const getMoves = ( page ) => page.evaluate( () => window.moves );
	check( 'rows move', ( await getMoves( front ) ) > 0 );
	check(
		'nothing moves for somebody who asked for less motion',
		( await getMoves( calm ) ) === 0
	);

	const hide = ( page, isHidden ) =>
		page.evaluate( ( value ) => {
			Object.defineProperty( document, 'hidden', {
				configurable: true,
				get: () => value,
			} );
			document.dispatchEvent( new window.Event( 'visibilitychange' ) );
		}, isHidden );
	await hide( front, true );
	const inBackground = front.asked.competitions;
	await pass( front, 300 );
	check(
		'a tab in the background does not ask',
		front.asked.competitions === inBackground
	);
	await hide( front, false );
	await pass( front, 10 );
	check(
		'it asks again when it is back',
		front.asked.competitions === inBackground + 1,
		front.asked.competitions - inBackground
	);

	await checkAxe(
		front,
		'the page has no problems for axe',
		'.entry-content'
	);
	await checkLook( ids );

	const live = pages[ 3 ];
	const readBoard = () =>
		live.evaluate( () => {
			const board = document.querySelector(
				'.wp-block-gaffr-scoreboard'
			);
			return [
				board.className.match( /is-(live|ended)/ )?.[ 1 ],
				board.querySelector( '.gaffr-scoreboard__status-text' )
					.textContent,
				board.querySelector( '.gaffr-scoreboard__dot' ).hidden,
			].join();
		} );
	for ( const [ status, board, heard ] of [
		[ 'abandoned', 'ended,Abandoned,true', 'Abandoned.' ],
		[ '', 'live,9′,false', 'Live.' ],
	] ) {
		await live.evaluate( () => {
			window.heard = [];
		} );
		php(
			`gaffr_update_match( ${ ids.competition }, ${ ids.own }, array( 'status' => '${ status }' ) ); echo '@@1';`
		);
		const getHeard = () => live.evaluate( () => window.heard.join() );
		for ( let tries = 0; tries < 20; tries++ ) {
			await pass( live, 10 );
			if (
				( await readBoard() ) === board &&
				( await getHeard() ).startsWith( heard )
			) {
				break;
			}
		}
		check(
			'the scoreboard follows a match that is called off, and back',
			( await readBoard() ) === board,
			await readBoard()
		);
		check(
			'readers hear it',
			( await getHeard() ).startsWith( heard ),
			await getHeard()
		);
	}

	publish( ids, { kind: 'full-time', minute: '90' } );
	setStatus( ids, 'ended' );
	await pass( pages[ 3 ], 70 );
	const ended = pages[ 3 ].asked.competitions;
	// A slow answer makes the next wait longer.
	for (
		let tries = 0;
		tries < 40 && pages[ 3 ].asked.competitions === ended;
		tries++
	) {
		await pass( pages[ 3 ], 10 );
	}
	check(
		'after its own match, a page asks for the others',
		pages[ 3 ].asked.competitions > ended,
		pages[ 3 ].asked.competitions - ended
	);
	php(
		`gaffr_update_match( ${ ids.competition }, ${ ids.other }, array( 'status' => 'full-time' ) ); echo '@@1';`
	);
	await pass( front, 130 );
	const atEnd = front.asked.competitions;
	await pass( front, 300 );
	check(
		'nobody asks when the round is over',
		front.asked.competitions === atEnd,
		front.asked.competitions - atEnd
	);
	check(
		'the table says so',
		( await front.locator( '.gaffr-standings__stand' ).textContent() ) ===
			'After Matchday 4',
		await front.locator( '.gaffr-standings__stand' ).textContent()
	);
	check(
		'nobody plays any more',
		( await front
			.locator( '.gaffr-standings__playing:not([data-off])' )
			.count() ) === 0
	);
	await checkFailures( ids );
	const problems = [ ...pages, front, calm ].flatMap(
		( page ) => page.problems
	);
	check(
		'no errors in readers',
		problems.length === 0,
		problems.join( ' ' )
	);
}

// Text at twice the size on a phone, and a group with colors of its own.
async function checkLook( ids ) {
	const page = await openPage( ids.pageUrl, { width: 390 } );
	await page.addStyleTag( {
		content: 'html { font-size: 200% !important; }',
	} );
	const broken = await page.evaluate( () =>
		Array.from(
			document.querySelectorAll( '.gaffr-live-scores__name' ),
			( { firstChild } ) =>
				Array.from( firstChild.data.matchAll( /\S+/g ), ( word ) => {
					const range = document.createRange();
					range.setStart( firstChild, word.index );
					range.setEnd( firstChild, word.index + word[ 0 ].length );
					return range.getClientRects().length > 1 ? word[ 0 ] : '';
				} )
		)
			.flat()
			.filter( Boolean )
	);
	check(
		'no name breaks inside a word when text is twice as large',
		broken.length === 0,
		broken.join()
	);
	const colors = await page.evaluate( () => {
		const group = document.createElement( 'div' );
		group.className = 'has-text-color';
		group.style.color = 'rgb(1, 2, 3)';
		const block = document.querySelector( '.wp-block-gaffr-live-scores' );
		block.before( group );
		group.append( block );
		return Array.from(
			block.querySelectorAll( '.gaffr-live-scores__link' ),
			( link ) => window.getComputedStyle( link ).color
		);
	} );
	check(
		'links have the text color of a group',
		colors.length > 0 &&
			colors.every( ( color ) => color === 'rgb(1, 2, 3)' ),
		colors.join()
	);
}

// A site that is down long after the last match, and an open page that comes back.
async function checkFailures( ids ) {
	php(
		`gaffr_update_match( ${ ids.competition }, ${ ids.other }, array( 'status' => 'live' ) ); echo '@@1';`
	);
	for ( const url of [ ids.pageUrl, ids.postUrl ] ) {
		const page = await openPage( url );
		await pass( page, 80 );
		await page.route( /gaffr\/v1\/.*updates/, ( route ) =>
			route.fulfill( { status: 500, body: '' } )
		);
		await page.clock.fastForward( 6 * 3600 * 1000 );
		const before = page.asked.competitions + page.asked.liveblogs;
		await pass( page, 1800 );
		const asked = page.asked.competitions + page.asked.liveblogs - before;
		check(
			'a page asks a site that is down only now and then',
			asked > 0 && asked <= 20,
			asked + ' requests in half an hour'
		);
	}
	php(
		`gaffr_update_match( ${ ids.competition }, ${ ids.other }, array( 'status' => 'full-time' ) ); echo '@@1';`
	);
}

const getMatch = ( ids, id ) =>
	returns(
		`$r = gaffr_get_competition_match( ${ ids.competition }, ${ id } );`
	);

const selectLiveblog = ( page ) =>
	page.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		const block = select( 'core/block-editor' )
			.getBlocks()
			.find( ( { name } ) => name === 'gaffr/liveblog' );
		dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		dispatch( 'core/interface' ).enableComplementaryArea(
			'core',
			'edit-post/block'
		);
	} );

async function checkEditors( ids ) {
	const context = await logIn( ids.editor );
	const first = await openEditor( context, ids.competition );
	// The lock of WordPress lets only one in there. The other one has a match post open.
	const second = await openEditor( await logIn( 1 ), ids.post );
	await selectLiveblog( second );
	const canvas = first.frameLocator( EDITOR );
	const other = second.getByRole( 'region', { name: 'Editor settings' } );
	const cedar = 'Cedar Athletic, Goals';
	await canvas.getByRole( 'textbox', { name: cedar } ).waitFor();
	await other.getByRole( 'textbox', { name: cedar } ).waitFor();

	const own = canvas.getByRole( 'combobox', {
		name: 'Status of Alder Athletic v Birch Athletic',
	} );
	const followed = getMatch( ids, ids.own ).status;
	for ( const [ label, wanted ] of [
		[ 'Abandoned', 'abandoned' ],
		[ 'From the live blog', followed ],
		[ 'Postponed', 'postponed' ],
		[ 'From the live blog', followed ],
	] ) {
		await own.selectOption( label );
		// The menu has the next label once the site has answered.
		const next = [ 'Abandoned', 'Postponed' ].includes( label )
			? wanted
			: '';
		for (
			let tries = 0;
			tries < 40 &&
			( getMatch( ids, ids.own ).status !== wanted ||
				( await own.inputValue() ) !== next );
			tries++
		) {
			await settle();
		}
		check(
			'a match with a live blog is called off, and back: ' + label,
			getMatch( ids, ids.own ).status === wanted &&
				( await own.count() ) === 1,
			getMatch( ids, ids.own ).status
		);
	}

	const start = getMatch( ids, ids.other ).numbers.home.score;
	const plus = { name: cedar + ': one more' };
	await canvas.getByRole( 'button', plus ).click();
	await other.getByRole( 'button', plus ).click();
	await canvas.getByRole( 'button', plus ).click();
	await settle();
	check(
		'three clicks of two editors are three goals',
		getMatch( ids, ids.other ).numbers.home.score === start + 3,
		getMatch( ids, ids.other ).numbers.home.score - start
	);

	const statuses = await second.evaluate(
		( path ) =>
			Promise.all(
				Array.from( { length: 6 }, () =>
					window.wp
						.apiFetch( {
							path,
							method: 'POST',
							data: {
								home: 'dogwood',
								away: 'alder',
								kickoff:
									Math.floor( Date.now() / 1000 ) +
									30 * 86400,
							},
						} )
						.then(
							( { id } ) => id,
							() => 0
						)
				)
			),
		'/gaffr/v1/competitions/' + ids.competition + '/matches'
	);
	check(
		'a match that is added six times at once is there once',
		statuses.filter( Boolean ).length === 1,
		statuses.join()
	);
	php(
		`wp_delete_post( ${ statuses.find( Boolean ) }, true ); wp_cache_flush(); gaffr_raise_revision( ${ ids.competition } ); echo '@@1';`
	);

	const field = canvas.getByRole( 'textbox', { name: cedar } );
	await field.fill( '9' );
	php(
		`gaffr_update_match( ${ ids.competition }, ${ ids.other }, array( 'add' => array( 'home' => array( 'score' => 1 ) ) ) ); echo '@@1';`
	);
	await field.press( 'Enter' );
	await settle();
	check(
		'a typed score does not replace one that nobody has seen',
		getMatch( ids, ids.other ).numbers.home.score === start + 4 &&
			( await first
				.getByText( 'Someone else has changed this match.' )
				.count() ) > 0,
		getMatch( ids, ids.other ).numbers.home.score
	);
	check(
		'the field shows the new one',
		( await field.inputValue() ) === String( start + 4 ),
		await field.inputValue()
	);

	await canvas.getByRole( 'button', { name: 'Add Match' } ).click();
	const dialog = first.getByRole( 'dialog' );
	await dialog.getByLabel( 'Home team' ).selectOption( 'birch' );
	await dialog.getByLabel( 'Away team' ).selectOption( 'cedar' );
	const next = new Date( Date.now() + 7 * 86400000 );
	await dialog
		.getByLabel( 'Kickoff' )
		.fill( next.toISOString().slice( 0, 10 ) + 'T15:00' );
	await dialog.getByRole( 'button', { name: 'Add Match' } ).click();
	await canvas.getByRole( 'heading', { name: 'Matchday 5' } ).waitFor();
	check(
		'a match with a later date starts the next round',
		( await canvas.locator( '.gaffr-match' ).count() ) === 1
	);
	await canvas
		.getByRole( 'button', { name: /^Remove Birch Athletic v Cedar/ } )
		.click();
	await first
		.locator( '.components-snackbar' )
		.getByRole( 'button', { name: 'Undo' } )
		.click();
	await settle();
	check(
		'a removed match comes back',
		returns(
			`$r = count( gaffr_get_matches( ${ ids.competition } ) );`
		) === 3
	);

	await canvas.getByRole( 'button', { name: 'Paste Table' } ).click();
	const paste = first.getByRole( 'dialog' );
	await paste
		.getByRole( 'textbox', { name: 'Table' } )
		.fill(
			'Team\tP\tW\tD\tL\tF\tA\tGD\tPts\nAlder Athletic\t4\t2\t1\t1\t6\t3\t+3\t7\nBirch Ath\t4\t3\t0\t1\t6\t4\t+2\t9\nElmfield\t4\t1\t0\t3\t3\t9\t-6\t3'
		);
	check(
		'Paste Table knows a team by a part of its name',
		( await paste
			.getByLabel( '“Birch Ath” is not in the competition yet' )
			.inputValue() ) === 'birch'
	);
	check(
		'Paste Table offers a new team',
		( await paste
			.getByLabel( '“Elmfield” is not in the competition yet' )
			.inputValue() ) === ''
	);
	await paste.getByRole( 'button', { name: 'Replace Table' } ).click();
	await canvas.getByLabel( 'Elmfield, Points', { exact: true } ).waitFor();
	await canvas.getByLabel( 'Elmfield, points taken away' ).fill( '2' );
	await canvas.getByLabel( 'Elmfield, points taken away' ).press( 'Enter' );
	await canvas.getByLabel( 'Why Elmfield lost points' ).fill( 'Late.' );
	await first
		.getByRole( 'region', { name: 'Editor top bar' } )
		.getByRole( 'button', { name: 'Save', exact: true } )
		.click();
	await first.getByText( 'Competition updated.' ).first().waitFor();
	const saved = returns(
		`$r = gaffr_get_competition( ${ ids.competition } );`
	);
	check(
		'the pasted table is saved, with the teams that have matches',
		saved.teams.map( ( { name } ) => name ).join() ===
			'Alder Athletic,Birch Athletic,Elmfield,Cedar Athletic,Dogwood Athletic' &&
			saved.teams[ 2 ].deducted === 2 &&
			saved.teams[ 2 ].note === 'Late.' &&
			saved.tableUntil > 0,
		JSON.stringify( saved.teams.map( ( { name } ) => name ) )
	);
	await canvas.getByRole( 'button', { name: 'Add Match' } ).click();
	const late = first.getByRole( 'dialog' );
	await late.getByLabel( 'Home team' ).selectOption( 'alder' );
	await late.getByLabel( 'Away team' ).selectOption( 'cedar' );
	const addLate = late.getByRole( 'button', { name: 'Add Match' } );
	const asks = [];
	for ( const days of [ 9, -9 ] ) {
		await late
			.getByLabel( 'Kickoff' )
			.fill(
				new Date( Date.now() + days * 86400000 )
					.toISOString()
					.slice( 0, 10 ) + 'T15:00'
			);
		asks.push(
			( await late
				.getByRole( 'option', { name: 'Choose a round' } )
				.count() ) +
				( ( await addLate.getAttribute( 'aria-disabled' ) ) === 'true'
					? ' waits'
					: '' )
		);
	}
	await late
		.getByLabel( 'Round', { exact: true } )
		.selectOption( 'An earlier round' );
	await addLate.click();
	await canvas.getByRole( 'heading', { name: 'Matchday 3' } ).waitFor();
	check(
		'Add Match asks for the round of a match from before the table only',
		asks.join() === '0,1 waits' &&
			( await canvas
				.getByText( 'This match does not change the table' )
				.count() ) === 1,
		asks.join()
	);
	check(
		'no errors in the editor of a competition',
		[ ...first.problems, ...second.problems ].every( ( problem ) =>
			// Asked for above.
			problem.includes( '409 (Conflict)' )
		),
		[ ...first.problems, ...second.problems ].join( ' ' )
	);
	await second.close();
	await checkAxe(
		first.frames().find( ( frame ) => frame.name() === 'editor-canvas' ),
		'the editor of a competition has no problems for axe',
		'.wp-block-gaffr-competition'
	);
}

// Teams that are new are there for a match as soon as the competition is saved.
async function checkNewCompetition( ids ) {
	const id = returns(
		`$r = wp_insert_post( array( 'post_type' => 'gaffr_competition', 'post_status' => 'draft', 'post_title' => 'E2E new league', 'post_content' => '<!-- wp:gaffr/competition /-->' ) );`
	);
	const page = await openEditor( await logIn( ids.editor ), id );
	const canvas = page.frameLocator( EDITOR );
	const add = canvas.getByRole( 'button', { name: 'Add Match' } );
	await add.waitFor();
	for ( const name of [ 'Team 1', 'Team 2' ] ) {
		await canvas.getByRole( 'button', { name: 'Add Team' } ).click();
		await canvas
			.getByRole( 'textbox', { name, exact: true } )
			.or( canvas.locator( `input[value="${ name }"]` ) )
			.first()
			.waitFor();
	}
	const isOff = () => add.getAttribute( 'aria-disabled' );
	const before = await isOff();
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).savePost()
	);
	await settle();
	check(
		'Add Match is on as soon as the competition is saved',
		before === 'true' && ( await isOff() ) !== 'true',
		before + ' ' + ( await isOff() )
	);
	await page.close();
}

// Somebody has typed the score of a match before it gets a live blog.
async function checkTypedScore( ids ) {
	const id = returns(
		`$r = wp_insert_post( array( 'post_title' => 'E2E typed', 'post_status' => 'draft', 'post_author' => ${ ids.author }, 'post_content' => wp_slash( get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => 'e2e0typedscore', 'competition' => ${ ids.competition }, 'homeTeam' => 'cedar', 'awayTeam' => 'dogwood' ), '' ) ) ) );`
	);
	const { home, away } = getMatch( ids, ids.other ).numbers;
	const page = await openEditor( await logIn( ids.author ), id );
	await selectLiveblog( page );
	const hint = page.getByText( 'It has a score already', { exact: false } );
	await hint.waitFor();
	check(
		'the settings say that the live blog replaces a typed score',
		( await hint.textContent() ).includes(
			`, ${ home.score }–${ away.score }.`
		),
		await hint.textContent()
	);
	await page.close();
}

// A table offers the leagues of its own sport only, and none for a sport without leagues.
async function checkSports( ids ) {
	const [ id, other ] = returns( `
		$block = static fn( $name, $attributes ) => get_comment_delimited_block_content( 'gaffr/' . $name, $attributes, '' );
		$other = wp_insert_post( array( 'post_type' => 'gaffr_competition', 'post_status' => 'publish', 'post_title' => 'E2E other sport', 'post_content' => wp_slash( $block( 'competition', array( 'sport' => 'e2e-hoopla' ) ) ) ) );
		$rows  = array( 'rows' => array( array( 'team' => 'Alder' ) ) );
		$r     = array( wp_insert_post( array( 'post_title' => 'E2E sports', 'post_status' => 'draft', 'post_content' => wp_slash( $block( 'standings', $rows ) . $block( 'standings', $rows + array( 'sport' => 'e2e-racing' ) ) . $block( 'standings', array( 'sport' => 'e2e-racing', 'source' => 'competition', 'competition' => ${ ids.competition } ) ) ) ) ), $other );
	` );
	const page = await openEditor( await logIn( ids.editor ), id );
	const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
	const select = async ( index ) => {
		await page.evaluate( ( place ) => {
			const { select: get, dispatch } = window.wp.data;
			dispatch( 'core/block-editor' ).selectBlock(
				get( 'core/block-editor' ).getBlocks()[ place ].clientId
			);
			dispatch( 'core/interface' ).enableComplementaryArea(
				'core',
				'edit-post/block'
			);
		}, index );
		await settle();
	};
	const follow = sidebar.getByLabel( 'Follow a competition' );
	const list = sidebar.getByLabel( 'Competition', { exact: true } );
	await select( 1 );
	check(
		'a sport without a league offers none',
		( await follow.count() ) === 0
	);
	await select( 2 );
	check(
		'a table that follows a league already keeps it',
		( await follow.isChecked() ) &&
			( await list.inputValue() ) === String( ids.competition )
	);
	await select( 0 );
	await follow.check();
	await select( 0 );
	const values = await list
		.locator( 'option' )
		.evaluateAll( ( options ) => options.map( ( { value } ) => value ) );
	check(
		'a table offers the leagues of its own sport',
		values.includes( String( ids.competition ) ) &&
			! values.includes( String( other ) ),
		values.join()
	);
	await page.close();
}

// The rest has a competition of its own, where nothing else is on.
const setUpAlone = ( ids, title ) =>
	returns( `
	$block = static fn( $name, $attributes ) => get_comment_delimited_block_content( 'gaffr/' . $name, $attributes, '' );
	$teams = array( array( 'id' => 'alder', 'name' => 'Alder Athletic' ), array( 'id' => 'birch', 'name' => 'Birch Athletic' ) );
	$c     = wp_insert_post( array( 'post_type' => 'gaffr_competition', 'post_status' => 'publish', 'post_title' => 'E2E ${ title }', 'post_content' => wp_slash( $block( 'competition', array( 'teams' => $teams ) ) ) ) );
	$match = gaffr_create_match( $c, array( 'home' => 'alder', 'away' => 'birch', 'kickoff' => time() - 600 ) )['id'];
	$make  = static fn( $id, $status, $more = '' ) => wp_insert_post( array( 'post_title' => 'E2E ${ title }', 'post_status' => $status, 'post_author' => ${ ids.author }, 'post_content' => wp_slash( $block( 'liveblog', array( 'liveblogId' => $id, 'competition' => $c, 'homeTeam' => 'alder', 'awayTeam' => 'birch', 'interval' => 30 ) ) . $more ) ) );
	$first = $make( 'e2e0alonefirst', 'publish', $block( 'scoreboard', array() ) );
	$page  = wp_insert_post( array( 'post_type' => 'page', 'post_title' => 'E2E ${ title } scores', 'post_status' => 'publish', 'post_content' => wp_slash( $block( 'live-scores', array( 'competition' => $c ) ) ) ) );
	$r     = array( 'competition' => $c, 'match' => $match, 'first' => $first, 'second' => $make( 'e2e0alonesecond', 'draft' ), 'url' => get_permalink( $first ), 'pageUrl' => get_permalink( $page ) );
` );

const callOff = ( { competition, match }, status ) =>
	php(
		`gaffr_update_match( ${ competition }, ${ match }, array( 'status' => '${ status }' ) ); echo '@@1';`
	);

const passUntil = async ( page, isDone ) => {
	for ( let tries = 0; tries < 60 && ! ( await isDone() ); tries++ ) {
		await pass( page, 10 );
	}
	return isDone();
};

// Abandoned by mistake, with nothing else on, and played again in the evening.
async function checkReplay( ids ) {
	const alone = setUpAlone( ids, 'replay' );
	returns(
		`$r = gaffr_save_entry( ${ alone.first }, 'e2e0alonefirst', array( 'kind' => 'goal', 'team' => 'home', 'minute' => '3' ) );`
	);
	const front = await openPage( alone.pageUrl );
	const status = front.locator( '.gaffr-live-scores__status' );
	const says = ( text ) => async () =>
		( await status.textContent() ).includes( text );
	callOff( alone, 'abandoned' );
	const isOff = await passUntil( front, says( 'Abandoned' ) );
	await pass( front, 120 );
	callOff( alone, '' );
	check(
		'open pages hear that a match is on after all, also when no other is',
		isOff && ( await passUntil( front, says( 'Live' ) ) ),
		await status.textContent()
	);

	callOff( alone, 'abandoned' );
	const page = await openEditor( await logIn( ids.author ), alone.second );
	await selectLiveblog( page );
	const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
	await sidebar.getByText( 'The replay needs a kickoff' ).waitFor();
	const local = returns(
		`$r = wp_date( 'Y-m-d\\TH:i', time() + 5 * HOUR_IN_SECONDS );`
	);
	await sidebar.getByLabel( 'Kickoff' ).fill( local );
	const hint = sidebar.getByText( 'This match is new.', { exact: false } );
	await hint.waitFor();
	check(
		'a replay in the evening is a new match once it has a kickoff',
		( await hint.count() ) === 1
	);
	await page.close();

	const first = await openEditor( await logIn( ids.editor ), alone.first );
	await selectLiveblog( first );
	const settings = first.getByRole( 'region', { name: 'Editor settings' } );
	await settings.getByText( 'For the replay, make a new post.' ).waitFor();
	check(
		'the post of an abandoned match has no kickoff to change',
		( await settings.getByLabel( 'Kickoff' ).count() ) === 0
	);
	await first.close();
}

// The settings name the post that has the match, and how this one gets it.
async function checkTaken( ids ) {
	const alone = setUpAlone( ids, 'taken' );
	returns(
		`$r = wp_update_post( array( 'ID' => ${ alone.first }, 'post_title' => 'E2E the first post' ) );`
	);
	const page = await openEditor( await logIn( ids.editor ), alone.second );
	await selectLiveblog( page );
	const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
	const link = sidebar.getByRole( 'link', { name: 'E2E the first post' } );
	await link.waitFor();
	check(
		'the settings link to the post that has the match, and say what to do',
		( await link.getAttribute( 'href' ) ).includes(
			'post=' + alone.first
		) &&
			( await sidebar
				.getByText( 'Set Competition to None in the other post' )
				.count() ) > 0,
		await link.getAttribute( 'href' )
	);
	returns( `$r = (bool) wp_trash_post( ${ alone.first } );` );
	await page.evaluate( () =>
		window.wp.data
			.dispatch( 'core/editor' )
			.editPost( { status: 'publish' } )
	);
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).savePost()
	);
	await sidebar.getByText( 'Found in Matchday', { exact: false } ).waitFor();
	const { liveblog } = getMatch( alone, alone.match );
	check(
		'it has the match once the other post is gone',
		liveblog === alone.second + '/e2e0alonesecond',
		liveblog
	);
	await page.close();
}

// A postponed match gets its new kickoff in the competition, and then a new post.
async function checkNewDate( ids ) {
	const alone = setUpAlone( ids, 'new date' );
	const get = ( format, days ) =>
		returns(
			`$r = wp_date( ${ format }, time() + ${ days } * DAY_IN_SECONDS );`
		);
	returns(
		`$r = wp_update_post( array( 'ID' => ${ alone.first }, 'post_date' => '2020-01-01 12:00:00', 'post_date_gmt' => '2020-01-01 12:00:00' ) );`
	);
	callOff( alone, 'postponed' );
	const page = await openEditor( await logIn( ids.author ), alone.second );
	await selectLiveblog( page );
	const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
	const help = sidebar.getByText( 'That match is postponed.' );
	await help.waitFor();
	const field = sidebar.getByLabel( 'Kickoff' );
	await field.fill( get( "'Y-m-d\\TH:i'", 9 ) );
	const text = sidebar.getByText( 'Saving the post moves the match' );
	await text.waitFor();
	const found = await text.textContent();
	check(
		'the settings say the date of a postponed match, and that saving moves it',
		found.includes( 'This match is postponed.' ) &&
			found.includes( get( "get_option( 'date_format' )", 0 ) ),
		found
	);
	returns(
		`$r = is_array( gaffr_update_match( ${ alone.competition }, ${ alone.match }, array( 'kickoff' => time() + 5 * DAY_IN_SECONDS ) ) );`
	);
	await field.fill( get( "'Y-m-d\\TH:i'", 5 ) );
	const again = sidebar.getByText( 'Found in Matchday', { exact: false } );
	await again.waitFor();
	check(
		'a new post finds the match on its new date',
		( await sidebar.getByText( 'Another live blog has' ).count() ) === 0
	);
	await page.close();
}

// A postponed match that starts after all is one piece of news.
async function checkLateStart( ids ) {
	const alone = setUpAlone( ids, 'late start' );
	callOff( alone, 'postponed' );
	const page = await openPage( alone.url );
	const board = page.locator( '.gaffr-scoreboard__status-text' );
	await page.evaluate( () => {
		window.heard = [];
		const announcer = document.getElementById( 'gaffr-announcer' );
		new window.MutationObserver( () => {
			if ( announcer.textContent ) {
				window.heard.push( announcer.textContent );
			}
		} ).observe( announcer, {
			childList: true,
			characterData: true,
			subtree: true,
		} );
	} );
	php(
		`gaffr_update_state( ${ alone.first }, 'e2e0alonefirst', array( 'status' => 'live' ) ); echo '@@1';`
	);
	await passUntil(
		page,
		async () => ( await board.textContent() ) === 'Live'
	);
	await pass( page, 10 );
	const heard = await page.evaluate( () => window.heard.join( ' ' ) );
	check(
		'the start of a postponed match is announced once',
		heard.match( /Live\./g )?.length === 1,
		heard
	);
}

// A race has key events and no teams.
async function checkKeyEvents( ids ) {
	const id = returns(
		`$r = wp_insert_post( array( 'post_title' => 'E2E race', 'post_status' => 'publish', 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"e2e0safetycar"} /-->' ) );`
	);
	const page = await openEditor( await logIn( ids.editor ), id );
	await page.evaluate( () =>
		window.gaffrEditor.kinds.push( {
			slug: 'e2e-safety-car',
			label: 'Safety car',
			icon: '',
			points: 0,
			sport: '',
			keyEvent: true,
		} )
	);
	const form = page
		.frameLocator( EDITOR )
		.locator( '.gaffr-entry-form' )
		.first();
	const choose = async ( name ) => {
		await form.getByRole( 'button', { name: 'Change type' } ).click();
		await page.getByRole( 'menuitemradio', { name, exact: true } ).click();
		return form
			.getByRole( 'button', { name: 'Mark as key event' } )
			.getAttribute( 'aria-pressed' );
	};
	const stars = [ await choose( 'Safety car' ), await choose( 'Kickoff' ) ];
	check(
		'a type without a team gives a new entry its star, and takes it away',
		stars.join() === 'true,false',
		stars.join()
	);
	await page.close();
}

async function checkAuthor( ids ) {
	php( `delete_post_meta( ${ ids.post }, '_edit_lock' ); echo '@@1';` );
	const page = await openEditor( await logIn( ids.author ), ids.post );
	await selectLiveblog( page );
	const sidebar = page.getByRole( 'region', { name: 'Editor settings' } );
	await sidebar
		.getByText( 'Found in Matchday 4', { exact: false } )
		.waitFor();
	check(
		'an author sees the other matches, and cannot change them',
		( await sidebar.locator( '.gaffr-match' ).count() ) > 0 &&
			( await sidebar.locator( '.gaffr-stepper' ).count() ) === 0
	);
	const canvas = page.frameLocator( EDITOR );
	check(
		'the scoreboard takes its names from the competition',
		(
			await canvas.locator( '.gaffr-scoreboard__name' ).allTextContents()
		).join() === 'Alder Athletic,Birch Athletic'
	);
	check(
		'no errors in the editor of an author',
		page.problems.length === 0,
		page.problems.join( ' ' )
	);
}

await run( async () => {
	const ids = setUp();
	await checkReaders( ids );
	await checkEditors( ids );
	await checkNewCompetition( ids );
	await checkTypedScore( ids );
	await checkSports( ids );
	await checkReplay( ids );
	await checkTaken( ids );
	await checkNewDate( ids );
	await checkLateStart( ids );
	await checkKeyEvents( ids );
	await checkAuthor( ids );
} );
