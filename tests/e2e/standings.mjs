#!/usr/bin/env node
/**
 * Checks that a league table keeps its points on a phone, and that typing in one saves the
 * last results and when it changed, on a throwaway site with the plugin active. It creates
 * its own post and user, and deletes them. See helpers.mjs for the settings.
 *
 * Usage: node tests/e2e/standings.mjs
 */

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

const OLD = 1700000000;
const team = ( name, ...numbers ) => ( {
	team: name,
	...Object.fromEntries(
		[ 'played', 'won', 'drawn', 'lost', 'for', 'against', 'points' ].map(
			( key, index ) => [ key, numbers[ index ] ]
		)
	),
	form: 'WWDLW',
} );
const TABLE = {
	showForm: true,
	showUpdated: true,
	updated: OLD,
	rows: [
		team( 'Castlemere Town', '38', '32', '6', '0', '102', '28', '102' ),
		team(
			'Upper Sandrell Rovers',
			'38',
			'2',
			'5',
			'31',
			'19',
			'101',
			'11'
		),
	],
};

await run( async () => {
	const { post, url, user } = returns( `
		$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-table', 'user_pass' => wp_generate_password(), 'role' => 'author' ) );
		$post = wp_insert_post( array( 'post_title' => 'E2E Table', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => wp_slash( '<!-- wp:gaffr/standings ${ JSON.stringify(
			TABLE
		) } /-->' ) ) );
		$r = array( 'post' => $post, 'url' => get_permalink( $post ), 'user' => $user );
	` );

	const readerContext = await newContext();
	const reader = await readerContext.newPage();
	for ( const width of [ 320, 360, 390, 768 ] ) {
		await reader.setViewportSize( { width, height: 800 } );
		await reader.goto( url );
		const table = await reader
			.locator( '.gaffr-standings__scroll' )
			.evaluate( ( element ) => ( {
				isCut: element.scrollWidth > element.clientWidth,
				columns: Array.from( element.querySelectorAll( 'thead th' ) )
					.filter( ( { offsetWidth } ) => offsetWidth )
					.map( ( { className } ) => className.split( '__' )[ 1 ] ),
			} ) );
		check(
			'The table fits with its points at ' + width + ' pixels',
			! table.isCut &&
				[ 'played', 'difference', 'points' ].every( ( key ) =>
					table.columns.includes( key )
				),
			table.columns.join( ' ' )
		);
	}

	const page = await openEditor( await logIn( user ), post );
	const block = page
		.frameLocator( EDITOR )
		.locator( '.wp-block-gaffr-standings' );
	const read = () =>
		page.evaluate( () => {
			const { getBlocks } = window.wp.data.select( 'core/block-editor' );
			const { rows, updated } = getBlocks()[ 0 ].attributes;
			return { form: rows[ 0 ].form, updated };
		} );
	const isDirty = () =>
		page.evaluate( () =>
			window.wp.data.select( 'core/editor' ).isEditedPostDirty()
		);
	const form = block.getByRole( 'textbox', { name: 'Form', exact: true } );

	check( 'Opening a table does not change it', ! ( await isDirty() ) );
	const before = await block.locator( 'tbody tr' ).first().boundingBox();
	await form.first().focus();
	await page.keyboard.press( 'End' );
	const during = await block.locator( 'tbody tr' ).first().boundingBox();
	check(
		'The row keeps its height while the results are typed',
		Math.abs( before.height - during.height ) < 1,
		before.height + ' and ' + during.height
	);
	await page.keyboard.type( ' l' );
	await settle();
	const typed = await read();
	check(
		'One more letter replaces the oldest result',
		typed.form === 'WDLWL',
		typed.form
	);
	check( 'The table has a new date', typed.updated > OLD, typed.updated );
	await page.keyboard.type( 'x' );
	await settle();
	check(
		'Another letter is left out, with a hint',
		( await read() ).form === 'WDLWL' &&
			( await page
				.locator( '.components-snackbar' )
				.getByText( 'Form takes the letters W, D and L.' )
				.count() ) === 1
	);
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/editor' ).undo()
	);
	await settle();
	const undone = await read();
	const shown = await form.first().innerText();
	check(
		'One undo brings back the results and the date',
		undone.form === 'WWDLW' && undone.updated === OLD && shown === 'WWDLW',
		JSON.stringify( undone ) + ' ' + shown
	);
	const setForm = async ( showForm ) => {
		await page.evaluate( () => {
			const { getBlocks } = window.wp.data.select( 'core/block-editor' );
			window.wp.data
				.dispatch( 'core/block-editor' )
				.selectBlock( getBlocks()[ 0 ].clientId );
		} );
		await page
			.getByRole( 'region', { name: 'Editor settings' } )
			.getByRole( 'checkbox', { name: 'Form', exact: true } )
			.setChecked( showForm );
		await settle();
	};
	await setForm( false );
	const hidden = await form.count();
	await setForm( true );
	check(
		'Turning the results off and on again keeps them',
		hidden === 0 && ( await read() ).form === 'WWDLW',
		( await read() ).form
	);
	check(
		'No warnings or errors in the console',
		! page.problems.length,
		page.problems.join( ' | ' )
	);
} );
