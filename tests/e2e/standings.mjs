#!/usr/bin/env node
/**
 * Checks that a league table shows the columns that fit, and that typing in one saves the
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

// Every table that a site can make of these, sized in the page.
const NAMES = [ 'Wolverstonham Wanderers', 'Brackenholt', 'Castlemere', 'Ash' ];
const COLUMNS = [
	[],
	[ 'difference' ],
	[ 'played', 'difference' ],
	[ 'played', 'won', 'drawn', 'lost' ],
	[ 'played', 'won', 'drawn', 'lost', 'for', 'against', 'difference' ],
];
const CREST =
	"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/%3E";
const SWITCHES = [ false, true ];
const VARIANTS = COLUMNS.flatMap( ( shown ) =>
	SWITCHES.flatMap( ( showMovement ) =>
		SWITCHES.flatMap( ( showForm ) =>
			SWITCHES.map( ( hasCrests ) => ( {
				showMovement,
				showForm,
				rounds: [ 37 ],
				hiddenColumns: COLUMNS.at( -1 ).filter(
					( key ) => ! shown.includes( key )
				),
				rows: NAMES.map( ( name, index ) => ( {
					...team(
						name,
						'38',
						'32',
						'10',
						'18',
						'102',
						'101',
						'102'
					),
					was: [ index + 1 ],
					...( hasCrests && { crest: { url: CREST } } ),
				} ) ),
			} ) )
		)
	)
);

await run( async () => {
	const { post, url, user, variants } = returns( `
		$user = wp_insert_user( array( 'user_login' => 'gaffr-e2e-table', 'user_pass' => wp_generate_password(), 'role' => 'author' ) );
		$post = wp_insert_post( array( 'post_title' => 'E2E Table', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => wp_slash( '<!-- wp:gaffr/standings ${ JSON.stringify(
			TABLE
		) } /-->' ) ) );
		$all = '';
		foreach ( json_decode( base64_decode( '${ Buffer.from(
			JSON.stringify( VARIANTS )
		).toString( 'base64' ) }' ), true ) as $attributes ) {
			$all .= get_comment_delimited_block_content( 'gaffr/standings', $attributes, '' );
		}
		$variants = wp_insert_post( array( 'post_title' => 'E2E Tables', 'post_status' => 'publish', 'post_author' => $user, 'post_content' => wp_slash( $all ) ) );
		$r = array( 'post' => $post, 'url' => get_permalink( $post ), 'user' => $user, 'variants' => get_permalink( $variants ) );
	` );

	const readerContext = await newContext();
	const reader = await readerContext.newPage();
	const NARROW = 'played difference points form';
	const WIDTHS = {
		320: NARROW,
		390: NARROW,
		540: 'played won drawn lost difference points form',
		1280: 'played won drawn lost for against difference points form',
	};
	for ( const [ width, expected ] of Object.entries( WIDTHS ) ) {
		await reader.setViewportSize( { width: Number( width ), height: 800 } );
		await reader.goto( url );
		// What fits follows from the size of the text, which a theme chooses.
		await reader.addStyleTag( {
			content: '.wp-block-gaffr-standings { font-size: 16px !important }',
		} );
		const table = await reader
			.locator( '.gaffr-standings__scroll' )
			.evaluate( ( element ) => {
				const getColumns = ( row ) =>
					Array.from( row.children )
						.filter( ( { offsetWidth } ) => offsetWidth )
						.map(
							( { className } ) =>
								className.split( ' ' )[ 0 ].split( '__' )[ 1 ]
						)
						.slice( 2 )
						.join( ' ' );
				const getBox = ( node ) => {
					const range = document.createRange();
					range.selectNodeContents( node );
					return range.getBoundingClientRect();
				};
				const [ head, row ] = element.querySelectorAll( 'tr' );
				const find = ( parent, key ) =>
					getBox(
						parent.querySelector(
							`.gaffr-standings__${ key } [aria-hidden], td.gaffr-standings__${ key }, .gaffr-standings__${ key }-inner`
						)
					);
				const name = find( row, 'team' );
				const results = row
					.querySelector( '.gaffr-standings__results' )
					.getBoundingClientRect();
				const middle = ( { top, bottom } ) => ( top + bottom ) / 2;
				return {
					isCut: element.scrollWidth > element.clientWidth,
					headings: getColumns( head ),
					cells: getColumns( row ),
					isAligned: [ 'played', 'difference', 'points' ].every(
						( key ) =>
							Math.abs(
								find( head, key ).right - find( row, key ).right
							) < 1
					),
					isUnderName:
						Math.abs( results.left - name.left ) < 1 &&
						results.top >= name.bottom,
					isCentered: [ 'played', 'points' ].every(
						( key ) =>
							Math.abs(
								middle( find( row, key ) ) -
									middle( row.getBoundingClientRect() )
							) < 2
					),
				};
			} );
		check(
			'The table shows the columns that fit at ' + width + ' pixels',
			! table.isCut &&
				table.headings === expected &&
				table.cells === expected,
			table.headings + ' and ' + table.cells
		);
		check(
			'Headings, numbers and results line up at ' + width + ' pixels',
			table.isAligned &&
				table.isUnderName === ( width !== '1280' ) &&
				table.isCentered,
			JSON.stringify( table )
		);
	}

	await reader.goto( variants );
	const { broken, cut, covered, count } = await reader.evaluate( async () => {
		await document.fonts.ready;
		const found = { broken: [], cut: [], covered: [], count: 0 };
		const tables = document.querySelectorAll( '.wp-block-gaffr-standings' );
		const setSize = ( table, width, fontSize ) => {
			table.style.cssText = `width: ${ width }px !important; max-width: none !important; ${ fontSize }`;
		};
		tables.forEach( ( table, index ) => {
			const scroll = table.querySelector( '.gaffr-standings__scroll' );
			const words = Array.from(
				table.querySelectorAll( '.gaffr-standings__team-inner > span' )
			).flatMap( ( { firstChild } ) =>
				Array.from( firstChild.data.matchAll( /\S+/g ), ( match ) => {
					const range = document.createRange();
					range.setStart( firstChild, match.index );
					range.setEnd( firstChild, match.index + match[ 0 ].length );
					return range;
				} )
			);
			const columns = table.querySelectorAll(
				'thead [class*="__room--"]'
			);
			for ( let width = 280; width <= 1000; width += 20 ) {
				setSize( table, width, '' );
				found.count++;
				const canLose = Array.from( columns ).some(
					( { offsetWidth } ) => offsetWidth
				);
				if (
					canLose &&
					words.some( ( word ) => word.getClientRects().length > 1 )
				) {
					found.broken.push( index + ' at ' + width );
				}
				if ( scroll.scrollWidth > scroll.clientWidth ) {
					found.cut.push( index + ' at ' + width );
				}
			}
			const results = table.querySelectorAll(
				'.gaffr-standings__results'
			);
			for ( const width of results.length ? [ 272, 342 ] : [] ) {
				setSize( table, width, 'font-size: 2.25rem !important' );
				results.forEach( ( node ) => {
					const range = document.createRange();
					range.selectNodeContents(
						node
							.closest( 'tr' )
							.querySelector( '.gaffr-standings__points' )
					);
					const points = range.getBoundingClientRect();
					const box = node.getBoundingClientRect();
					if (
						box.right > points.left &&
						box.top < points.bottom - 4
					) {
						found.covered.push( index + ' at ' + width );
					}
				} );
			}
		} );
		return found;
	} );
	check(
		'A word in a name stays in one piece while a column can go',
		count === VARIANTS.length * 37 && ! broken.length,
		broken.slice( 0, 5 ).join() || count + ' tables'
	);
	check( 'No table is too wide', ! cut.length, cut.slice( 0, 5 ).join() );
	check(
		'Text twice as large keeps the results off the points',
		! covered.length,
		covered.slice( 0, 5 ).join()
	);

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

	const { width: usual, height } = page.viewportSize();
	await page.setViewportSize( { width: 420, height } );
	await settle();
	const won = block.locator( '[data-gaffr-cell="0.won"]' );
	const isHidden = ! ( await won.isVisible() );
	const last = block.locator( '[data-gaffr-cell="1.points"]' );
	await last.click();
	await settle();
	const isShown = await won.isVisible();
	const isHeld = await last.evaluate( ( field ) => {
		const { left, right } = field.getBoundingClientRect();
		return (
			field === field.ownerDocument.activeElement &&
			left >= 0 &&
			right <= field.ownerDocument.defaultView.innerWidth
		);
	} );
	check(
		'A narrow table shows all columns to type in, and keeps the cell in view',
		isHidden && isShown && isHeld,
		[ isHidden, isShown, isHeld ].join()
	);
	await page.evaluate( () =>
		window.wp.data.dispatch( 'core/block-editor' ).clearSelectedBlock()
	);
	await page.setViewportSize( { width: usual, height } );
	await settle();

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
	const label = ( row ) =>
		block
			.locator( '.gaffr-standings__movement' )
			.nth( row )
			.locator( '.gaffr-visually-hidden' )
			.allInnerTexts()
			.then( ( texts ) => texts.join() );
	const played = block.getByRole( 'textbox', {
		name: 'Played',
		exact: true,
	} );
	const points = block.getByRole( 'textbox', {
		name: 'Points',
		exact: true,
	} );
	const typeOver = async ( field, text ) => {
		await field.focus();
		await page.keyboard.press( 'ControlOrMeta+a' );
		await page.keyboard.type( text );
		await settle();
	};
	await page
		.getByRole( 'region', { name: 'Editor settings' } )
		.getByRole( 'checkbox', { name: 'Movement', exact: true } )
		.check();
	await settle();
	check(
		'A table that has seen no round shows no movement',
		( await label( 0 ) ) === '' && ( await label( 1 ) ) === ''
	);
	await typeOver( played.nth( 0 ), '38' );
	await typeOver( played.nth( 1 ), '39' );
	await typeOver( points.nth( 1 ), '103' );
	await page.keyboard.press( 'Alt+F10' );
	await page.getByRole( 'button', { name: 'Edit table' } ).click();
	await page.getByRole( 'menuitem', { name: 'Sort by points' } ).click();
	await settle();
	check(
		'One more match starts a round, and a sorted table shows who moved',
		( await label( 0 ) ) === 'Up 1 place' &&
			( await label( 1 ) ) === 'Down 1 place',
		( await label( 0 ) ) + ', ' + ( await label( 1 ) )
	);
	const movement = block.getByRole( 'textbox', { name: 'Movement' } );
	const plain = await block.locator( 'tbody tr' ).first().boundingBox();
	await typeOver( movement.first(), '-3' );
	const typing = await block.locator( 'tbody tr' ).first().boundingBox();
	check(
		'A movement can be typed, without a change of the height',
		( await label( 0 ) ) === 'Down 3 places' &&
			Math.abs( plain.height - typing.height ) < 1,
		plain.height + ' and ' + typing.height
	);
	const getColor = ( direction ) =>
		block
			.locator( '.gaffr-standings__movement--' + direction )
			.first()
			.evaluate( ( mark ) => ( {
				mark: window.getComputedStyle( mark ).color,
				text: window.getComputedStyle( mark.parentElement ).color,
			} ) );
	await typeOver( movement.first(), '0' );
	const same = await getColor( 'same' );
	check(
		'The mark of a team that has not moved is quieter than the text',
		same.mark !== same.text && /\/ 0\.\d+\)$/.test( same.mark ),
		same.mark + ' on ' + same.text
	);
	await movement.first().focus();
	await page.keyboard.press( 'ControlOrMeta+a' );
	await page.keyboard.press( 'Backspace' );
	await settle();
	check(
		'An empty one goes back to the count',
		( await label( 0 ) ) === 'Up 1 place',
		await label( 0 )
	);
	check(
		'No warnings or errors in the console',
		! page.problems.length,
		page.problems.join( ' | ' )
	);
} );
