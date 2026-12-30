#!/usr/bin/env node
/**
 * Checks every block in the layouts of WordPress, in a synced pattern, and when it
 * is edited, undone, autosaved and locked, on a throwaway site with the plugin
 * active. It creates its own posts and user, and deletes them. See helpers.mjs for
 * the settings.
 *
 * Usage: node tests/e2e/blocks.mjs
 */

import { FILLED, LIVEBLOG } from './content.mjs';
import {
	EDITOR,
	check,
	logIn,
	newContext,
	openEditor,
	returns,
	run,
	settle,
} from './helpers.mjs';

const NAMES = Object.keys( FILLED );
const MIN_WIDTH = 120;

const setup = () =>
	returns( `
	$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-editor', 'user_email' => 'gaffr-e2e-editor@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'editor' ) );
	$make = static function ( $title, $content, $type = 'post' ) use ( $user ) { return wp_insert_post( array( 'post_title' => 'E2E ' . $title, 'post_type' => $type, 'post_status' => 'publish', 'post_author' => $user, 'post_content' => $content ) ); };
	$post = $make( 'blocks', '<!-- wp:paragraph --><p>Text</p><!-- /wp:paragraph -->' );
	gaffr_save_entry( $post, '${ LIVEBLOG }', array( 'content' => 'An entry', 'pinned' => true ) );
	$pattern = $make( 'pattern', '<!-- wp:gaffr/liveblog {"liveblogId":"e2e-pattern-0001"} /-->', 'wp_block' );
	$usage   = $make( 'usage', '<!-- wp:block {"ref":' . $pattern . '} /-->' );
	gaffr_save_entry( $usage, 'e2e-pattern-0001', array( 'content' => 'Kept entry' ) );
	$lineup = '<!-- wp:gaffr/lineup {"players":[{"name":"Abvell"}]} /-->';
	$match  = $make( 'match', '<!-- wp:gaffr/scoreboard /--><!-- wp:gaffr/scoreboard /--><!-- wp:gaffr/liveblog {"liveblogId":"e2e-loader-0001"} /--><!-- wp:gaffr/timeline /-->' . $lineup . $lineup );
	gaffr_save_entry( $match, 'e2e-loader-0001', array( 'kind' => 'goal', 'team' => 'home', 'player' => 'Abvell', 'minute' => '5', 'pinned' => true ) );
	$r = array( 'user' => $user, 'post' => $post, 'url' => get_permalink( $post ), 'pattern' => $pattern, 'usage' => $usage, 'match' => $match );
	` );

const flex = ( layout ) => [
	'core/group',
	{ layout: { type: 'flex', ...layout } },
];
const ROW = flex( { flexWrap: 'nowrap' } );
const STACK = flex( { orientation: 'vertical' } );
const COLUMN = [ 'core/columns', {}, [ 'core/column', {} ] ];
// Wrappers from the outside in.
const LAYOUTS = {
	Row: [ ROW ],
	'wrapping Row': [ flex( { flexWrap: 'wrap', justifyContent: 'center' } ) ],
	Stack: [ STACK ],
	'centered Stack': [
		flex( { orientation: 'vertical', justifyContent: 'center' } ),
	],
	Grid: [
		[
			'core/group',
			{ layout: { type: 'grid', minimumColumnWidth: '12rem' } },
		],
	],
	Columns: [ COLUMN ],
	'Row in a Stack': [ STACK, ROW ],
	'Stack in a Row in a column': [ COLUMN, ROW, STACK ],
	'Group in a Row': [ ROW, [ 'core/group', {} ] ],
	'Columns in a Row': [ ROW, COLUMN ],
};

// Replaces the content with one group for each block, which holds it twice.
const showInLayout = ( page, wrappers ) =>
	page.evaluate(
		( [ blocks, layers ] ) => {
			const { createBlock } = window.wp.blocks;
			const create = ( [ name, attributes, inner = [] ] ) =>
				createBlock( 'gaffr/' + name, attributes, inner.map( create ) );
			const wrap = ( content ) =>
				layers.reduceRight( ( inner, [ name, attributes, child ] ) => {
					const list = Array.isArray( inner ) ? inner : [ inner ];
					return createBlock(
						name,
						attributes,
						child
							? list.map( ( block ) =>
									createBlock( child[ 0 ], child[ 1 ], [
										block,
									] )
								)
							: list
					);
				}, content );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.resetBlocks(
					blocks.map( ( block ) =>
						wrap(
							block[ 0 ] === 'liveblog'
								? [ create( block ) ]
								: [ create( block ), create( block ) ]
						)
					)
				);
		},
		[ NAMES.map( ( name ) => [ name, ...FILLED[ name ] ] ), wrappers ]
	);

const savePost = ( page ) =>
	page.evaluate( () => window.wp.data.dispatch( 'core/editor' ).savePost() );

const findNarrow = ( root ) =>
	root.locator( 'body' ).evaluate(
		( body, [ names, min ] ) =>
			names.flatMap( ( name ) => {
				const widths = Array.from(
					body.querySelectorAll( '.wp-block-gaffr-' + name ),
					( block ) =>
						Math.round( block.getBoundingClientRect().width )
				);
				return widths.length && Math.min( ...widths ) >= min
					? []
					: name + ' ' + widths.join( '/' );
			} ),
		[ NAMES, MIN_WIDTH ]
	);

async function checkLayouts( context, { post, url } ) {
	const page = await openEditor( context, post );
	const reader = await ( await newContext() ).newPage();
	for ( const [ name, wrappers ] of Object.entries( LAYOUTS ) ) {
		await showInLayout( page, wrappers );
		await settle();
		const edited = await findNarrow( page.frameLocator( EDITOR ) );
		await savePost( page );
		await reader.goto( url );
		const shown = await findNarrow( reader );
		check(
			'Every block has a width in: ' + name,
			! edited.length && ! shown.length,
			[ ...edited.map( ( item ) => 'editor: ' + item ), ...shown ].join()
		);
	}
	await page.close();
}

// The tabs of the pattern have no block of ours around them, so they need a width of their own.
async function checkTabs( context, { post, url } ) {
	const page = await openEditor( context, post );
	const reader = await ( await newContext() ).newPage();
	const getWidth = ( root ) =>
		root
			.locator( '.gaffr-tabs' )
			.evaluate( ( tabs ) =>
				Math.round( tabs.getBoundingClientRect().width )
			);
	for ( const name of [ 'Stack', 'centered Stack' ] ) {
		await page.evaluate( async ( [ [ , attributes ] ] ) => {
			const { createBlock, parse } = window.wp.blocks;
			const patterns = await window.wp.data
				.resolveSelect( 'core' )
				.getBlockPatterns();
			const { content } = patterns.find(
				( pattern ) => pattern.name === 'gaffr/live-match-tabs'
			);
			window.wp.data
				.dispatch( 'core/block-editor' )
				.resetBlocks( [
					createBlock( 'core/group', attributes, parse( content ) ),
				] );
		}, LAYOUTS[ name ] );
		await settle();
		const edited = await getWidth( page.frameLocator( EDITOR ) );
		await savePost( page );
		await reader.goto( url );
		const shown = await getWidth( reader );
		check(
			'The tabs of the pattern have a width in: ' + name,
			edited >= MIN_WIDTH && shown >= MIN_WIDTH,
			'editor ' + edited + ', reader ' + shown
		);
	}
	await page.close();
}

// The menu of a header holds the overlay, so what is in it is inside the header too.
async function checkMenu() {
	const url = returns( `
	$part = wp_insert_post( array( 'post_type' => 'wp_template_part', 'post_status' => 'publish', 'post_name' => 'e2e-menu', 'post_title' => 'E2E menu', 'post_content' => '<!-- wp:gaffr/scoreboard {"homeName":"Alder","awayName":"Birch"} /-->' ) );
	wp_set_object_terms( $part, get_stylesheet(), 'wp_theme' );
	wp_set_object_terms( $part, 'navigation-overlay', 'wp_template_part_area' );
	$r = get_permalink( wp_insert_post( array( 'post_title' => 'E2E menu', 'post_status' => 'publish', 'post_content' => '<!-- wp:group {"layout":{"type":"flex","flexWrap":"nowrap"}} --><div class="wp-block-group"><!-- wp:group {"className":"e2e-tools","layout":{"type":"flex"}} --><div class="wp-block-group e2e-tools"><!-- wp:navigation {"overlayMenu":"always","overlay":"e2e-menu"} --><!-- wp:home-link /--><!-- /wp:navigation --></div><!-- /wp:group --></div><!-- /wp:group -->' ) ) );
	` );
	const reader = await ( await newContext() ).newPage();
	await reader.goto( url );
	const tools = await reader
		.locator( '.e2e-tools' )
		.evaluate( ( group ) => ( {
			blocks: group.querySelectorAll( '.wp-block-gaffr-scoreboard' )
				.length,
			width: Math.round( group.getBoundingClientRect().width ),
		} ) );
	check(
		'A group around the menu button stays as wide as the button',
		tools.blocks === 1 && tools.width < MIN_WIDTH,
		JSON.stringify( tools )
	);
	await reader.close();
}

async function checkPattern( context, { pattern, usage } ) {
	const page = await openEditor( context, usage );
	const block = page
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-liveblog' );
	const text = block.getByRole( 'textbox', { name: 'Entry text' } );
	await block.getByText( 'Kept entry' ).waitFor();
	check(
		'A live blog in a synced pattern says how to publish, and has no form',
		( await block.getByText( 'choose Detach' ).count() ) === 1 &&
			! ( await block.locator( '.gaffr-entry-form' ).count() )
	);
	await page.evaluate( () => {
		const { select, dispatch } = window.wp.data;
		const [ id ] = select( 'core/block-editor' ).getBlockOrder();
		dispatch( 'core/block-editor' ).selectBlock( id );
	} );
	await page
		.getByRole( 'toolbar', { name: 'Block tools' } )
		.getByRole( 'button', { name: 'Options' } )
		.click();
	await page.getByRole( 'menuitem', { name: 'Detach' } ).click();
	await page
		.getByRole( 'dialog', { name: 'Detach pattern?' } )
		.getByRole( 'button', { name: 'Detach' } )
		.click();
	await text.click();
	await page.keyboard.type( 'Published after detaching' );
	await page.keyboard.press( 'ControlOrMeta+Enter' );
	await block
		.locator( '.gaffr-liveblog__feed' )
		.getByText( 'Published after detaching' )
		.waitFor();
	check(
		'Once detached, it has its entries and takes new ones',
		await block
			.getByText( 'Kept entry' )
			.waitFor()
			.then( () => true )
	);
	await page.close();
	const source = await openEditor( context, pattern );
	check(
		'The pattern itself says the same',
		await source
			.frameLocator( EDITOR )
			.getByText( 'detach the pattern to publish' )
			.waitFor()
			.then( () => true )
	);
	await source.close();
}

async function checkRequests( context, { match } ) {
	const requests = [];
	context.on( 'request', ( request ) => {
		if (
			decodeURIComponent( request.url() ).includes( 'e2e-loader-0001' )
		) {
			requests.push( request.url() );
		}
	} );
	const page = await openEditor( context, match );
	const board = page
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-scoreboard' );
	await board.first().getByText( 'Abvell 5' ).waitFor();
	await settle();
	// WordPress can mount the canvas twice, and then all of them ask again.
	const count = ( part ) =>
		requests.filter( ( request ) => request.includes( part ) ).length;
	check(
		'Two scoreboards and two lineups share the requests for a live blog',
		count( 'counted=1' ) === count( 'pinned=1' ),
		count( 'counted=1' ) + ' next to ' + count( 'pinned=1' )
	);
	await board
		.first()
		.getByRole( 'textbox', { name: 'Home score', exact: true } )
		.click();
	await page.keyboard.press( 'ControlOrMeta+a' );
	await page.keyboard.type( '4' );
	await page.keyboard.press( 'ControlOrMeta+Enter' );
	check(
		'A score set in one scoreboard shows in the other',
		await board
			.nth( 1 )
			.getByRole( 'textbox', { name: 'Home score', exact: true } )
			.filter( { hasText: '4' } )
			.waitFor( { timeout: 5000 } )
			.then(
				() => true,
				() => false
			)
	);
	await page.close();
}

const readPost = ( page ) =>
	page.evaluate( () => {
		const editor = window.wp.data.select( 'core/editor' );
		return {
			isDirty: editor.isEditedPostDirty(),
			hasUndo: editor.hasEditorUndo(),
			content: editor.getEditedPostContent(),
		};
	} );
const act = ( page, action ) =>
	page.evaluate(
		( name ) => window.wp.data.dispatch( 'core/editor' )[ name ](),
		action
	);

// Types into every field, takes it back and does it again.
async function findBrokenFields( page, original ) {
	const broken = [];
	const canvas = page.frameLocator( EDITOR );
	const waitForContent = ( content, isSame = true ) =>
		page
			.waitForFunction(
				( [ expected, isEqual ] ) =>
					( window.wp.data
						.select( 'core/editor' )
						.getEditedPostContent() ===
						expected ) ===
					isEqual,
				[ content, isSame ],
				{ timeout: 3000 }
			)
			.then(
				() => true,
				() => false
			);
	for ( const name of NAMES.filter( ( item ) => item !== 'liveblog' ) ) {
		const fields = canvas.locator(
			'.wp-block-gaffr-' + name + ' [contenteditable="true"]'
		);
		const count = await fields.count();
		if ( ! count ) {
			broken.push( name + ' has no fields' );
		}
		for ( let index = 0; index < count; index++ ) {
			const field = fields.nth( index );
			await field.focus();
			await page.keyboard.press( 'End' );
			await page.keyboard.type( 'z' );
			const isTyped = await waitForContent( original, false );
			const { content } = await readPost( page );
			await act( page, 'undo' );
			const isUndone = await waitForContent( original );
			await act( page, 'redo' );
			const isRedone = await waitForContent( content );
			await act( page, 'undo' );
			if (
				! isTyped ||
				! isUndone ||
				! isRedone ||
				! ( await waitForContent( original ) )
			) {
				broken.push(
					name + ': ' + ( await field.getAttribute( 'aria-label' ) )
				);
				return broken;
			}
		}
	}
	return broken;
}

async function checkEditing( context, { user, post }, isLocked ) {
	const state = isLocked ? ' in a content-only group' : '';
	let page = await openEditor( context, post );
	await showInLayout( page, [
		[ 'core/group', isLocked ? { templateLock: 'contentOnly' } : {} ],
	] );
	await savePost( page );
	await page.close();
	page = await openEditor( context, post );
	const canvas = page.frameLocator( EDITOR );
	await canvas.getByText( 'An entry' ).waitFor();
	await settle();
	const opened = await readPost( page );
	check(
		'Opening every block changes nothing' + state,
		! opened.isDirty &&
			! opened.hasUndo &&
			opened.content ===
				returns( '$r = get_post( ' + post + ' )->post_content;' )
	);
	const broken = await findBrokenFields( page, opened.content );
	check(
		'Every field takes text, undo and redo' + state,
		! broken.length,
		broken.join()
	);
	await canvas
		.locator( '.gaffr-entry-form' )
		.getByRole( 'textbox', { name: 'Entry text' } )
		.click();
	await page.keyboard.type( 'A draft' );
	check(
		'The live blog takes an entry' + state,
		( await canvas.locator( '.gaffr-entry-form' ).innerText() ).includes(
			'A draft'
		) && ! ( await readPost( page ) ).isDirty
	);
	if ( isLocked ) {
		await canvas
			.locator( '.wp-block-gaffr-lineup [data-gaffr-field="name"]' )
			.first()
			.click();
		const names = await page
			.getByRole( 'toolbar', { name: 'Block tools' } )
			.getByRole( 'button' )
			.evaluateAll( ( buttons ) =>
				buttons.map( ( button ) => button.ariaLabel )
			);
		check(
			'A locked lineup still takes a captain, goals, cards and notes, but no moves',
			[ 'Captain', 'Goals, cards, and substitutions', 'Add note' ].every(
				( name ) => names.includes( name )
			) &&
				! [ 'Swap with next player', 'Change formation' ].some(
					( name ) => names.includes( name )
				),
			names.join()
		);
	} else {
		await canvas
			.locator( '.wp-block-gaffr-player-card [contenteditable="true"]' )
			.first()
			.click();
		await page.keyboard.type( 'Autosaved' );
		const { content } = await readPost( page );
		await act( page, 'autosave' );
		const [ autosaved, published ] = returns(
			'$r = array( wp_get_post_autosave( ' +
				post +
				', ' +
				user +
				' )->post_content, get_post( ' +
				post +
				' )->post_content );'
		);
		check(
			'An autosave keeps every block, and leaves the post as it was',
			autosaved === content && published === opened.content
		);
	}
	check(
		'No warnings or errors in the console' + state,
		! page.problems.length,
		[ ...new Set( page.problems ) ].join( ' | ' )
	);
	await page.close();
}

// Pastes text in the field that has the focus.
const paste = ( field, text ) =>
	field.evaluate( ( element, content ) => {
		const { DataTransfer, ClipboardEvent } =
			element.ownerDocument.defaultView;
		const clipboardData = new DataTransfer();
		clipboardData.setData( 'text/plain', content );
		element.focus();
		element.dispatchEvent(
			new ClipboardEvent( 'paste', {
				clipboardData,
				bubbles: true,
				cancelable: true,
			} )
		);
	}, text );

async function checkTyping( context, { post } ) {
	const page = await openEditor( context, post );
	const canvas = page.frameLocator( EDITOR );
	await showInLayout( page, [ [ 'core/group', {} ] ] );
	const getOrder = ( root ) =>
		root.evaluate( ( element ) => {
			const { activeElement } = element.ownerDocument;
			return element.contains( activeElement )
				? activeElement.ariaLabel || activeElement.tagName
				: 'outside';
		} );
	const orders = {
		'match-stats':
			'Home team,Away team,Home value,Stat,Away value,Home value,Stat,Away value',
		timeline: 'Home team,Away team,Minute,What happened,Minute',
		'player-card': 'Number,Player name,Position,Team',
		'form-guide': 'Team,Block: Result,Block: Result',
	};
	for ( const [ name, expected ] of Object.entries( orders ) ) {
		const root = canvas.locator( '.wp-block-gaffr-' + name ).first();
		await root.locator( '[contenteditable="true"]' ).first().focus();
		const forward = [ await getOrder( root ) ];
		while ( forward.length < expected.split( ',' ).length ) {
			await page.keyboard.press( 'Tab' );
			forward.push( await getOrder( root ) );
		}
		const found = forward.join().replace( /(Block: Result)[^,]*/g, '$1' );
		for ( let index = 1; index < forward.length; index++ ) {
			await page.keyboard.press( 'Shift+Tab' );
		}
		const back = await getOrder( root );
		check(
			'Tab goes from field to field and back in: ' + name,
			found === expected && back === forward[ 0 ],
			found + ', back to ' + back
		);
	}

	const lineup = canvas.locator( '.wp-block-gaffr-lineup' ).first();
	const names = lineup.locator( '[data-gaffr-field="name"]' );
	await paste(
		names.nth( 1 ),
		'7 Pip Stone\n8 Al Grey\n9 Bo Reed\n10 Cal Wood'
	);
	await settle();
	check(
		'A pasted team sheet fills the lineup and goes on with the bench',
		( await names.allInnerTexts() ).join() ===
			'Abvell,Pip Stone,Al Grey,Bo Reed,Cal Wood,Birch',
		( await names.allInnerTexts() ).join()
	);
	await act( page, 'undo' );
	check(
		'One undo takes it back',
		( await names.nth( 1 ).innerText() ) === 'Birch'
	);

	const table = canvas.locator( '.wp-block-gaffr-standings' ).first();
	await paste(
		table.getByText( 'Home Side' ).first(),
		'Team\tP\tW\tD\tL\tGF\tGA\tPts\nPort Ellory\t18\t12\t4\t2\t38\t15\t40'
	);
	await settle();
	// Themes have text of other sizes, and a table hides the columns that have no room.
	const readRow = () =>
		table
			.locator( 'tbody tr' )
			.first()
			.evaluate( ( row ) =>
				[ 'for', 'against', 'points' ].map( ( name ) =>
					row
						.querySelector( '.gaffr-standings__' + name )
						?.textContent.trim()
				)
			);
	const cells = await readRow();
	check(
		'A pasted table has its goals in two columns',
		cells.join() === '38,15,40',
		cells.join()
	);
	await paste(
		table.getByText( 'Port Ellory' ).first(),
		'Port Ellory\t1\t9'
	);
	check(
		'A table that does not say what it has changes nothing, and the editor says so',
		( await page
			.locator( '.components-snackbar', {
				hasText: 'Nothing was pasted',
			} )
			.waitFor( { timeout: 5000 } )
			.then(
				() => true,
				() => false
			) ) && ( await readRow() ).join() === cells.join()
	);
	await paste(
		table.getByText( 'Port Ellory' ).first(),
		'Team\tP\tPts\nPort Ellory\t19\t43'
	);
	await settle();
	check(
		'The notice goes with a table that is clear',
		( await page
			.locator( '.components-snackbar', {
				hasText: 'Nothing was pasted',
			} )
			.count() ) === 0 &&
			/19[\s\S]*43/.test(
				await table.locator( 'tbody tr' ).first().innerText()
			)
	);
	await page.close();
}

async function checkNames( context, { post } ) {
	const page = await openEditor( context, post );
	const children = [
		'timeline-event',
		'match-stat',
		'form-result',
		'player-stat',
	];
	await page.evaluate( ( names ) => {
		const { select, dispatch } = window.wp.data;
		const { getBlocksByName } = select( 'core/block-editor' );
		const { selectBlock, updateBlockAttributes } =
			dispatch( 'core/block-editor' );
		for ( const name of names ) {
			const [ id ] = getBlocksByName( 'gaffr/' + name );
			updateBlockAttributes( id, { metadata: { name: 'My ' + name } } );
			selectBlock( id );
		}
		dispatch( 'core/editor' ).setIsListViewOpened( true );
	}, children );
	const list = page.getByRole( 'treegrid', {
		name: 'Block navigation structure',
	} );
	await list.waitFor();
	const missing = [];
	for ( const name of children ) {
		await page.evaluate( ( child ) => {
			const { select, dispatch } = window.wp.data;
			dispatch( 'core/block-editor' ).selectBlock(
				select( 'core/block-editor' ).getBlocksByName(
					'gaffr/' + child
				)[ 0 ]
			);
		}, name );
		await list
			.getByText( 'My ' + name, { exact: true } )
			.waitFor( { timeout: 5000 } )
			.catch( () => missing.push( name ) );
	}
	check(
		'List View shows the new name of a renamed child block',
		! missing.length,
		missing.join()
	);
	await page.close();
}

await run( async () => {
	const posts = setup();
	const context = await logIn( posts.user );
	await checkLayouts( context, posts );
	await checkTabs( context, posts );
	await checkMenu();
	await checkPattern( context, posts );
	await checkRequests( context, posts );
	await checkEditing( context, posts, true );
	await checkEditing( context, posts, false );
	await checkNames( context, posts );
	await checkTyping( context, posts );
} );
