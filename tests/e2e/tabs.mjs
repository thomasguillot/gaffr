#!/usr/bin/env node
/**
 * Checks a match page in tabs: what a reader sees and hears of a live blog and of scores in a
 * closed tab. It creates its own posts and user on a throwaway site, and deletes them. See
 * helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/tabs.mjs
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import {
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
const ID = 'e2e0matchtabs';
const SECOND = 'e2e0secondtabs';

const setUp = () =>
	returns( `
	$user  = wp_insert_user( array( 'user_login' => 'gaffr-e2e-editor', 'user_email' => 'gaffr-e2e-editor@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'editor' ) );
	$teams = array();
	foreach ( array( 'alder', 'birch', 'cedar', 'dogwood' ) as $id ) {
		$teams[] = array( 'id' => $id, 'name' => ucfirst( $id ) );
	}
	$c     = wp_insert_post( array( 'post_type' => 'gaffr_competition', 'post_status' => 'publish', 'post_title' => 'E2E League', 'post_content' => wp_slash( get_comment_delimited_block_content( 'gaffr/competition', array( 'teams' => $teams ), '' ) ) ) );
	$other = gaffr_create_match( $c, array( 'home' => 'cedar', 'away' => 'dogwood', 'kickoff' => time() - 600 ) );
	gaffr_update_match( $c, $other['id'], array( 'status' => 'live' ) );
	$get  = static fn( $name ) => WP_Block_Patterns_Registry::get_instance()->get_registered( 'gaffr/' . $name )['content'];
	$link = get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => '${ ID }', 'competition' => $c, 'homeTeam' => 'alder', 'awayTeam' => 'birch', 'interval' => 30 ), '' );
	$make = static fn( $title, $name ) => wp_insert_post( array( 'post_title' => 'E2E ' . $title, 'post_status' => 'publish', 'post_content' => wp_slash( str_replace( '<!-- wp:gaffr/liveblog /-->', $link, $get( $name ) ) ) ) );
	$post = $make( 'tabs', 'live-match-tabs' );
	gaffr_update_state( $post, '${ ID }', array( 'status' => 'live' ) );
	$content = get_post( $post )->post_content;
	$insert  = static fn( $title, $content ) => get_permalink( wp_insert_post( array( 'post_title' => 'E2E ' . $title, 'post_status' => 'publish', 'post_content' => wp_slash( $content ) ) ) );
	$second  = str_replace( $link, get_comment_delimited_block_content( 'gaffr/liveblog', array( 'liveblogId' => '${ SECOND }', 'interval' => 30 ), '' ), $content );
	$two     = $insert( 'two tabs', $content . $second );
	gaffr_update_state( url_to_postid( $two ), '${ SECOND }', array( 'status' => 'live' ) );
	$bare    = $insert( 'tabs without a live blog', str_replace( array( $link, '<!-- wp:gaffr/live-scores /-->' ), array( '', get_comment_delimited_block_content( 'gaffr/live-scores', array( 'competition' => $c ), '' ) ), $content ) );
	$ids = array();
	for ( $minute = 1; $minute <= 14; $minute++ ) {
		$ids[] = gaffr_save_entry( $post, '${ ID }', array( 'minute' => (string) $minute, 'content' => 'Entry ' . $minute, 'date' => time() - 1000 + 10 * $minute ) )['id'];
	}
	$r = array( 'user' => $user, 'competition' => $c, 'other' => $other['id'], 'post' => $post, 'url' => get_permalink( $post ), 'entries' => $ids, 'two' => $two, 'twoId' => url_to_postid( $two ), 'bare' => $bare, 'patterns' => array( $get( 'live-match' ), $get( 'live-match-tabs' ) ) );
` );

const publish = ( { post }, data, id = ID ) =>
	returns(
		`$r = gaffr_save_entry( ${ post }, '${ id }', json_decode( '${ JSON.stringify(
			data
		) }', true ) );`
	);
const scoreElsewhere = ( { competition, other }, by = 1 ) =>
	php(
		`gaffr_update_match( ${ competition }, ${ other }, array( 'add' => array( 'home' => array( 'score' => ${ by } ) ) ) ); echo '@@1';`
	);

async function openPage( url, options = {} ) {
	const context = await newContext( {
		viewport: { width: 390, height: 844 },
		...options,
	} );
	const page = await context.newPage();
	page.problems = [];
	page.on( 'pageerror', ( { message } ) => page.problems.push( message ) );
	await page.clock.install();
	// The clock of the test has no navigation timing, and the Tabs block does not start without.
	await page.addInitScript( () => {
		window.performance.getEntriesByType = () => [
			{ domContentLoadedEventStart: 1 },
		];
	} );
	await page.goto( url );
	await settle();
	await page.evaluate( () => {
		window.heard = [];
		const announcer = document.getElementById( 'gaffr-announcer' );
		new window.MutationObserver( () => {
			if ( announcer.textContent ) {
				window.heard.push( announcer.textContent );
			}
		} ).observe( announcer, { childList: true } );
	} );
	return page;
}

/**
 * Let time go by until something is there.
 *
 * How long a page waits depends on how long the last answer took, and on the clock of the test
 * a fast answer can take many seconds. So no fixed time is enough.
 *
 * @param {Object}   page   Page.
 * @param {Function} isDone Whether it is there.
 */
async function passUntil( page, isDone ) {
	for (
		let elapsed = 0;
		elapsed < 600 && ! ( await isDone() );
		elapsed += 5
	) {
		await page.clock.runFor( 5000 );
		await new Promise( ( resolve ) => setTimeout( resolve, 150 ) );
	}
	// An announcement comes a moment after the news.
	await page.clock.runFor( 1000 );
	await settle();
}

const open = ( page, name ) =>
	page.getByRole( 'tab', { name: new RegExp( '^' + name ) } ).click();
const getTabs = ( page ) =>
	page.evaluate( () =>
		Array.from( document.querySelectorAll( '[role="tab"]' ), ( tab ) => {
			const count = tab.querySelector( '.gaffr-tabs__count' );
			return (
				tab.firstChild.textContent +
				( count && ! ( 'off' in count.dataset )
					? ' ' + count.firstChild.textContent
					: '' )
			);
		} ).join( ', ' )
	);
const passUntilTabs = ( page, expected ) =>
	passUntil( page, async () => expected.test( await getTabs( page ) ) );
const getPlaces = ( page ) =>
	page.evaluate( () =>
		JSON.stringify(
			[
				...document.querySelectorAll(
					'[role="tab"], [role="tablist"]'
				),
			].map( ( element ) => {
				const { x, y, width, height } = element.getBoundingClientRect();
				return [ x, y + window.scrollY, width, height ];
			} )
		)
	);
const getHeard = ( page ) =>
	page.evaluate( () => window.heard.splice( 0 ).join( ' | ' ) );

async function checkPatterns( { user, post, patterns } ) {
	const page = await openEditor( await logIn( user ), post );
	const results = await page.evaluate( ( contents ) => {
		const { parse, serialize } = window.wp.blocks;
		const isValid = ( block ) =>
			block.isValid &&
			block.name !== 'core/missing' &&
			block.innerBlocks.every( isValid );
		const plain = ( text ) => text.replace( /\s+/g, '' );
		return contents.map(
			( content ) =>
				parse( content ).every( isValid ) &&
				plain( serialize( parse( content ) ) ) === plain( content )
		);
	}, patterns );
	check( 'the patterns are valid', results.every( Boolean ), results.join() );
	check(
		'the Tabs block has no anchor, because of its arrow keys',
		! /<!-- wp:tabs [^>]*"anchor"/.test( patterns[ 1 ] )
	);
	check(
		'no errors in the editor',
		page.problems.length === 0,
		page.problems.join( ' ' )
	);
}

async function checkOtherPages( ids ) {
	const two = await openPage( ids.two );
	const lists = two.getByRole( 'tablist' );
	for ( const index of [ 0, 1 ] ) {
		await lists.nth( index ).getByRole( 'tab', { name: 'Stats' } ).click();
	}
	publish( { post: ids.twoId }, { content: 'Second' }, SECOND );
	await passUntilTabs( two, /Live \d/ );
	check(
		'of two Tabs blocks, the one with the news gets the number',
		( await getTabs( two ) ).startsWith(
			'Live, Stats, Lineups, Table, Scores, Live 1, Stats'
		),
		await getTabs( two )
	);

	const bare = await openPage( ids.bare );
	check(
		'a tab that nobody has filled says so',
		( await bare.locator( '#lineups' ).textContent() ).trim() ===
			'The lineups are not out yet.'
	);
	await open( bare, 'Table' );
	const before = await getPlaces( bare );
	scoreElsewhere( ids );
	await passUntilTabs( bare, /Scores \d/ );
	check(
		'the numbers have their style without a live blog on the page',
		( await getTabs( bare ) ).endsWith( 'Scores 1' ) &&
			( await getPlaces( bare ) ) === before &&
			( await bare
				.locator( '.gaffr-tabs__count' )
				.evaluate(
					( count ) => window.getComputedStyle( count ).inlineSize
				) ) === '0px',
		await getTabs( bare )
	);

	const look = () =>
		bare.evaluate( () =>
			Array.from(
				document.querySelectorAll( '.gaffr-tabs [role="tab"]' ),
				( tab ) => {
					const style = window.getComputedStyle( tab );
					return [
						'backgroundColor',
						'color',
						'borderTopWidth',
						'borderRadius',
						'padding',
						'fontSize',
						'fontWeight',
						'textTransform',
					].map( ( name ) => style[ name ] );
				}
			).join( ' ' )
		);
	const plain = await look();
	// As classic themes do it.
	await bare.addStyleTag( {
		content: `
			button { background: red; border: 3px solid; border-radius: 9px; font-size: 30px; font-weight: 900; padding: 20px 40px; text-transform: uppercase; }
			button:not(:hover):not(:active):not(.has-background) { background-color: red; }
			.has-background button:not(:hover):not(:active):not(.has-background) { background-color: red; }
			.has-background button:not(:hover):not(:active):not(.has-text-color) { color: red; }`,
	} );
	await bare.evaluate( () =>
		document
			.querySelector( '.gaffr-tabs' )
			.parentElement.classList.add( 'has-background' )
	);
	check(
		'tabs do not look like the buttons of the theme',
		( await look() ) === plain,
		await look()
	);
}

await run( async () => {
	const ids = setUp();
	await checkPatterns( ids );

	const pages = [];
	for ( const width of [ 320, 390, 1440 ] ) {
		pages.push(
			await openPage( ids.url, { viewport: { width, height: 844 } } )
		);
	}
	const page = pages[ 1 ];
	check( 'the first tab is open', await page.locator( '#live' ).isVisible() );
	await page.getByRole( 'tab', { name: 'Live' } ).focus();
	await page.keyboard.press( 'ArrowRight' );
	await page.keyboard.press( 'ArrowRight' );
	check(
		'arrow keys go from tab to tab',
		await page
			.getByRole( 'tab', { name: 'Lineups' } )
			.evaluate( ( tab ) => tab.matches( ':focus' ) )
	);
	for ( const other of pages ) {
		await open( other, 'Table' );
		await other.evaluate( () => window.scrollTo( 0, 500 ) );
	}
	check(
		'the dot of a team stays with the last word of a long name',
		await pages[ 0 ].evaluate( () => {
			const row = [
				...document.querySelectorAll( '.gaffr-standings__row' ),
			].find( ( { textContent } ) => textContent.includes( 'Cedar' ) );
			const name = row.querySelector( '.gaffr-standings__name' );
			const dot = row.querySelector( '.gaffr-standings__playing' );
			const root = row.closest( '.wp-block-gaffr-standings' );
			const text = name.textContent;
			name.textContent = 'Cedar Athletic Union';
			let isWithIt = true;
			for ( let width = 200; width <= 360; width++ ) {
				root.style.inlineSize = width + 'px';
				const lines = [ ...name.getClientRects() ];
				isWithIt &&=
					Math.abs(
						lines.at( -1 ).top - dot.getBoundingClientRect().top
					) < 4;
			}
			root.style.inlineSize = '';
			name.textContent = text;
			return isWithIt;
		} )
	);
	const places = await Promise.all( pages.map( getPlaces ) );
	check(
		'the tabs are in one row, also at 390 pixels',
		places
			.slice( 1 )
			.every(
				( place ) =>
					new Set( JSON.parse( place ).map( ( [ , y ] ) => y ) )
						.size === 1
			),
		places[ 1 ]
	);

	await page.addStyleTag( {
		content:
			'.wp-block-gaffr-liveblog { --gaffr-accent: rgb(10, 107, 61) }',
	} );
	const goal = publish( ids, {
		kind: 'goal',
		team: 'home',
		minute: '15',
		content: 'Goal',
	} );
	scoreElsewhere( ids );
	for ( const other of pages ) {
		await passUntilTabs( other, /Live \d.*Scores \d/ );
		check(
			'the tabs say what is new',
			( await getTabs( other ) ) ===
				'Live 1, Stats, Lineups, Table, Scores 1',
			await getTabs( other )
		);
		const heard = await getHeard( other );
		check(
			'goals are heard in another tab, in one message',
			/Alder 1, Birch 0\./.test( heard ) &&
				/Cedar 1, Dogwood 0\./.test( heard ) &&
				! heard.includes( ' | ' ),
			heard
		);
	}
	check(
		'no tab moves for a number',
		JSON.stringify( places ) ===
			JSON.stringify( await Promise.all( pages.map( getPlaces ) ) )
	);
	check(
		'a screen reader hears the number after the name',
		( await page.getByRole( 'tab', { name: 'Live , 1 new' } ).count() ) +
			( await page.getByRole( 'tab', { name: 'Live, 1 new' } ).count() ) >
			0
	);

	check(
		'the number has the accent color of the block',
		( await page
			.locator( '#tab__live .gaffr-tabs__count' )
			.evaluate(
				( count ) => window.getComputedStyle( count ).color
			) ) === 'rgb(10, 107, 61)'
	);
	await open( page, 'Live' );
	await page.waitForTimeout( 100 );
	const isMarked = await page.evaluate(
		( id ) =>
			document
				.getElementById( 'gaffr-entry-' + id )
				?.classList.contains( 'is-new' ),
		goal.id
	);
	check( 'a new entry is marked when its tab opens', isMarked );
	check(
		'it waits behind no button',
		! ( await page.locator( '.gaffr-liveblog__new' ).isVisible() )
	);
	check(
		'the number goes when the tab opens, and only there',
		( await getTabs( page ) ) === 'Live, Stats, Lineups, Table, Scores 1',
		await getTabs( page )
	);
	scoreElsewhere( ids, -1 );
	await passUntilTabs( page, /Scores$/ );
	check(
		'a goal that is taken back is nothing new',
		( await getTabs( page ) ) === 'Live, Stats, Lineups, Table, Scores',
		await getTabs( page )
	);
	const seen = pages[ 2 ];
	await open( seen, 'Scores' );
	scoreElsewhere( ids, 2 );
	await passUntil( seen, async () =>
		/Cedar\s*2/.test( await seen.locator( '#scores' ).textContent() )
	);
	check(
		'scores in the open tab are there, and not counted',
		/Cedar\s*2/.test( await seen.locator( '#scores' ).textContent() ) &&
			( await getTabs( seen ) ).endsWith( 'Scores' ),
		await getTabs( seen )
	);

	await open( page, 'Stats' );
	for ( let minute = 20; minute < 30; minute++ ) {
		publish( ids, { minute: String( minute ), content: 'More' } );
	}
	await passUntilTabs( page, /Live 9\+/ );
	check(
		'more than nine are 9+',
		( await getTabs( page ) ).startsWith( 'Live 9+' ) &&
			( await getPlaces( page ) ) === places[ 1 ],
		await getTabs( page )
	);

	await checkOtherPages( ids );

	const [ first ] = ids.entries;
	await page.evaluate( ( id ) => {
		window.location.hash = 'gaffr-entry-' + id;
	}, first );
	await page.waitForTimeout( 400 );
	const isShown = ( target ) =>
		target.locator( '#gaffr-entry-' + first ).isVisible();
	check(
		'a link to an old entry opens its tab and shows it',
		await isShown( page )
	);
	const direct = await openPage( ids.url + '#gaffr-entry-' + first );
	check( 'so does one from elsewhere', await isShown( direct ) );

	const table = await openPage( ids.url + '#table' );
	check(
		'a link to a tab opens it',
		await table.locator( '#table' ).isVisible()
	);
	check(
		'the first tab is closed then',
		! ( await table.locator( '#live' ).isVisible() )
	);
	await direct.emulateMedia( { media: 'print' } );
	check(
		'all panels are printed',
		( await direct.evaluate(
			() =>
				Array.from(
					document.querySelectorAll( '.wp-block-tab-panel' ),
					( panel ) => window.getComputedStyle( panel )
				).filter(
					( { display, contentVisibility } ) =>
						display === 'block' && contentVisibility === 'visible'
				).length
		) ) === 5 && ! ( await direct.getByRole( 'tablist' ).isVisible() )
	);
	await direct.emulateMedia( { media: 'screen' } );
	await direct.evaluate( AXE );
	const violations = await direct.evaluate( () =>
		window.axe
			.run( '.gaffr-tabs', {
				runOnly: [ 'wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa' ],
			} )
			.then( ( result ) =>
				result.violations.map(
					( { id, nodes } ) => id + ' ' + nodes[ 0 ].html
				)
			)
	);
	check( 'no problems for axe', violations.length === 0, violations.join() );
	check(
		'no page scrolls sideways',
		(
			await Promise.all(
				pages.map( ( other ) =>
					other.evaluate(
						() =>
							document.documentElement.scrollWidth <=
							window.innerWidth
					)
				)
			)
		).every( Boolean )
	);
	const problems = [ ...pages, direct ].flatMap(
		( other ) => other.problems
	);
	check( 'no errors', problems.length === 0, problems.join( ' ' ) );
} );
