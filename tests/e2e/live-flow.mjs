#!/usr/bin/env node
/**
 * Runs the live blog end to end in a real browser, on a throwaway site with
 * the plugin active. It creates its own posts and users, and deletes them.
 *
 * SCREENSHOTS  Folder for screenshots. None are taken without it. See
 *              helpers.mjs for the other settings.
 *
 * Usage: node tests/e2e/live-flow.mjs
 */

/* eslint-disable no-console, @wordpress/no-global-active-element -- command-line script. */
import {
	EDITOR,
	SITE,
	check,
	chooseOption,
	logIn,
	newContext,
	nextPoll,
	openReader,
	returns,
	run,
	settle,
} from './helpers.mjs';

const setup = () =>
	returns( `
	$r = array( 'users' => array(), 'posts' => array() );
	foreach ( array( 'editor' => 'editor', 'author' => 'author', 'other' => 'author', 'subscriber' => 'subscriber' ) as $name => $role ) {
		$r['users'][ $name ] = wp_insert_user( array( 'user_login' => 'gaffr-e2e-' . $name, 'user_email' => 'gaffr-e2e-' . $name . '@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => $role ) );
	}
	$text  = '<!-- wp:paragraph --><p>Before the feed.</p><!-- /wp:paragraph -->';
	$after = str_repeat( '<!-- wp:paragraph --><p>After the feed.</p><!-- /wp:paragraph -->', 30 );
	$block = static function ( $id, $more = array() ) { return get_comment_delimited_block_content( 'gaffr/liveblog', array_merge( array( 'liveblogId' => $id ), $more ), '' ); };
	$make  = static function ( $name, $content, $args = array() ) use ( &$r ) {
		$r['posts'][ $name ] = wp_insert_post( array_merge( array( 'post_title' => 'E2E ' . $name . ' ' . time(), 'post_status' => 'publish', 'post_author' => $r['users']['author'], 'post_content' => $content ), $args ) );
	};
	$make( 'live', $text . $block( 'e2e-live-0001' ) . $after );
	$follow = static function ( $name, $attributes ) { return get_comment_delimited_block_content( 'gaffr/' . $name, $attributes, '' ); };
	$make( 'match', $follow( 'scoreboard', array( 'liveblogId' => 'e2e-match-0001', 'homeName' => 'Home Side', 'awayName' => 'Away Side', 'homeScore' => '0', 'awayScore' => '0', 'status' => "1'", 'homeScorers' => array( array( 'text' => "Early 1'" ) ) ) ) . $block( 'e2e-match-0001', array( 'perPage' => 5, 'showKeyEvents' => true ) ) . $follow( 'timeline', array( 'source' => 'liveblog', 'liveblogId' => 'e2e-match-0001' ) ) );
	$make( 'match-asc', $block( 'e2e-match-asc-0001', array( 'perPage' => 0, 'order' => 'asc' ) ) );
	foreach ( array( 'match' => 'e2e-match-0001', 'match-asc' => 'e2e-match-asc-0001' ) as $name => $id ) {
		for ( $i = 1; $i <= 12; $i++ ) {
			gaffr_save_entry( $r['posts'][ $name ], $id, array( 'minute' => $i . "'", 'content' => 'Match entry ' . $i, 'pinned' => 3 === $i, 'date' => time() - 3600 + $i * 60 ) );
		}
		gaffr_update_state( $r['posts'][ $name ], $id, array( 'status' => 'live' ) );
	}
	$make( 'goals', $follow( 'scoreboard', array( 'homeName' => 'Home Side', 'awayName' => 'Away Side' ) ) . $block( 'e2e-goals-0001' ) . $follow( 'timeline', array() ) );
	gaffr_update_state( $r['posts']['goals'], 'e2e-goals-0001', array( 'status' => 'live' ) );
	$make( 'start', $follow( 'scoreboard', array( 'homeName' => 'Home Side', 'awayName' => 'Away Side' ) ) . $block( 'e2e-start-0001' ) . $follow( 'timeline', array() ) );
	$make( 'focus', $block( 'e2e-focus-0001', array( 'perPage' => 2 ) ) );
	foreach ( array( 1 => 'First', 2 => 'Second', 0 => 'Oldest' ) as $i => $name ) {
		$r['focus'][] = gaffr_save_entry( $r['posts']['focus'], 'e2e-focus-0001', array( 'content' => $name . ' <a href="https://example.org/' . $i . '">link</a>', 'pinned' => true, 'date' => time() - 600 + $i ) )['id'];
	}
	gaffr_update_state( $r['posts']['focus'], 'e2e-focus-0001', array( 'status' => 'live' ) );
	$make( 'two', $block( 'e2e-first-0001' ) . $block( 'e2e-second-0001' ) );
	$make( 'draft', $block( 'e2e-draft-0001' ), array( 'post_status' => 'draft' ) );
	$make( 'private', $block( 'e2e-private-0001' ), array( 'post_status' => 'private' ) );
	$make( 'password', $block( 'e2e-password-0001' ), array( 'post_password' => 'sesame' ) );
	foreach ( array( 'draft', 'private', 'password' ) as $name ) {
		gaffr_save_entry( $r['posts'][ $name ], 'e2e-' . $name . '-0001', array( 'content' => 'Hidden entry' ) );
	}
	for ( $i = 1; $i <= 8; $i++ ) {
		gaffr_save_entry( $r['posts']['live'], 'e2e-live-0001', array( 'minute' => 'Lap ' . $i, 'content' => 'Entry number ' . $i . '. ' . str_repeat( 'More words to give it some height. ', 6 ), 'date' => time() - 3600 + $i * 60 ) );
	}
	gaffr_update_state( $r['posts']['live'], 'e2e-live-0001', array( 'status' => 'live' ) );
	foreach ( $r['posts'] as $name => $id ) { $r['urls'][ $name ] = get_permalink( $id ); }
	` );

const save = ( post, id, data, entry = 0 ) =>
	returns(
		'$r = gaffr_save_entry( ' +
			post +
			', "' +
			id +
			'", json_decode( base64_decode( "' +
			Buffer.from( JSON.stringify( data ) ).toString( 'base64' ) +
			'" ), true ), ' +
			entry +
			' );'
	);
const setStatus = ( post, id, status ) =>
	returns(
		'$r = gaffr_update_state( ' +
			post +
			', "' +
			id +
			'", array( "status" => "' +
			status +
			'" ) );'
	);

async function asUser( context ) {
	const nonce = context
		? await (
				await context.request.get(
					SITE + '/wp-admin/admin-ajax.php?action=rest-nonce'
				)
			).text()
		: '';
	const request = ( context ?? ( await newContext() ) ).request;
	return async ( method, path, data ) => {
		const response = await request.fetch(
			SITE + '/wp-json/gaffr/v1/liveblogs/' + path,
			{
				method,
				data,
				headers: nonce ? { 'X-WP-Nonce': nonce } : {},
			}
		);
		return {
			status: response.status(),
			headers: response.headers(),
			body: await response.json(),
		};
	};
}

async function openEditor( context, post ) {
	const page = await context.newPage();
	page.problems = [];
	page.on( 'pageerror', ( error ) => page.problems.push( error.message ) );
	page.on( 'console', ( message ) => {
		if (
			message.type() === 'error' &&
			! /Failed to load resource|validateDOMNesting/.test(
				message.text()
			)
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
	const canvas = page.frameLocator( EDITOR );
	await canvas
		.getByRole( 'textbox', { name: 'Entry text' } )
		.first()
		.waitFor();
	return { page, canvas };
}

// Holds the requests that match until release() is called.
async function hold( target, matches, finish = ( route ) => route.continue() ) {
	let release;
	const released = new Promise( ( resolve ) => {
		release = resolve;
	} );
	await target.route( matches, async ( route ) => {
		await released;
		await finish( route );
	} );
	return release;
}
const feedTexts = ( page ) =>
	page
		.locator( '.gaffr-liveblog__entry .gaffr-liveblog__text' )
		.allInnerTexts();

await run( async () => {
	const { posts, urls, users, focus } = setup();
	const live = posts.live + '/e2e-live-0001';

	console.log( '\nLive flow, in real time' );
	const authorContext = await logIn( users.author );
	const reader = await openReader( urls.live, { fakeClock: false } );
	await reader.firstPoll;
	const { page: editor, canvas } = await openEditor(
		authorContext,
		posts.live
	);
	const before = returns(
		'$r = get_post( ' + posts.live + ' )->post_modified_gmt;'
	);
	await canvas.getByLabel( 'Minute or time' ).fill( "70'" );
	await chooseOption(
		editor,
		canvas.locator( '.gaffr-liveblog__composer' ),
		'Change type',
		'Goal'
	);
	await canvas.getByRole( 'textbox', { name: 'Entry text' } ).click();
	await editor.keyboard.type( 'Published from the block' );
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await canvas
		.locator( '.gaffr-liveblog__feed' )
		.getByText( 'Published from the block' )
		.waitFor();
	const publishedAt = Date.now();
	check(
		'Composer is empty and focused after publishing',
		await canvas
			.getByRole( 'textbox', { name: 'Entry text' } )
			.evaluate(
				( el ) =>
					el === el.ownerDocument.activeElement &&
					! el.innerText.trim().replace( /\W/g, '' )
			)
	);
	await reader
		.getByText( 'Published from the block' )
		.waitFor( { timeout: 70000 } );
	const delay = Math.round( ( Date.now() - publishedAt ) / 1000 );
	check(
		'Reader sees the entry within one 60-second poll, without a reload',
		delay <= 62,
		delay + ' s'
	);
	check(
		'Post was not updated',
		before ===
			returns( '$r = get_post( ' + posts.live + ' )->post_modified_gmt;' )
	);
	check(
		'Post has no unsaved changes in the editor',
		! ( await editor.evaluate( () =>
			window.wp.data.select( 'core/editor' ).isEditedPostDirty()
		) )
	);
	check(
		'Announced once, politely',
		( await reader.locator( '.gaffr-liveblog__announcer' ).innerText() ) ===
			'1 new update'
	);
	await reader.close();

	console.log( '\nEdits, deletions and undo' );
	const reader2 = await openReader( urls.live );
	await reader2.firstPoll;
	await settle();
	const row = canvas.locator( '.gaffr-liveblog__entry', {
		hasText: 'Published from the block',
	} );
	await chooseOption( editor, row, 'Options', 'Edit' );
	await editor.keyboard.press( 'End' );
	await editor.keyboard.type( ', then edited' );
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await row.getByRole( 'button', { name: 'Options' } ).waitFor();
	await settle();
	check(
		'Focus returns to the options button after saving',
		( await editor.evaluate(
			( selector ) =>
				document
					.querySelector( selector )
					.contentDocument.activeElement.getAttribute( 'aria-label' ),
			EDITOR
		) ) === 'Options'
	);
	await chooseOption( editor, row, 'Options', 'Mark as key event' );
	await canvas.locator( '.gaffr-liveblog__entry.is-pinned' ).waitFor();
	await nextPoll( reader2 );
	check(
		'Edit reaches the open page',
		( await feedTexts( reader2 ) )[ 0 ].includes( 'then edited' )
	);
	check(
		'Pinned entry reaches the key events strip',
		await reader2.locator( '.gaffr-liveblog__key-events' ).isVisible()
	);
	await chooseOption( editor, row, 'Options', 'Delete' );
	await row.waitFor( { state: 'detached' } );
	await nextPoll( reader2 );
	check(
		'Deletion reaches the open page',
		! ( await feedTexts( reader2 ) ).some( ( text ) =>
			text.includes( 'then edited' )
		)
	);
	check(
		'Key events strip empties',
		! ( await reader2.locator( '.gaffr-liveblog__key-events' ).isVisible() )
	);
	await editor
		.locator( '.components-snackbar' )
		.getByRole( 'button', { name: 'Undo' } )
		.click();
	await canvas
		.locator( '.gaffr-liveblog__feed' )
		.getByText( 'then edited' )
		.waitFor();
	await nextPoll( reader2 );
	check(
		'Undo brings it back on the open page',
		( await feedTexts( reader2 ) )[ 0 ].includes( 'then edited' )
	);

	console.log( '\nReading position' );
	await reader2.setViewportSize( { width: 800, height: 500 } );
	const fifth = reader2.locator( '.gaffr-liveblog__entry' ).nth( 4 );
	await fifth.evaluate( ( el ) =>
		el.scrollIntoView( { block: 'start', behavior: 'instant' } )
	);
	const top = await fifth.evaluate(
		( el ) => el.getBoundingClientRect().top
	);
	for ( const n of [ 1, 2, 3 ] ) {
		save( posts.live, 'e2e-live-0001', {
			content: 'While you were reading ' + n,
		} );
	}
	await nextPoll( reader2 );
	const button = reader2.locator( '.gaffr-liveblog__new' );
	check(
		'Scrolled reader gets a button',
		( await button.innerText() ) === '3 new updates' &&
			( await button.isVisible() )
	);
	check(
		'Feed does not move',
		Math.abs(
			( await fifth.evaluate(
				( el ) => el.getBoundingClientRect().top
			) ) - top
		) < 1
	);
	if ( process.env.SCREENSHOTS ) {
		await reader2.screenshot( {
			path: process.env.SCREENSHOTS + '/new-updates.png',
		} );
	}
	await button.focus();
	await reader2.keyboard.press( 'Enter' );
	await settle();
	check(
		'Button inserts the entries and moves focus to the newest',
		(
			await reader2.evaluate( () => document.activeElement.innerText )
		).includes( 'While you were reading 3' ) && ( await button.isHidden() )
	);
	check(
		'No duplicate entries',
		await reader2.evaluate( () => {
			const ids = [
				...document.querySelectorAll( '.gaffr-liveblog__entry' ),
			].map( ( e ) => e.id );
			return new Set( ids ).size === ids.length;
		} )
	);

	console.log( '\nPolling' );
	let polls = reader2.polls;
	const setHidden = ( hidden ) =>
		reader2.evaluate( ( value ) => {
			Object.defineProperty( document, 'hidden', {
				configurable: true,
				get: () => value,
			} );
			document.dispatchEvent( new Event( 'visibilitychange' ) );
		}, hidden );
	await setHidden( true );
	await nextPoll( reader2, 600 );
	check(
		'A hidden tab does not poll',
		reader2.polls === polls,
		reader2.polls - polls + ' polls in 10 minutes'
	);
	save( posts.live, 'e2e-live-0001', { content: 'Published while hidden' } );
	await setHidden( false );
	await settle();
	check(
		'It catches up at once on return',
		reader2.polls === polls + 1 &&
			( ( await reader2.content() ).includes(
				'Published while hidden'
			) ||
				( await button.isVisible() ) )
	);
	await reader2.route( '**/updates*', ( route ) => route.abort() );
	polls = reader2.polls;
	await nextPoll( reader2, 60 * 15 );
	check(
		'Errors back off',
		reader2.polls - polls <= 5,
		reader2.polls - polls + ' polls in 15 minutes, 15 without errors'
	);
	await reader2.unroute( '**/updates*' );
	setStatus( posts.live, 'e2e-live-0001', 'paused' );
	await nextPoll( reader2, 60 * 16 );
	check(
		'Paused shows and keeps polling',
		( await reader2
			.locator( '.gaffr-liveblog__status-label' )
			.innerText() ) === 'Paused'
	);
	setStatus( posts.live, 'e2e-live-0001', 'ended' );
	await nextPoll( reader2 );
	polls = reader2.polls;
	await nextPoll( reader2, 600 );
	check(
		'Ended stops polling',
		( await reader2
			.locator( '.gaffr-liveblog__status-label' )
			.innerText() ) === 'Ended' && reader2.polls === polls,
		reader2.polls - polls + ' polls in 10 minutes'
	);
	await reader2.close();
	setStatus( posts.live, 'e2e-live-0001', 'live' );

	console.log( '\nStale page' );
	const html = await (
		await ( await newContext() ).request.get( urls.live )
	).text();
	save( posts.live, 'e2e-live-0001', {
		content: 'Added after the page was cached',
	} );
	const staleContext = await newContext();
	const stale = await staleContext.newPage();
	await stale.route( urls.live, ( route ) =>
		route.fulfill( { body: html, contentType: 'text/html' } )
	);
	await stale.goto( urls.live );
	await stale
		.getByText( 'Added after the page was cached' )
		.waitFor( { timeout: 5000 } );
	check(
		'A page from a cache catches up on its first poll',
		! html.includes( 'Added after the page was cached' )
	);
	await staleContext.close();

	console.log( '\nKey event link' );
	const waitingContext = await newContext( {
		viewport: { width: 800, height: 500 },
	} );
	const answer = await hold( waitingContext, ( url ) =>
		url.href.includes( '/updates' )
	);
	const waiting = await waitingContext.newPage();
	await waiting.goto( urls.live );
	const keyEntry = save( posts.live, 'e2e-live-0001', {
		content: 'Pinned while you were reading',
		pinned: true,
	} );
	await waiting
		.locator( '.gaffr-liveblog__entry' )
		.nth( 4 )
		.evaluate( ( el ) =>
			el.scrollIntoView( { block: 'start', behavior: 'instant' } )
		);
	answer();
	const waitingButton = waiting.locator( '.gaffr-liveblog__new' );
	await waitingButton.waitFor();
	const keyTarget = waiting.locator( '#gaffr-entry-' + keyEntry.id );
	const wasWaiting = ( await keyTarget.count() ) === 0;
	await waiting
		.locator( '.gaffr-liveblog__key-event a', {
			hasText: 'Pinned while you were reading',
		} )
		.click();
	await settle();
	check(
		'A key event link shows an entry that was still waiting',
		wasWaiting &&
			( await keyTarget.count() ) === 1 &&
			( await waitingButton.isHidden() ) &&
			( await keyTarget.evaluate( ( el ) => {
				const { top: start, bottom: end } = el.getBoundingClientRect();
				return start >= 0 && end <= window.innerHeight;
			} ) )
	);
	await waitingContext.close();

	console.log( '\nEvery entry once' );
	const readFeed = ( page ) =>
		page.evaluate( () => {
			const feed = [
				...document.querySelectorAll( '.gaffr-liveblog__entry' ),
			];
			const keys = [
				...document.querySelectorAll( '.gaffr-liveblog__key-event' ),
			].map( ( item ) => item.innerText );
			const texts = feed.map( ( item ) => item.innerText );
			const dates = feed.map( ( item ) => Number( item.dataset.date ) );
			return {
				count: feed.length,
				isUnique:
					new Set( feed.map( ( { id } ) => id ) ).size ===
						feed.length &&
					new Set( texts ).size === texts.length &&
					new Set( keys ).size === keys.length,
				isDescending: dates.every(
					( date, index ) => ! index || date <= dates[ index - 1 ]
				),
				isAscending: dates.every(
					( date, index ) => ! index || date >= dates[ index - 1 ]
				),
				texts,
				keys: keys.length,
			};
		} );
	const recreate = ( name, id ) =>
		returns(
			'$p = ' +
				posts[ name ] +
				'; foreach ( gaffr_get_entries( $p, "' +
				id +
				'" ) as $e ) { wp_delete_post( $e["id"], true ); gaffr_save_entry( $p, "' +
				id +
				'", array_intersect_key( $e, array_flip( array( "minute", "content", "pinned", "date" ) ) ) ); } $r = 1;'
		);
	for ( const [ name, id, order ] of [
		[ 'match', 'e2e-match-0001', 'isDescending' ],
		[ 'match-asc', 'e2e-match-asc-0001', 'isAscending' ],
	] ) {
		const page = await openReader( urls[ name ] );
		await page.firstPoll;
		await nextPoll( page );
		let feed = await readFeed( page );
		check(
			order + ': once each after two polls',
			feed.isUnique && feed.count === 12 && feed[ order ]
		);
		for ( const n of [ 1, 2, 3 ] ) {
			save( posts[ name ], id, { content: 'Extra ' + n } );
		}
		await nextPoll( page );
		feed = await readFeed( page );
		check(
			order + ': once each after three new entries',
			feed.isUnique && feed.count === 15 && feed[ order ],
			feed.count
		);
		const target = returns(
			'$r = gaffr_get_entries( ' + posts[ name ] + ', "' + id + '" )[8];'
		);
		const position = feed.texts.findIndex( ( text ) =>
			text.includes( target.content )
		);
		save( posts[ name ], id, { content: 'Edited in place' }, target.id );
		await nextPoll( page );
		feed = await readFeed( page );
		check(
			order + ': an edited entry is replaced where it was',
			feed.isUnique &&
				feed.count === 15 &&
				feed.texts[ position ].includes( 'Edited in place' )
		);
		recreate( name, id );
		await nextPoll( page );
		feed = await readFeed( page );
		check(
			order +
				': entries deleted for good and added again are not doubled',
			feed.isUnique &&
				feed.count === 15 &&
				feed.keys === 1 &&
				feed[ order ],
			feed.count + ' entries, ' + feed.keys + ' key event'
		);
		const more = page.locator( '.gaffr-liveblog__more' );
		while ( await more.isVisible() ) {
			await more.click();
		}
		feed = await readFeed( page );
		check(
			order + ': once each after Load more',
			feed.isUnique &&
				( await page
					.locator( '.gaffr-liveblog__entry:visible' )
					.count() ) === 15
		);
		await page.context().close();
	}

	console.log( '\nScoreboard and timeline' );
	setStatus( posts.match, 'e2e-match-0001', 'not-started' );
	const early = await openReader( urls.match );
	await early.firstPoll;
	await settle();
	const isShownLive = () =>
		early
			.locator( '.wp-block-gaffr-scoreboard.is-live' )
			.locator( '.gaffr-scoreboard__dot' )
			.isVisible();
	const wasLive = await isShownLive();
	setStatus( posts.match, 'e2e-match-0001', 'live' );
	await nextPoll( early, 301 );
	check(
		'A scoreboard without a saved score goes live with the live blog',
		! wasLive && ( await isShownLive() )
	);
	await early.context().close();
	const fan = await openReader( urls.match );
	await fan.firstPoll;
	await settle();
	const board = await openEditor( authorContext, posts.match );
	const scoreboard = board.canvas.locator( '.wp-block-gaffr-scoreboard' );
	const editorIds = await board.canvas
		.locator( '.gaffr-liveblog__entry' )
		.evaluateAll( ( items ) =>
			items.map( ( { dataset } ) => dataset.entry )
		);
	recreate( 'match', 'e2e-match-0001' );
	await board.page.waitForTimeout( 21000 );
	const editorAfter = await board.canvas
		.locator( '.gaffr-liveblog__entry' )
		.evaluateAll( ( items ) =>
			items.map( ( { dataset } ) => dataset.entry )
		);
	check(
		'Editor feed: entries deleted for good and added again are not doubled',
		editorAfter.length === 15 &&
			new Set( editorAfter ).size === 15 &&
			! editorAfter.some( ( item ) => editorIds.includes( item ) )
	);
	const type = async ( label, text ) => {
		await scoreboard
			.getByRole( 'textbox', { name: label, exact: true } )
			.click();
		await board.page.keyboard.press( 'ControlOrMeta+a' );
		await board.page.keyboard.type( text );
	};
	await type( 'Home score', '1' );
	await type( 'Minute or result', "13'" );
	await scoreboard.getByRole( 'textbox', { name: 'Home scorers' } ).click();
	await board.page.keyboard.press( 'ControlOrMeta+a' );
	await board.page.keyboard.press( 'ArrowRight' );
	await board.page.keyboard.press( 'Enter' );
	await board.page.keyboard.type( "Scorer 13'" );
	await nextPoll( fan );
	check(
		'Unfinished score changes stay in the editor',
		( await fan
			.locator( '.gaffr-scoreboard__digits' )
			.first()
			.innerText() ) === '0'
	);
	await fan.evaluate( () => {
		window.announced = [];
		const announcer = document.querySelector(
			'.gaffr-liveblog__announcer'
		);
		new window.MutationObserver( () => {
			if ( announcer.textContent ) {
				window.announced.push( announcer.textContent );
			}
		} ).observe( announcer, { childList: true } );
	} );
	await scoreboard.getByRole( 'button', { name: 'Update Score' } ).click();
	await board.page
		.locator( '.components-snackbar', { hasText: 'Score updated.' } )
		.waitFor();
	save( posts.match, 'e2e-match-0001', {
		content: 'Pinned for the timeline',
		kind: 'goal',
		pinned: true,
	} );
	returns(
		'$r = gaffr_update_state( ' +
			posts.match +
			', "e2e-match-0001", array( "labels" => array( "goal" => "Touchdown" ) ) );'
	);
	await nextPoll( fan );
	const shownBoard = await fan
		.locator( '.wp-block-gaffr-scoreboard' )
		.evaluate( ( root ) => ( {
			sentence: root.querySelector( '.gaffr-scoreboard__sentence' )
				.textContent,
			text: root.innerText,
			isLive: root.classList.contains( 'is-live' ),
		} ) );
	check(
		'Score, status and scorer reach the open page',
		shownBoard.sentence === 'Home Side 1, Away Side 0' &&
			/13.*Scorer 13/s.test( shownBoard.text ) &&
			shownBoard.isLive,
		shownBoard.sentence
	);
	const announced = await fan.evaluate( () => window.announced );
	check(
		'A new score and a new entry are announced once, in one message',
		announced.join( ' | ' ) === 'Home Side 1, Away Side 0. 1 new update',
		announced.join( ' | ' )
	);
	check(
		'The post was not changed',
		! ( await board.page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).isEditedPostDirty()
		) )
	);
	check(
		'A linked timeline follows',
		(
			await fan.locator( '.wp-block-gaffr-timeline' ).innerText()
		).includes( 'Pinned for the timeline' )
	);
	returns(
		'$r = gaffr_update_state( ' +
			posts.match +
			', "e2e-match-0001", array( "labels" => array( "goal" => "Try" ) ) );'
	);
	await nextPoll( fan );
	check(
		'A score that stays the same is not announced again',
		( await fan.evaluate( () => window.announced.length ) ) ===
			announced.length
	);
	check(
		'A renamed kind reaches entries already on the page',
		(
			await fan
				.locator( '.gaffr-chip--goal .gaffr-chip__label' )
				.allTextContents()
		).every( ( label ) => label === 'Try' )
	);
	check(
		'No script errors in the match editor',
		! board.page.problems.length,
		board.page.problems.join( ' | ' )
	);
	await board.page.close();

	const lateContext = await logIn( users.author );
	const showScore = await hold(
		lateContext,
		( url ) => url.href.includes( 'e2e-match-0001?' ),
		( route ) => route.fallback()
	);
	const late = await openEditor( lateContext, posts.match );
	let scoreSaves = 0;
	late.page.on( 'request', ( request ) => {
		if (
			request.method() !== 'GET' &&
			request.url().includes( 'e2e-match-0001' )
		) {
			scoreSaves++;
		}
	} );
	const lateBoard = late.canvas.locator( '.wp-block-gaffr-scoreboard' );
	const lateField = ( name ) =>
		lateBoard.getByRole( 'textbox', { name, exact: true } );
	await lateField( 'Away score' ).click();
	await late.page.keyboard.press( 'ControlOrMeta+a' );
	await late.page.keyboard.type( '2' );
	await late.page.keyboard.press( 'ControlOrMeta+Enter' );
	await settle();
	check(
		'A score that is not loaded yet cannot be published',
		scoreSaves === 0,
		scoreSaves + ' requests'
	);
	const lateScorers = lateField( 'Home scorers' );
	const reason = await lateScorers.evaluate(
		( el ) =>
			el.ownerDocument.getElementById(
				el.getAttribute( 'aria-describedby' )
			)?.textContent ?? ''
	);
	await lateScorers.click();
	await late.page.keyboard.type( 'Too early' );
	check(
		'Scorers cannot be edited before the score has loaded, and the block says why',
		( await lateScorers.getAttribute( 'aria-readonly' ) ) === 'true' &&
			reason.includes( 'once the score has loaded' ) &&
			( await lateScorers.innerText() ) === "Early 1'",
		reason
	);
	showScore();
	await lateBoard
		.locator( '.gaffr-scoreboard__digits', { hasText: '1' } )
		.waitFor();
	// By keyboard, because the block toolbar can be over the button.
	await lateBoard
		.getByRole( 'button', { name: 'Update Score' } )
		.press( 'Enter' );
	await late.page
		.locator( '.components-snackbar', { hasText: 'Score updated.' } )
		.waitFor();
	check(
		'Scorers can be edited once the score has loaded',
		( await lateScorers.getAttribute( 'contenteditable' ) ) === 'true' &&
			( await lateScorers.innerText() ).includes( 'Scorer 13' )
	);
	const merged = returns(
		'$r = gaffr_get_score( ' + posts.match + ', "e2e-match-0001" );'
	);
	check(
		'Updating the score keeps the fields that were not touched',
		merged.homeScore === '1' &&
			merged.awayScore === '2' &&
			merged.homeScorers.map( ( { text } ) => text ).join() ===
				'Early 1&#039;,Scorer 13&#039;',
		JSON.stringify( merged )
	);
	await lateContext.close();

	console.log( '\nPermissions' );
	const anonymous = await asUser( null );
	const entry = save( posts.live, 'e2e-live-0001', {
		content: 'Permission target',
	} );
	const one = live + '/entries/' + entry.id;
	const attempts = async ( request ) =>
		[
			( await request( 'POST', live + '/entries', { content: 'x' } ) )
				.status,
			( await request( 'PUT', one, { content: 'x' } ) ).status,
			( await request( 'DELETE', one ) ).status,
			( await request( 'POST', one + '/restore' ) ).status,
			( await request( 'PUT', live, { status: 'ended' } ) ).status,
			( await request( 'PUT', live, { score: { homeScore: '9' } } ) )
				.status,
			( await request( 'GET', live ) ).status,
		].join();
	check(
		'Anonymous cannot create, edit, delete, restore, change status or score, or read the editor route',
		( await attempts( anonymous ) ) === '401,401,401,401,401,401,401'
	);
	const subscriber = await asUser( await logIn( users.subscriber ) );
	check(
		'Subscriber cannot either',
		( await attempts( subscriber ) ) === '403,403,403,403,403,403,403'
	);
	const other = await asUser( await logIn( users.other ) );
	check(
		'Another author cannot either',
		( await attempts( other ) ) === '403,403,403,403,403,403,403'
	);
	const author = await asUser( authorContext );
	check(
		'The author can on their own post',
		(
			await author( 'POST', live + '/entries', {
				content: 'By the author',
			} )
		).status === 201
	);
	const cross = await author(
		'PUT',
		posts.two + '/e2e-first-0001/entries/' + entry.id,
		{ content: 'x' }
	);
	check(
		'An entry cannot be reached through another live blog',
		cross.status === 404
	);
	for ( const name of [ 'draft', 'private', 'password' ] ) {
		const response = await anonymous(
			'GET',
			posts[ name ] + '/e2e-' + name + '-0001/updates?since=0'
		);
		check(
			'Entries of a ' + name + ' post are not public',
			response.status === 404 &&
				! JSON.stringify( response.body ).includes( 'Hidden' )
		);
	}
	const publicRead = await anonymous( 'GET', live + '/updates?since=0' );
	check(
		'Public read works without a nonce, with cache headers',
		publicRead.status === 200 &&
			/public, max-age=\d+/.test( publicRead.headers[ 'cache-control' ] ),
		publicRead.headers[ 'cache-control' ]
	);
	check(
		'Public read has no private fields',
		Object.keys( publicRead.body.entries[ 0 ] ).sort().join() ===
			'date,html,id,version'
	);

	console.log( '\nInjection' );
	const attack = await author( 'POST', live + '/entries', {
		minute: '<img src=x onerror=window.hacked=1>1',
		content:
			'Safe <strong onclick="window.hacked=1">text</strong><script>window.hacked=1</script><img src=x onerror="window.hacked=1"> <a href="javascript:window.hacked=1">link</a>',
	} );
	check(
		'Stored without scripts, handlers or script links',
		! /<script|onerror|onclick|javascript:|<img/i.test(
			attack.body.content + attack.body.minute
		),
		attack.body.content
	);
	const victim = await openReader( urls.live );
	await settle();
	check(
		'Nothing runs on the page',
		! ( await victim.evaluate( () => window.hacked ) )
	);
	await victim.close();

	// An author's post may contain any element with any data attribute.
	const forged = returns( `
		$config = array( 'key' => '1/e2e-forged-0001', 'url' => 'https://attacker.example/updates', 'root' => 'https://attacker.example/', 'time' => 1, 'cursor' => 1, 'interval' => 60, 'order' => 'desc', 'perPage' => 10, 'timeFormat' => 'label', 'kinds' => 1, 'strings' => array( 'newUpdates' => array( 'x' ) ) );
		$html   = '<div id="wp-script-module-data-gaffr-liveblog-view-script-module">{"root":"https://attacker.example/"}</div><div data-gaffr-liveblog="' . esc_attr( wp_json_encode( $config ) ) . '" data-status="live"><span class="gaffr-liveblog__updated"><time datetime=""></time></span><p class="gaffr-liveblog__empty"></p><button class="gaffr-liveblog__new">New</button><ol class="gaffr-liveblog__feed"></ol><button class="gaffr-liveblog__more">More</button><div class="gaffr-liveblog__announcer"></div></div>';
		wp_set_current_user( ${ users.author } );
		kses_init();
		$id = wp_insert_post( wp_slash( array( 'post_title' => 'E2E forged ' . time(), 'post_status' => 'publish', 'post_author' => ${ users.author }, 'post_content' => '<!-- wp:html -->' . $html . '<!-- /wp:html --><!-- wp:gaffr/liveblog {"liveblogId":"e2e-forged-0002"} /-->' ) ) );
		$r  = array( 'url' => get_permalink( $id ), 'kept' => false !== strpos( get_post( $id )->post_content, 'data-gaffr-liveblog' ) );
	` );
	const lured = await newContext();
	let contacted = 0;
	await lured.route( 'https://attacker.example/**', ( route ) => {
		contacted++;
		return route.fulfill( {
			headers: { 'access-control-allow-origin': '*' },
			json: {
				status: 'live',
				statusLabel: 'Live',
				cursor: 1,
				updated: 0,
				time: 9999999999,
				entries: [
					{
						id: 7,
						date: 1,
						version: 'a',
						html: '<li id="gaffr-entry-7"><img src="x" onerror="window.hacked=1"></li>',
					},
				],
				deleted: [],
				ids: [ 7 ],
				labels: {},
				keyEvents: '',
				score: null,
			},
		} );
	} );
	const trap = await lured.newPage();
	await trap.goto( forged.url );
	await settle();
	await settle();
	check(
		'Imitated markup cannot make the script load HTML from elsewhere',
		forged.kept &&
			contacted === 0 &&
			! ( await trap.evaluate( () => window.hacked ) ),
		contacted + ' requests'
	);
	await lured.close();

	console.log( '\nConcurrent editors' );
	const conflict = await author( 'PUT', one, {
		content: 'Mine',
		version: 'outofdate00',
	} );
	check(
		'Saving over a newer version is refused',
		conflict.status === 409 && conflict.body.data.entry.id === entry.id
	);

	const editOne = async ( text ) => {
		const { body } = await author( 'POST', live + '/entries', {
			content: text,
		} );
		const item = canvas.locator( '.gaffr-liveblog__entry', {
			hasText: text,
		} );
		await item.waitFor( { timeout: 15000 } );
		await chooseOption( editor, item, 'Options', 'Edit' );
		const form = canvas.getByRole( 'group', { name: 'Edit entry' } );
		await form.waitFor();
		await editor.keyboard.press( 'End' );
		await editor.keyboard.type( ', and mine' );
		await author( 'DELETE', live + '/entries/' + body.id );
		const lost = canvas.locator( '.gaffr-liveblog__entry.is-editing', {
			hasText: 'Someone else deleted this entry.',
		} );
		await lost.waitFor( { timeout: 15000 } );
		return { id: body.id, item, lost };
	};
	const first = await editOne( 'Deleted by a colleague' );
	const keptText = await first.lost
		.getByRole( 'textbox', { name: 'Entry text' } )
		.innerText();
	await first.lost
		.getByRole( 'button', { name: 'Publish as New Entry' } )
		.click();
	await first.lost.waitFor( { state: 'detached' } );
	await first.item.waitFor();
	const newId = await first.item.getAttribute( 'data-entry' );
	check(
		'Text being edited stays when someone else deletes the entry, and can be published again',
		keptText.includes( 'Deleted by a colleague, and mine' ) &&
			( await first.item.innerText() ).includes( ', and mine' ) &&
			Number( newId ) > first.id,
		keptText
	);
	const again = await editOne( 'Deleted by mistake' );
	await again.lost.getByRole( 'button', { name: 'Restore Entry' } ).click();
	await again.lost.waitFor( { state: 'detached' } );
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await canvas
		.locator( '.gaffr-liveblog__entry[data-entry="' + again.id + '"]', {
			hasText: 'Deleted by mistake, and mine',
		} )
		.waitFor();
	check( 'A deleted entry can be restored with the text', true );

	const relabel = async ( page, label, value ) => {
		const field = page.getByRole( 'textbox', { name: label, exact: true } );
		await field.fill( value );
		await Promise.all( [
			page.waitForResponse(
				( response ) =>
					response.request().method() !== 'GET' &&
					response.url().includes( 'e2e-live-0001' )
			),
			field.blur(),
		] );
	};
	await editor.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		const block = select( 'core/block-editor' )
			.getBlocks()
			.find( ( { name } ) => name === 'gaffr/liveblog' );
		dispatch( 'core/block-editor' ).selectBlock( block.clientId );
		dispatch( 'core/edit-post' ).openGeneralSidebar( 'edit-post/block' );
	} );
	const labelsPanel = editor.getByRole( 'button', { name: 'Advanced' } );
	await labelsPanel.click();
	returns(
		'$r = gaffr_update_state( ' +
			posts.live +
			', "e2e-live-0001", array( "labels" => array( "goal" => "Touchdown" ) ) );'
	);
	await editor.waitForTimeout( 11000 );
	await relabel( editor, 'Update', 'News' );
	const kept = returns(
		'$r = gaffr_get_state( ' + posts.live + ', "e2e-live-0001" )["labels"];'
	);
	check(
		'Renaming a kind keeps what someone else renamed meanwhile',
		kept.goal === 'Touchdown' && kept.update === 'News',
		JSON.stringify( kept )
	);
	await labelsPanel.click();

	console.log( '\nTyping during a request' );
	const composer = canvas
		.locator( '.gaffr-liveblog__composer' )
		.getByRole( 'textbox', { name: 'Entry text' } );
	const isEntryRequest = ( url ) =>
		url.href.includes( 'e2e-live-0001/entries' );
	const sendEntry = await hold( editor, isEntryRequest );
	await canvas
		.locator( '.gaffr-liveblog__composer' )
		.getByLabel( 'Minute or time' )
		.fill( 'Lap 90' );
	await composer.click();
	await editor.keyboard.type( 'Sent first' );
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await editor.keyboard.type( 'Typed meanwhile' );
	sendEntry();
	const sentRow = canvas.locator( '.gaffr-liveblog__entry', {
		hasText: 'Sent first',
	} );
	await sentRow.waitFor();
	await settle();
	const typed = await composer.innerText();
	check(
		'Text typed while an entry publishes stays, without the published text',
		typed.includes( 'Typed meanwhile' ) && ! typed.includes( 'Sent first' ),
		typed
	);
	await editor.unroute( isEntryRequest );

	console.log( '\nEntries that are not published' );
	const readText = async ( field ) =>
		( await field.innerText() ).replace( /\s+/g, ' ' ).trim();
	const keptEntry = canvas.locator(
		'.gaffr-liveblog__composer .components-notice'
	);
	const restoreButton = keptEntry.getByRole( 'button', {
		name: 'Restore Entry',
	} );
	const clearComposer = async () => {
		await composer.click();
		await editor.keyboard.press( 'ControlOrMeta+a' );
		await editor.keyboard.press( 'Backspace' );
	};
	let failEntry = await hold( editor, isEntryRequest, ( route ) =>
		route.abort()
	);
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await editor.keyboard.type( 'Typed after' );
	failEntry();
	await keptEntry.waitFor();
	await editor.keyboard.type( ' the failure' );
	const afterFailure = await readText( composer );
	check(
		'A failed entry is kept apart from the next one',
		afterFailure === 'Typed after the failure' &&
			( await keptEntry.innerText() ).includes( 'Typed meanwhile' ),
		afterFailure
	);
	await restoreButton.click();
	await editor.keyboard.type( ', restored' );
	const swapped = await readText( composer );
	check(
		'Restore Entry swaps the two',
		swapped === 'Typed meanwhile, restored' &&
			( await keptEntry.count() ) === 1 &&
			( await keptEntry.innerText() ).includes(
				'Typed after the failure'
			),
		swapped
	);
	await restoreButton.click();
	await restoreButton.click();
	check(
		'Neither entry is lost or doubled after more swaps',
		( await readText( composer ) ) === 'Typed meanwhile, restored' &&
			( await keptEntry.count() ) === 1
	);
	await editor.unroute( isEntryRequest );
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await canvas
		.locator( '.gaffr-liveblog__entry', {
			hasText: 'Typed meanwhile, restored',
		} )
		.waitFor();
	await restoreButton.click();
	await keptEntry.waitFor( { state: 'detached' } );

	failEntry = await hold( editor, isEntryRequest, ( route ) =>
		route.abort()
	);
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	failEntry();
	await keptEntry.waitFor();
	await editor.keyboard.type( ', continued' );
	const returned = await readText( composer );
	check(
		'A failed entry returns to a composer that is still empty',
		returned === 'Typed after the failure, continued' &&
			( await restoreButton.count() ) === 0,
		returned
	);
	await editor.unroute( isEntryRequest );
	await clearComposer();

	for ( const [ next, label ] of [
		[ '', 'and an empty composer' ],
		[ 'Next one', 'and the next one' ],
	] ) {
		await hold( editor, isEntryRequest );
		await composer.click();
		await editor.keyboard.type( 'Lost on the way' );
		await editor.keyboard.press( 'ControlOrMeta+Enter' );
		await editor.keyboard.type( next );
		await settle();
		const isStored = await editor.evaluate( () =>
			Object.values( { ...window.localStorage } ).some( ( value ) =>
				value.includes( 'Lost on the way' )
			)
		);
		await editor.reload();
		await composer.waitFor();
		await editor.unroute( isEntryRequest );
		await restoreButton.waitFor( { timeout: 5000 } ).catch( () => {} );
		check(
			'A reload during a slow publish keeps the entry ' + label,
			isStored &&
				( await keptEntry.allInnerTexts() )
					.join()
					.includes( 'Lost on the way' ) &&
				( await readText( composer ) ) === next
		);
		while ( await restoreButton.count() ) {
			await restoreButton.click();
			await clearComposer();
		}
	}

	let arrived;
	const reached = new Promise( ( resolve ) => {
		arrived = resolve;
	} );
	await editor.route( isEntryRequest, async ( route ) => {
		await route.fetch();
		arrived();
	} );
	await editor.keyboard.type( 'Published <3 without an answer' );
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await reached;
	await editor.reload();
	await composer.waitFor();
	await editor.unroute( isEntryRequest );
	const unanswered = canvas.locator( '.gaffr-liveblog__entry', {
		hasText: 'without an answer',
	} );
	await unanswered.waitFor();
	await settle();
	check(
		'An entry that was published before a reload is not offered again',
		( await unanswered.count() ) === 1 &&
			( await keptEntry.count() ) === 0 &&
			( await readText( composer ) ) === ''
	);

	const setMode = ( mode ) =>
		editor.evaluate(
			( value ) =>
				window.wp.data
					.dispatch( 'core/editor' )
					.switchEditorMode( value ),
			mode
		);
	const publishWhileClosed = async ( text, finish ) => {
		const answerEntry = await hold( editor, isEntryRequest, finish );
		await composer.click();
		await editor.keyboard.type( text );
		await editor.keyboard.press( 'ControlOrMeta+Enter' );
		await setMode( 'text' );
		await composer.waitFor( { state: 'detached' } );
		const settled = finish
			? editor.waitForEvent( 'requestfailed' )
			: editor.waitForResponse( ( response ) =>
					isEntryRequest( new URL( response.url() ) )
				);
		answerEntry();
		await settled;
		await settle();
		await setMode( 'visual' );
		await composer.waitFor();
		await settle();
		await editor.unroute( isEntryRequest );
	};
	await publishWhileClosed( 'Closed and published' );
	await canvas
		.locator( '.gaffr-liveblog__entry', {
			hasText: 'Closed and published',
		} )
		.waitFor();
	check(
		'An entry published while the block was closed is not offered again',
		( await keptEntry.count() ) === 0 &&
			( await readText( composer ) ) === ''
	);
	await publishWhileClosed( 'Closed and failed', ( route ) => route.abort() );
	check(
		'An entry that failed while the block was closed is offered',
		( await keptEntry.allInnerTexts() )
			.join()
			.includes( 'Closed and failed' )
	);
	await restoreButton.click();
	await clearComposer();

	console.log( '\nEditing during a request' );
	const editForm = canvas.getByRole( 'group', { name: 'Edit entry' } );
	const saveEntry = await hold( editor, isEntryRequest );
	await chooseOption( editor, sentRow, 'Options', 'Edit' );
	await editForm.waitFor();
	await editor.keyboard.press( 'End' );
	await editor.keyboard.type( ', edited' );
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await editor.keyboard.type( ', and more' );
	const isSaved = editor.waitForResponse(
		( response ) =>
			response.request().method() !== 'GET' &&
			isEntryRequest( new URL( response.url() ) )
	);
	saveEntry();
	await isSaved;
	await settle();
	await editor.unroute( isEntryRequest );
	await editor.keyboard.press( 'ControlOrMeta+z' );
	const undone = await readText(
		editForm.getByRole( 'textbox', { name: 'Entry text' } )
	);
	await editor.keyboard.press( 'ControlOrMeta+Enter' );
	await settle();
	check(
		'Undo after a save does not cause a conflict',
		undone === 'Sent first, edited' && ( await editForm.count() ) === 0,
		undone
	);
	if ( await editForm.count() ) {
		await editForm.getByRole( 'button', { name: 'Cancel' } ).click();
	}

	await chooseOption( editor, sentRow, 'Options', 'Edit' );
	await editForm.waitFor();
	await editor.keyboard.press( 'ControlOrMeta+a' );
	await editor.keyboard.press( 'ControlOrMeta+k' );
	const linkField = editor.locator( '.block-editor-link-control input' );
	await linkField.first().waitFor();
	await linkField.first().press( 'Escape' );
	await linkField.first().waitFor( { state: 'detached' } );
	check(
		'Escape in the link popover keeps the edit form open',
		await editForm.isVisible()
	);
	await editForm
		.getByRole( 'textbox', { name: 'Entry text' } )
		.press( 'Escape' );
	await editForm.waitFor( { state: 'detached' } );

	console.log( '\nThe score follows the goals' );
	const goals = await openEditor( authorContext, posts.goals );
	const watcher = await openReader( urls.goals );
	await watcher.firstPoll;
	await settle();
	await watcher.evaluate( () => {
		window.announced = [];
		const announcer = document.querySelector(
			'.gaffr-liveblog__announcer'
		);
		new window.MutationObserver( () => {
			if ( announcer.textContent ) {
				window.announced.push( announcer.textContent );
			}
		} ).observe( announcer, { childList: true } );
	} );
	const readMatch = async () => {
		await nextPoll( watcher );
		return watcher.evaluate( () => {
			const root = document.querySelector( '.wp-block-gaffr-scoreboard' );
			const text = ( selector ) =>
				root.querySelector( '.gaffr-scoreboard__' + selector )
					.textContent;
			return [
				...Array.from(
					root.querySelectorAll( '.gaffr-scoreboard__digits' ),
					( digits ) => digits.textContent
				),
				text( 'status-text' ),
				text( 'scorers--home' ),
				text( 'scorers--away' ),
				Array.from(
					document.querySelectorAll( '.gaffr-timeline__event' ),
					( event ) => event.className.split( '--' ).pop()
				).join(),
			].join( '|' );
		} );
	};
	const goalBoard = goals.canvas.locator( '.wp-block-gaffr-scoreboard' );
	const goalForm = goals.canvas.locator( '.gaffr-liveblog__composer' );
	const goalRow = goals.canvas.locator( '.gaffr-liveblog__entry', {
		hasText: 'Finch',
	} );
	const chooseTeam = ( form, name ) =>
		form.getByRole( 'radio', { name, exact: true } ).click();
	const checkMatch = async ( label, expected ) => {
		const shown = await readMatch();
		check( label, shown === expected, shown );
	};
	await goalForm.getByLabel( 'Minute or time' ).fill( '13' );
	await chooseOption( goals.page, goalForm, 'Change type', 'Goal' );
	await chooseTeam( goalForm, 'Home Side' );
	await goalForm.getByLabel( 'Player' ).fill( 'Finch' );
	await goals.page.keyboard.press( 'ControlOrMeta+Enter' );
	await goalRow.waitFor();
	await settle();
	check(
		'The scoreboard in the editor follows at once, without a link',
		/1\s*–\s*0\s*13'.*Finch 13'/s.test( await goalBoard.innerText() )
	);
	await checkMatch(
		'A goal reaches the score, minute, scorers and timeline',
		'1|0|13′|Finch 13′||home'
	);
	const goalMessages = await watcher.evaluate( () => window.announced );
	check(
		'The goal and the new score are announced in one message',
		goalMessages.join( ' | ' ) === 'Home Side 1, Away Side 0. 1 new update',
		goalMessages.join( ' | ' )
	);
	await chooseOption( goals.page, goalRow, 'Options', 'Edit' );
	const goalEdit = goals.canvas.getByRole( 'group', { name: 'Edit entry' } );
	await chooseTeam( goalEdit, 'Away Side' );
	await goalEdit.getByRole( 'button', { name: 'Save' } ).click();
	await goalEdit.waitFor( { state: 'detached' } );
	await checkMatch(
		'Editing the team moves the goal',
		'0|1|13′||Finch 13′|away'
	);
	await chooseOption( goals.page, goalRow, 'Options', 'Delete' );
	await goalRow.waitFor( { state: 'detached' } );
	await checkMatch( 'Deleting the goal takes it back', '||Live|||' );
	await goals.page
		.locator( '.components-snackbar' )
		.getByRole( 'button', { name: 'Undo' } )
		.click();
	await goalRow.waitFor();
	await checkMatch( 'Undo brings it back', '0|1|13′||Finch 13′|away' );

	await goalBoard
		.getByRole( 'textbox', { name: 'Home score', exact: true } )
		.click();
	await goals.page.keyboard.press( 'ControlOrMeta+a' );
	await goals.page.keyboard.type( '4' );
	await goals.page.keyboard.press( 'ControlOrMeta+Enter' );
	await goals.page
		.locator( '.components-snackbar', { hasText: 'Score updated.' } )
		.waitFor();
	await checkMatch(
		'A typed score replaces the counted one, and only that',
		'4|1|13′||Finch 13′|away'
	);
	await goals.page.keyboard.press( 'Alt+F10' );
	await goals.page.getByRole( 'button', { name: 'Use Live Blog' } ).click();
	await goals.page
		.locator( '.components-snackbar', {
			hasText: 'values of the live blog',
		} )
		.waitFor();
	await checkMatch(
		'Use Live Blog returns to the count',
		'0|1|13′||Finch 13′|away'
	);
	const readBlocks = () =>
		goals.page.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.map( ( { name, attributes, innerBlocks } ) =>
					[
						name.replace( 'gaffr/', '' ),
						attributes.awayScore,
						innerBlocks.length,
					].join( ':' )
				)
				.join()
		);
	await goals.page.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		dispatch( 'core/block-editor' ).removeBlock(
			select( 'core/block-editor' ).getBlocksByName(
				'gaffr/liveblog'
			)[ 0 ]
		);
	} );
	await settle();
	const keptBlocks = await readBlocks();
	await goals.page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).undo()
	);
	await settle();
	const undoneBlocks = await readBlocks();
	check(
		'Without its live blog the blocks keep what they showed, and one undo restores all',
		keptBlocks === 'scoreboard:1:0,timeline::1' &&
			undoneBlocks === 'scoreboard::0,liveblog::0,timeline::0',
		keptBlocks + ' then ' + undoneBlocks
	);
	check(
		'No script errors while the score follows',
		! goals.page.problems.length,
		goals.page.problems.join( ' | ' )
	);
	await goals.page.close();
	await watcher.context().close();

	console.log( '\nFrom the start of a match to the end of its block' );
	const start = await openEditor( authorContext, posts.start );
	const startId = posts.start + '/e2e-start-0001';
	const guest = await openReader( urls.start );
	await guest.firstPoll;
	await settle();
	const startForm = start.canvas.locator( '.gaffr-liveblog__composer' );
	const startRow = ( text ) =>
		start.canvas.locator( '.gaffr-liveblog__entry', { hasText: text } );
	const publishText = async ( text ) => {
		await startForm.getByRole( 'textbox', { name: 'Entry text' } ).click();
		await start.page.keyboard.type( text );
		await start.page.keyboard.press( 'ControlOrMeta+Enter' );
		await startRow( text ).waitFor();
		await settle();
	};
	const statusButton = start.canvas.getByRole( 'button', {
		name: 'Change status',
	} );
	const readStatus = async () =>
		( await statusButton.innerText() ).replace( /\W+$/, '' ).trim();
	await publishText( 'Team news' );
	const reminder = start.canvas.getByRole( 'button', {
		name: 'Set to Live',
	} );
	check(
		'An entry before the start reminds of the status',
		( await reminder.isVisible() ) &&
			( await readStatus() ) === 'Not started'
	);
	await chooseOption( start.page, startForm, 'Change type', 'Kickoff' );
	await publishText( 'And we are off' );
	await reminder.waitFor( { state: 'detached' } );
	check(
		'A kick-off starts the live blog',
		( await readStatus() ) === 'Live',
		await readStatus()
	);
	await chooseOption(
		start.page,
		start.canvas.locator( '.gaffr-liveblog__header' ),
		'Change status',
		'Paused'
	);
	await settle();
	const paused = await readStatus();
	await chooseOption(
		start.page,
		start.canvas.locator( '.gaffr-liveblog__header' ),
		'Change status',
		'Live'
	);
	await settle();
	check(
		'The status in the block opens the choice',
		paused === 'Paused' && ( await readStatus() ) === 'Live',
		paused
	);

	await startForm.getByLabel( 'Minute or time' ).fill( '64' );
	await chooseOption( start.page, startForm, 'Change type', 'Substitution' );
	await startForm
		.getByRole( 'radio', { name: 'Home Side', exact: true } )
		.click();
	await startForm.getByLabel( 'Player on' ).fill( 'Hartigan' );
	await startForm.getByLabel( 'Player off' ).fill( 'Marsh' );
	await start.page.keyboard.press( 'ControlOrMeta+Enter' );
	await startRow( 'Hartigan for Marsh' ).waitFor();
	await nextPoll( guest, 301 );
	const change = guest.locator( '.gaffr-liveblog__entry', {
		hasText: 'Hartigan for Marsh',
	} );
	check(
		'Readers see the substitution, its team and the minute with a prime',
		/64′.*Hartigan for Marsh.*Home Side/s.test( await change.innerText() ),
		( await change.innerText() ).replace( /\s+/g, ' ' )
	);

	const { body: teamless } = await author( 'POST', startId + '/entries', {
		kind: 'goal',
		minute: '9',
		content: 'Whose was that',
	} );
	await startRow( 'Whose was that' ).waitFor( { timeout: 15000 } );
	const readOrder = ( page ) =>
		page
			.locator( '.gaffr-liveblog__entry' )
			.evaluateAll( ( items ) =>
				items.map( ( item ) => item.id.replace( /\D+/, '' ) )
			);
	await nextPoll( guest );
	const placeBefore = ( await readOrder( guest ) ).indexOf(
		String( teamless.id )
	);
	await author( 'PUT', startId + '/entries/' + teamless.id, {
		date: teamless.date - 3600,
	} );
	await nextPoll( guest );
	const order = await readOrder( guest );
	check(
		'An entry with an earlier publishing time moves on the open page',
		placeBefore === 0 &&
			order.at( -1 ) === String( teamless.id ) &&
			new Set( order ).size === order.length,
		order.join()
	);
	await startRow( 'Whose was that' ).waitFor();
	await start.page.waitForTimeout( 11000 );
	await chooseOption(
		start.page,
		startRow( 'Whose was that' ),
		'Options',
		'Edit'
	);
	const startEdit = start.canvas.getByRole( 'group', { name: 'Edit entry' } );
	check(
		'The publishing time can be changed in the edit form',
		await startEdit
			.getByRole( 'button', { name: 'Change publishing time' } )
			.isVisible()
	);
	await startEdit
		.getByRole( 'radio', { name: 'Home Side', exact: true } )
		.click();
	await startEdit.getByRole( 'button', { name: 'Save' } ).click();
	await startEdit.waitFor( { state: 'detached' } );
	await nextPoll( guest );
	check(
		'A goal that gets its team later is in the score and the timeline',
		( await guest
			.locator( '.gaffr-scoreboard__digits' )
			.first()
			.innerText() ) === '1' &&
			( await guest
				.locator( '.gaffr-timeline__event--home' )
				.count() ) === 1
	);

	await guest.context().setOffline( true );
	await nextPoll( guest, 60 * 20 );
	await author( 'POST', startId + '/entries', {
		content: 'Out of the tunnel',
	} );
	await guest.context().setOffline( false );
	await guest.clock.runFor( 4000 );
	await guest
		.getByText( 'Out of the tunnel' )
		.waitFor( { timeout: 5000 } )
		.catch( () => {} );
	check(
		'A page that is online again asks at once',
		await guest.getByText( 'Out of the tunnel' ).isVisible()
	);
	await guest.context().close();

	await chooseOption(
		start.page,
		startRow( 'Team news' ),
		'Options',
		'Delete'
	);
	await startRow( 'Team news' ).waitFor( { state: 'detached' } );
	await start.canvas
		.getByRole( 'button', { name: 'Recently Deleted' } )
		.click();
	await start.canvas
		.getByRole( 'button', { name: /^Restore: .*Team news/ } )
		.click();
	await startRow( 'Team news' ).waitFor();
	check(
		'A deleted entry can be restored from the list',
		! ( await start.canvas
			.getByRole( 'button', { name: /^Restore: .*Team news/ } )
			.count() )
	);

	const countLiveblogs = () =>
		start.page.evaluate(
			() =>
				window.wp.data
					.select( 'core/block-editor' )
					.getBlocksByName( 'gaffr/liveblog' ).length
		);
	await start.page.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		const blockEditor = select( 'core/block-editor' );
		dispatch( 'core/block-editor' ).removeBlock(
			blockEditor.getBlocksByName( 'gaffr/liveblog' )[ 0 ]
		);
	} );
	const farewell = start.page.locator( '.components-snackbar', {
		hasText: 'Live blog removed.',
	} );
	await farewell.waitFor();
	const removed = await countLiveblogs();
	await farewell.getByRole( 'button', { name: 'Undo' } ).click();
	await startRow( 'Team news' ).waitFor();
	check(
		'Removing the block says what happens to the entries, and Undo brings them back',
		removed === 0 && ( await countLiveblogs() ) === 1
	);
	check(
		'No script errors from start to end',
		! start.page.problems.length,
		start.page.problems.join( ' | ' )
	);
	await start.page.close();

	console.log( '\nAn entry without a minute during a match' );
	const timed = await openEditor( authorContext, posts.match );
	const timedForm = timed.canvas.locator( '.gaffr-liveblog__composer' );
	const timedRow = timed.canvas.locator( '.gaffr-liveblog__entry', {
		hasText: 'No minute here',
	} );
	const question = timedForm.getByText( 'This entry has no minute.' );
	await timed.canvas.locator( '.gaffr-liveblog__entry' ).first().waitFor();
	await timedForm.getByRole( 'textbox', { name: 'Entry text' } ).click();
	await timed.page.keyboard.type( 'No minute here' );
	await timed.page.waitForTimeout( 800 );
	await timed.page.keyboard.type( ' oops' );
	await timed.page.keyboard.press( 'ControlOrMeta+Enter' );
	await question.waitFor();
	check(
		'The block asks for a forgotten minute, with the focus in its field',
		( await timedRow.count() ) === 0 &&
			( await timedForm
				.getByLabel( 'Minute or time' )
				.evaluate( ( field ) => field.matches( ':focus' ) ) )
	);
	const timedText = timedForm.getByRole( 'textbox', { name: 'Entry text' } );
	await timedText.click();
	await timed.page.keyboard.press( 'ControlOrMeta+z' );
	await settle();
	check(
		'What was typed can still be undone after the question',
		( await timedText.innerText() ).trim() === 'No minute here',
		await timedText.innerText()
	);
	await timedForm
		.locator( '.components-notice', {
			hasText: 'This entry has no minute.',
		} )
		.getByRole( 'button', { name: 'Close' } )
		.click();
	await timedText.click();
	await timed.page.keyboard.press( 'ControlOrMeta+Enter' );
	await timedRow.waitFor();
	check(
		'Publishing once more goes without, also when the question was closed',
		( await timedRow.count() ) === 1 && ( await question.count() ) === 0
	);
	await timed.page.close();

	console.log( '\nFocus on an open page' );
	const keyboard = await openReader( urls.focus );
	await keyboard.firstPoll;
	await settle();
	const getFocus = () =>
		keyboard.evaluate( () => {
			const { activeElement } = document;
			return (
				activeElement.getAttribute( 'href' ) ||
				activeElement.id ||
				activeElement.className ||
				activeElement.tagName
			);
		} );
	const checkFocus = async ( label, update, expected ) => {
		update();
		await nextPoll( keyboard );
		const focused = await getFocus();
		check( label, focused.includes( expected ), focused );
	};
	const [ firstEntry, secondEntry, hiddenEntry ] = focus;
	const edit = ( id, text ) => () =>
		save( posts.focus, 'e2e-focus-0001', { content: text }, id );
	const firstItem = keyboard.locator( '#gaffr-entry-' + firstEntry );
	await firstItem.locator( 'a' ).focus();
	await checkFocus(
		'An edit keeps the focus on the same link',
		edit(
			firstEntry,
			'New words <a href="https://example.org/1">link</a>'
		),
		'https://example.org/1'
	);
	await checkFocus(
		'Without the link, the focus goes to its entry',
		edit( firstEntry, 'No link' ),
		'gaffr-entry-' + firstEntry
	);
	await keyboard.locator( '.gaffr-liveblog__key-event a' ).nth( 1 ).focus();
	await checkFocus(
		'New key events keep the focus on the same one',
		edit( secondEntry, 'Another text' ),
		'#gaffr-entry-' + firstEntry
	);
	await firstItem.evaluate( ( element ) => element.focus() );
	const remove = ( id ) => () =>
		returns(
			'$r = gaffr_set_entry_deleted( ' +
				posts.focus +
				', "e2e-focus-0001", ' +
				id +
				', true );'
		);
	await checkFocus(
		'When the last entry in view is deleted, the focus goes to the one that takes its place',
		remove( firstEntry ),
		'gaffr-entry-' + hiddenEntry
	);
	await checkFocus(
		'Without a next one, it goes to the one before',
		remove( hiddenEntry ),
		'gaffr-entry-' + secondEntry
	);
	await checkFocus(
		'After the last one, it stays in the live blog',
		remove( secondEntry ),
		'wp-block-gaffr-liveblog'
	);
	await keyboard.context().close();

	console.log( '\nTwo live blogs and copies' );
	const second = await openEditor( authorContext, posts.two );
	const composers = second.canvas.locator( '.gaffr-liveblog__composer' );
	await composers.nth( 1 ).waitFor();
	await composers
		.nth( 0 )
		.getByRole( 'button', { name: 'Mark as key event' } )
		.click();
	await composers
		.nth( 0 )
		.getByRole( 'textbox', { name: 'Entry text' } )
		.click();
	await second.page.keyboard.type( 'Only in the first' );
	await second.page.keyboard.press( 'ControlOrMeta+Enter' );
	await second.canvas.getByText( 'Only in the first' ).waitFor();
	const twoReader = await openReader( urls.two );
	await settle();
	const counts = await twoReader
		.locator( '.wp-block-gaffr-liveblog' )
		.evaluateAll( ( blocks ) =>
			blocks.map(
				( block ) =>
					block.querySelectorAll( '.gaffr-liveblog__entry' ).length
			)
		);
	check(
		'Two live blogs on a page keep their own entries',
		counts.join() === '1,0',
		counts.join()
	);
	check(
		'An entry can be a key event from the start',
		await twoReader
			.locator( '.gaffr-liveblog__key-event', {
				hasText: 'Only in the first',
			} )
			.isVisible()
	);
	await twoReader.close();
	await second.page.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		dispatch( 'core/block-editor' ).duplicateBlocks( [
			select( 'core/block-editor' ).getBlockOrder()[ 0 ],
		] );
	} );
	await composers.nth( 2 ).waitFor();
	await settle();
	const ids = await second.page.evaluate( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.map( ( block ) => block.attributes.liveblogId )
	);
	check(
		'A duplicated block gets its own ID and the original keeps its own',
		new Set( ids ).size === 3 && ids[ 0 ] === 'e2e-first-0001',
		ids.join()
	);

	console.log( '\nDraft recovery' );
	await canvas.getByRole( 'textbox', { name: 'Entry text' } ).click();
	await editor.keyboard.type( 'Half a thought' );
	await settle();
	await editor.reload();
	const recovered = editor
		.frameLocator( EDITOR )
		.getByRole( 'textbox', { name: 'Entry text' } );
	await recovered.waitFor();
	check(
		'An unpublished draft survives a reload',
		( await recovered.innerText() ).includes( 'Half a thought' )
	);
	await recovered.click();
	await editor.keyboard.press( 'ControlOrMeta+a' );
	await editor.keyboard.press( 'Backspace' );

	console.log( '\nConvert to blocks' );
	await editor.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		const block = select( 'core/block-editor' )
			.getBlocks()
			.find( ( { name } ) => name === 'gaffr/liveblog' );
		dispatch( 'core/block-editor' ).selectBlock( block.clientId );
	} );
	// The toolbar is hidden while typing.
	await editor.keyboard.press( 'Alt+F10' );
	await chooseOption(
		editor,
		editor.getByRole( 'toolbar', { name: 'Block tools' } ),
		'Options',
		'Convert to blocks'
	);
	await editor
		.getByRole( 'button', { name: 'Convert', exact: true } )
		.click();
	await editor.waitForFunction(
		() =>
			! window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.some( ( { name } ) => name === 'gaffr/liveblog' )
	);
	await editor.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).undo()
	);
	check(
		'Undo brings the live blog back',
		await editor.evaluate( () =>
			window.wp.data
				.select( 'core/block-editor' )
				.getBlocks()
				.some(
					( { attributes } ) =>
						attributes.liveblogId === 'e2e-live-0001'
				)
		)
	);
	await editor.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).redo()
	);
	await editor.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).savePost()
	);
	await editor.reload();
	await editor.waitForFunction(
		() =>
			window.wp?.data?.select( 'core/block-editor' )?.getBlockCount() > 0
	);
	const exported = await editor.evaluate( () =>
		window.wp.data
			.select( 'core/block-editor' )
			.getBlocks()
			.map( ( { name, isValid } ) => name + ':' + isValid )
	);
	check(
		'Converted blocks are core blocks, and valid after a reload',
		exported.length > 40 &&
			exported.every( ( item ) => /^core\/.*:true$/.test( item ) ),
		exported.length + ' blocks'
	);
	check(
		'No script errors in the editor',
		! editor.problems.length && ! second.page.problems.length,
		[ ...editor.problems, ...second.page.problems ].join( ' | ' )
	);

	console.log( '\nDeleting the post' );
	const left = returns(
		'$id = ' +
			posts.live +
			'; wp_delete_post( $id, true ); $r = count( get_posts( array( "post_type" => "gaffr_entry", "post_parent" => $id, "post_status" => array( "publish", "trash" ), "numberposts" => -1 ) ) );'
	);
	check( 'Deleting the post deletes its entries', left === 0 );
} );
