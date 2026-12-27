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
	browser,
	check,
	newContext,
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
	await browser.close();
} );
