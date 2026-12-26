#!/usr/bin/env node
/**
 * Checks that no block changes height when it is selected, filled or empty, on
 * a throwaway site with the plugin active. It creates its own post and user,
 * and deletes them. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/editor.mjs
 */

import { FILLED, LIVEBLOG } from './content.mjs';
import { EDITOR, check, logIn, openEditor, returns, run } from './helpers.mjs';

const WIDTHS = [ 640, 360 ];

const setup = () =>
	returns( `
	$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-author', 'user_email' => 'gaffr-e2e-author@example.org', 'user_pass' => wp_generate_password( 32 ), 'role' => 'author' ) );
	$post = wp_insert_post( array( 'post_title' => 'E2E editor', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => '<!-- wp:gaffr/liveblog {"liveblogId":"${ LIVEBLOG }"} /-->' ) );
	foreach ( array( 'goal', 'half-time', '' ) as $i => $kind ) {
		gaffr_save_entry( $post, '${ LIVEBLOG }', array( 'minute' => ( 20 + $i ) . "'", 'kind' => $kind, 'content' => 'Entry with enough words to fill more than one line on a phone.', 'pinned' => 0 === $i, 'date' => time() - 600 + $i ) );
	}
	$r = array( 'user' => $user, 'post' => $post );
	` );

// Puts one block between two paragraphs.
const show = ( page, name, attributes, innerBlocks ) =>
	page.evaluate(
		( content ) => {
			const { createBlock } = window.wp.blocks;
			const create = ( [ child, values, children = [] ] ) =>
				createBlock( 'gaffr/' + child, values, children.map( create ) );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.resetBlocks( [
					createBlock( 'core/paragraph', { content: 'Before' } ),
					create( content ),
					createBlock( 'core/paragraph', { content: 'After' } ),
				] );
		},
		[ name, attributes, innerBlocks ]
	);

// Waits until the block has kept its height for a while, and returns it.
const getHeight = ( block ) =>
	block.evaluate( async ( element ) => {
		const read = () => element.getBoundingClientRect().height;
		let height = read();
		for ( let still = 0; still < 10; still++ ) {
			await new Promise( ( resolve ) => setTimeout( resolve, 30 ) );
			if ( read() !== height ) {
				height = read();
				still = 0;
			}
		}
		return Math.round( height * 10 ) / 10;
	} );

async function checkHeights( page, name, state, width ) {
	const block = page
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-' + name );
	await block.waitFor();
	await block.locator( '.components-spinner' ).waitFor( { state: 'hidden' } );
	const before = await getHeight( block );
	const changes = [];
	const compare = async ( what ) => {
		const height = await getHeight( block );
		if ( height !== before ) {
			changes.push( what + ': ' + before + ' to ' + height );
		}
	};

	const ids = await page.evaluate( () => {
		const { getBlockOrder } = window.wp.data.select( 'core/block-editor' );
		const [ , id ] = getBlockOrder();
		return [ id, ...getBlockOrder( id ) ];
	} );
	for ( const [ index, id ] of ids.entries() ) {
		await page.evaluate(
			( clientId ) =>
				window.wp.data
					.dispatch( 'core/block-editor' )
					.selectBlock( clientId ),
			id
		);
		await compare( index ? 'child ' + index : 'selected' );
	}
	const fields = block.locator( '[contenteditable="true"]' );
	for ( let index = 0; index < ( await fields.count() ); index++ ) {
		await fields.nth( index ).focus();
		await compare( 'field ' + ( index + 1 ) );
	}
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
	);
	await compare( 'deselected' );
	check(
		name + ', ' + state + ', keeps its height at ' + width + ' pixels',
		! changes.length,
		changes.join( ', ' ) || before
	);
}

await run( async () => {
	const { user, post } = setup();
	const page = await openEditor( await logIn( user ), post );
	for ( const width of WIDTHS ) {
		await page.locator( EDITOR ).evaluate( ( frame, value ) => {
			frame.style.width = value + 'px';
		}, width );
		for ( const [ name, content ] of Object.entries( FILLED ) ) {
			await show( page, name, ...content );
			await checkHeights( page, name, 'filled', width );
			await show( page, name );
			await checkHeights( page, name, 'empty', width );
		}
	}
	check(
		'No warnings or errors in the console',
		! page.problems.length,
		[ ...new Set( page.problems ) ].join( ' | ' )
	);
} );
