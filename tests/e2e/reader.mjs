#!/usr/bin/env node
/**
 * Checks what a reader sees of a match on a phone: a minute that is not there longer than
 * it is true, one edge for all entries, and short key events. On a throwaway site with the
 * plugin active, where it creates its own posts and deletes them. See helpers.mjs for the
 * settings.
 *
 * Usage: node tests/e2e/reader.mjs
 */

import {
	EDITOR,
	browser,
	check,
	logIn,
	newContext,
	openEditor,
	openReader,
	returns,
	run,
	settle,
} from './helpers.mjs';

const PHONE = { width: 390, height: 844 };

await run( async () => {
	const urls = returns( `
		$r = array();
		foreach ( array( 'fresh' => 215, 'recent' => 60 ) as $name => $age ) {
			$id   = 'e2e-reader-' . $name;
			$post = wp_insert_post( array( 'post_title' => 'E2E Reader', 'post_status' => 'publish', 'post_content' => '<!-- wp:gaffr/scoreboard {"homeName":"Tarrow Bay","awayName":"Lantern Falls"} /--><!-- wp:gaffr/liveblog {"liveblogId":"' . $id . '"} /-->' ) );
			gaffr_update_state( $post, $id, array( 'status' => 'live' ) );
			foreach ( array(
				array( '', '', '', '', 'Both teams are out, and the ground is as full as it has been all year.', 3000 ),
				array( '14', 'goal', 'home', 'Pellwick', 'A long sentence about a goal that nobody needs to read a second time.', 2000 ),
				array( '45+3', 'substitution', 'away', 'Vintner-Oakensley', 'Fresh legs.', 1000 ),
				array( '63', '', '', '', 'A sentence that has no kind at all, and is far too long for one line of a list.', $age ),
			) as list( $minute, $kind, $team, $player, $content, $ago ) ) {
				gaffr_save_entry( $post, $id, array( 'minute' => $minute, 'kind' => $kind, 'team' => $team, 'player' => $player, 'playerOff' => 'Hobley', 'content' => $content, 'pinned' => '' !== $minute, 'date' => time() - $ago ) );
			}
			$r[ $name ] = get_permalink( $post );
		}
		$post = wp_insert_post( array( 'post_title' => 'E2E Reader', 'post_status' => 'publish', 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"e2e-reader-ended"} /-->' ) );
		gaffr_save_entry( $post, 'e2e-reader-ended', array( 'content' => 'Over.', 'date' => time() - 60 ) );
		gaffr_update_state( $post, 'e2e-reader-ended', array( 'status' => 'ended' ) );
		$r['ended'] = get_permalink( $post );
	` );
	const readStatus = ( page ) =>
		page.locator( '.gaffr-scoreboard__status-text' ).innerText();

	const page = await openReader( urls.fresh, { viewport: PHONE } );
	await page.firstPoll;
	await settle();
	const polls = page.polls;
	check(
		'A new minute is on the scoreboard',
		( await readStatus( page ) ) === '63′',
		await readStatus( page )
	);
	await page.clock.runFor( 31000 );
	check(
		'It makes place for the status after four minutes, without a request',
		( await readStatus( page ) ) === 'Live' && page.polls === polls,
		await readStatus( page )
	);

	const lefts = await page
		.locator( '.gaffr-liveblog__feed' )
		.evaluate( ( feed ) =>
			Array.from(
				feed.querySelectorAll(
					'.gaffr-liveblog__minute, .gaffr-liveblog__text'
				),
				( element ) =>
					Math.round( element.getBoundingClientRect().left )
			)
		);
	check(
		'All entries start on one edge',
		new Set( lefts ).size === 1 && lefts.length === 8,
		lefts.join( ' ' )
	);
	const events = await page
		.locator( '.gaffr-liveblog__key-event' )
		.evaluateAll( ( items ) =>
			items.map( ( item ) => ( {
				height: Math.round( item.offsetHeight ),
				left: Math.round(
					item.children[ 1 ].getBoundingClientRect().left
				),
			} ) )
		);
	check(
		'Each key event has one line, all on one edge',
		events.length === 3 &&
			new Set( events.map( ( { height } ) => height ) ).size === 1 &&
			events[ 0 ].height < 40 &&
			new Set( events.map( ( { left } ) => left ) ).size === 1,
		JSON.stringify( events )
	);
	await page.context().close();

	for ( const hours of [ -3, 3 ] ) {
		const context = await newContext( { viewport: PHONE } );
		const other = await context.newPage();
		await other.clock.install( { time: Date.now() + hours * 3600000 } );
		await other.goto( urls.recent );
		await other
			.waitForResponse( ( response ) =>
				response.url().includes( '/updates' )
			)
			.catch( () => {} );
		await settle();
		await other.clock.runFor( 31000 );
		check(
			'The clock of a device that is ' +
				hours +
				' hours off does not matter',
			( await readStatus( other ) ) === '63′',
			await readStatus( other )
		);
		const updated = await other
			.locator( '.gaffr-liveblog__updated time' )
			.first()
			.textContent();
		check(
			'A wrong clock does not age the last update',
			! updated.includes( 'hour' ),
			updated
		);
		await other.goto( urls.ended );
		await settle();
		await other.clock.runFor( 31000 );
		const over = await other
			.locator( '.gaffr-liveblog__updated time' )
			.textContent();
		check(
			'A wrong clock does not age an ended live blog',
			! over.includes( 'hour' ),
			over
		);
		await context.close();
	}
	// The dot of a live match.
	for ( const [ reducedMotion, expected ] of [
		[ 'no-preference', 'gaffr-pulse' ],
		[ 'reduce', 'none' ],
	] ) {
		const context = await newContext( { reducedMotion } );
		const other = await context.newPage();
		await other.goto( urls.fresh );
		const animation = await other
			.locator( '.gaffr-scoreboard__dot' )
			.evaluate(
				( dot ) => window.getComputedStyle( dot ).animationName
			);
		check(
			'The dot of a live match, with motion set to ' + reducedMotion,
			animation === expected,
			animation
		);
		await context.close();
	}

	// An older entry without a minute shows its time, which is wider than any minute.
	const long = returns( `
		$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-editor', 'user_email' => 'gaffr-e2e-editor@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'editor' ) );
		$id   = 'e2e-reader-long';
		$post = wp_insert_post( array( 'post_title' => 'E2E Reader', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"' . $id . '","perPage":5} /-->' ) );
		gaffr_save_entry( $post, $id, array( 'content' => 'Before the start.', 'date' => strtotime( 'yesterday 23:37 UTC' ) ) );
		for ( $minute = 1; $minute <= 21; $minute++ ) {
			gaffr_save_entry( $post, $id, array( 'minute' => "9'", 'content' => 'Entry ' . $minute, 'date' => time() - 100 + $minute ) );
		}
		$r = array( 'user' => $user, 'post' => $post, 'url' => get_permalink( $post ) );
	` );
	const getLefts = ( root ) =>
		root
			.locator( '.gaffr-liveblog__feed .gaffr-liveblog__text' )
			.evaluateAll( ( texts ) => [
				...new Set(
					texts
						.filter( ( text ) => text.offsetParent )
						.map( ( text ) =>
							Math.round( text.getBoundingClientRect().left )
						)
				),
			] );
	const checkColumn = async ( where, root, button, last ) => {
		await root.getByText( 'Entry 21', { exact: true } ).waitFor();
		const before = await getLefts( root );
		const more = root.getByRole( 'button', { name: button } );
		while ( await more.isVisible() ) {
			await more.click();
		}
		await root.getByText( last ).waitFor();
		const after = await getLefts( root );
		check(
			'Older entries do not move the text ' + where,
			before.length === 1 && after.join() === before.join(),
			before.join( ' ' ) + ' then ' + after.join( ' ' )
		);
	};
	const reader = await ( await newContext() ).newPage();
	await reader.goto( long.url );
	await checkColumn(
		'for readers',
		reader.locator( 'body' ),
		'Load more',
		'Before the start.'
	);
	const editor = await openEditor( await logIn( long.user ), long.post );
	await checkColumn(
		'in the editor',
		editor.frameLocator( EDITOR ).locator( 'body' ),
		'Show Older Entries',
		'Before the start.'
	);
	await browser.close();
} );
