#!/usr/bin/env node
/**
 * Writes docs/reference.md from the source: custom properties from the styles,
 * theme.json names and attributes from each block.json, and class names and
 * hooks from the PHP. Descriptions the source does not have are in
 * reference-notes.json.
 *
 * Usage: node bin/build-reference.js [--check]
 *
 * With --check it writes nothing, and fails when the file is out of date.
 */

/* eslint-disable no-console -- command-line script. */
const fs = require( 'fs' );
const path = require( 'path' );

const root = path.join( __dirname, '..' );
const target = path.join( root, 'docs/reference.md' );
const notes = require( './reference-notes.json' );

const read = ( file ) => fs.readFileSync( path.join( root, file ), 'utf8' );
const code = ( text ) => '`' + text + '`';
const list = ( items ) => items.map( code ).join( ', ' );
const row = ( cells ) =>
	'| ' +
	cells.map( ( cell ) => cell.replace( /\|/g, '\\|' ) ).join( ' | ' ) +
	' |';
const table = ( head, rows ) =>
	[ row( head ), row( head.map( () => '---' ) ), ...rows.map( row ) ].join(
		'\n'
	);
const unique = ( items ) => [ ...new Set( items ) ];

/**
 * Find the end of a bracketed part.
 *
 * @param {string} text  Source.
 * @param {number} start Index of the opening bracket.
 * @return {number} Index of the closing bracket.
 */
function findEnd( text, start ) {
	const open = text[ start ];
	const close = open === '(' ? ')' : '}';
	let depth = 0;
	for ( let index = start; index < text.length; index++ ) {
		if ( text[ index ] === open ) {
			depth++;
		} else if ( text[ index ] === close && --depth === 0 ) {
			return index;
		}
	}
	throw new Error( 'Unbalanced ' + open );
}

/**
 * Find the custom properties a theme can set, with their fallbacks.
 *
 * @param {string} scss Styles.
 * @return {Object[]} Name and fallback of each use.
 */
function findProperties( scss ) {
	const found = [];
	for ( const match of scss.matchAll( /var\(--gaffr-([a-z0-9-]+)/g ) ) {
		const start = match.index + 3;
		const inside = scss.slice( start + 1, findEnd( scss, start ) );
		const comma = inside.indexOf( ',' );
		found.push( {
			name: match[ 1 ],
			fallback: comma < 0 ? '' : inside.slice( comma + 1 ).trim(),
		} );
	}
	return found;
}

/**
 * Read the mixins of the shared styles.
 *
 * @param {string} scss Styles.
 * @return {Object} Bodies keyed by name.
 */
function readMixins( scss ) {
	const mixins = {};
	for ( const match of scss.matchAll( /@mixin ([a-z-]+)[^{]*\{/g ) ) {
		const start = match.index + match[ 0 ].length - 1;
		mixins[ match[ 1 ] ] = scss.slice( start + 1, findEnd( scss, start ) );
	}
	return mixins;
}

/**
 * Put the mixins a block uses in place.
 *
 * @param {string} scss   Styles.
 * @param {Object} mixins Bodies keyed by name.
 * @return {string} Styles.
 */
function expand( scss, mixins ) {
	return scss.replace(
		/@include ([a-z-]+)(?:\(([^)]*)\))?;/g,
		( include, name, argument ) => {
			const body = mixins[ name ] ? expand( mixins[ name ], mixins ) : '';
			return argument
				? body.replaceAll( '#{$weight}', argument )
				: body.replace( /^.*#\{\$weight\}.*$/gm, '' );
		}
	);
}

/**
 * Describe the custom properties.
 *
 * @param {string} shared Shared styles.
 * @param {Object} styles Styles keyed by block title.
 * @return {Object[]} Name, fallbacks and the blocks that use each one.
 */
function getProperties( shared, styles ) {
	const definition = /^\t+--_([a-z0-9-]+): (.+);$/gm;
	const mixins = readMixins( shared );
	const tokens = Object.fromEntries(
		[ ...mixins.tokens.matchAll( definition ) ].map(
			( [ , name, value ] ) => [ name, value ]
		)
	);
	mixins.tokens = mixins.tokens.replace( definition, '' );

	const readable = ( fallback ) =>
		fallback.replace( /var\(--_([a-z0-9-]+)\)/g, ( use, name ) => {
			const [ property ] = findProperties( tokens[ name ] );
			return property ? '--gaffr-' + property.name : tokens[ name ];
		} );

	const properties = {};
	const add = ( { name, fallback }, title ) => {
		properties[ name ] ??= { name, fallbacks: [], blocks: [] };
		properties[ name ].fallbacks.push( readable( fallback ) );
		properties[ name ].blocks.push( title );
	};

	for ( const [ title, scss ] of Object.entries( styles ) ) {
		const used = {};
		const visit = ( text ) => {
			for ( const [ , name ] of text.matchAll(
				/var\(--_([a-z0-9-]+)/g
			) ) {
				if ( tokens[ name ] && ! used[ name ] ) {
					used[ name ] = tokens[ name ];
					visit( tokens[ name ] );
				}
			}
		};
		const all = expand( scss, mixins );
		visit( all );
		Object.keys( tokens )
			.filter( ( name ) => used[ name ] )
			.flatMap( ( name ) => findProperties( tokens[ name ] ) )
			.concat( findProperties( all ) )
			.forEach( ( property ) => add( property, title ) );
	}
	return Object.values( properties ).map(
		( { name, fallbacks, blocks } ) => ( {
			name,
			fallbacks: unique( fallbacks ),
			blocks: unique( blocks ),
		} )
	);
}

/**
 * Find the class names in PHP source.
 *
 * @param {string} php Source.
 * @return {string[]} Class names. One that ends in a hyphen or an underscore
 *                    continues with a value.
 */
function findClasses( php ) {
	return unique(
		[
			...php.matchAll(
				/gaffr-[a-z]+(?:-[a-z]+)*(?:__(?:[a-z]+(?:-[a-z]+)*)?(?:--[a-z-]*)?|--)/g
			),
		].map( ( [ name ] ) => name )
	).sort();
}

/**
 * Find the hooks in PHP source.
 *
 * @param {string} php  Source.
 * @param {string} file File name.
 * @return {Object[]} Type, name, description, parameters and file.
 */
function findHooks( php, file ) {
	const pattern =
		/\/\*\*((?:(?!\*\/)[\s\S])*)\*\/\s*[^;/]*?(apply_filters|do_action)\(\s*'(gaffr_[a-z_]+)'/g;
	return [ ...php.matchAll( pattern ) ]
		.filter( ( [ , comment ] ) => ! comment.includes( 'is documented in' ) )
		.map( ( [ , comment, call, name ] ) => {
			const text = comment.replace( /^\s*\* ?/gm, '' ).trim();
			const [ summary, ...parameters ] = text.split( /^@param\s+/m );
			return {
				type: call === 'do_action' ? 'action' : 'filter',
				name,
				file,
				summary: summary.trim().replace( /\s+/g, ' ' ),
				parameters: parameters.map( ( parameter ) => {
					const [ , type, variable, description ] = parameter
						.replace( /\s+/g, ' ' )
						.trim()
						.match( /^(\S+) (\S+) ?(.*)$/ );
					return { type, variable, description };
				} ),
			};
		} );
}

/**
 * List what a theme can set for a block, as paths in theme.json.
 *
 * @param {Object} supports Block supports.
 * @return {string[]} Paths.
 */
function getThemeJsonKeys( supports ) {
	const { color = {}, spacing = {}, typography = {} } = supports;
	const border = supports.__experimentalBorder ?? supports.border ?? {};
	const typographyKeys = Object.keys( typography )
		.map( ( key ) => key.replace( '__experimental', '' ) )
		.filter( ( key ) => key !== 'DefaultControls' )
		.map(
			( key ) => 'typography.' + key[ 0 ].toLowerCase() + key.slice( 1 )
		);
	return [
		color.background && 'color.background',
		color.gradients && 'color.gradient',
		color.text && 'color.text',
		color.link && 'elements.link.color.text',
		...typographyKeys,
		...[ 'margin', 'padding', 'blockGap' ]
			.filter( ( key ) => spacing[ key ] )
			.map( ( key ) => 'spacing.' + key ),
		...[ 'color', 'radius', 'style', 'width' ]
			.filter( ( key ) => border[ key ] )
			.map( ( key ) => 'border.' + key ),
		supports.shadow && 'shadow',
		'css',
	].filter( Boolean );
}

/**
 * Compare the notes with the source.
 *
 * @param {string}   what  What is compared.
 * @param {string[]} noted Names in the notes.
 * @param {string[]} found Names in the source.
 */
function assertSame( what, noted, found ) {
	const missing = found.filter( ( name ) => ! noted.includes( name ) );
	const extra = noted.filter( ( name ) => ! found.includes( name ) );
	if ( missing.length || extra.length ) {
		throw new Error(
			[
				missing.length &&
					'Describe in bin/reference-notes.json: ' +
						what +
						' ' +
						missing.join( ', ' ),
				extra.length &&
					'Not in the source any more: ' +
						what +
						' ' +
						extra.join( ', ' ),
			]
				.filter( Boolean )
				.join( '\n' )
		);
	}
}

/**
 * Build the reference.
 *
 * @return {string} Markdown.
 */
function build() {
	const folders = fs
		.readdirSync( path.join( root, 'src' ), { recursive: true } )
		.map( String )
		.filter( ( file ) => path.basename( file ) === 'block.json' )
		// Only in the editor of a competition, which has no page.
		.filter( ( file ) => path.dirname( file ) !== 'competition' )
		.map( ( file ) => path.dirname( file ).split( path.sep ).join( '/' ) )
		.sort();
	const blocks = folders.map( ( folder ) => ( {
		folder,
		...JSON.parse( read( 'src/' + folder + '/block.json' ) ),
	} ) );
	const parents = blocks.filter( ( block ) => ! block.parent );
	const children = blocks.filter( ( block ) => block.parent );
	const selector = ( block ) =>
		block.selectors?.root ?? '.wp-block-' + block.name.replace( '/', '-' );

	const sharedKeys = getThemeJsonKeys( parents[ 0 ].supports ).filter(
		( key ) =>
			parents.every( ( block ) =>
				getThemeJsonKeys( block.supports ).includes( key )
			)
	);

	const properties = getProperties(
		read( 'src/shared/tokens.scss' ),
		Object.fromEntries(
			parents.map( ( block ) => [
				block.title,
				read( 'src/' + block.folder + '/style.scss' ),
			] )
		)
	);
	const internal = [ 'share', 'x', 'y' ];
	const settable = properties.filter(
		( { name } ) => ! internal.includes( name )
	);
	assertSame(
		'property',
		Object.keys( notes.properties ),
		settable.map( ( { name } ) => name )
	);

	const files = [ 'includes', 'includes/blocks' ].flatMap( ( folder ) =>
		fs
			.readdirSync( path.join( root, folder ) )
			.filter( ( file ) => file.endsWith( '.php' ) )
			.sort()
			.map( ( file ) => folder + '/' + file )
	);
	const php = files.map( read ).join( '\n' );
	const found = findClasses( php );
	const open = found.filter( ( name ) => /[-_]$/.test( name ) );
	assertSame(
		'class',
		[ ...Object.keys( notes.modifiers ), ...notes.private ],
		open
	);
	const classes = found.filter(
		( name ) => ! notes.private.includes( name )
	);
	for ( const part of Object.keys( notes.parts ) ) {
		if ( ! classes.includes( part ) ) {
			throw new Error( 'Not in the source any more: class ' + part );
		}
	}
	const describeClass = ( name ) =>
		code( '.' + name ) +
		( notes.parts[ name ]
			? ' with ' +
				list( notes.parts[ name ].map( ( state ) => '.' + state ) )
			: '' );
	const classList = ( prefix ) =>
		classes
			.filter( ( name ) => name.startsWith( prefix ) )
			.flatMap( ( name ) =>
				open.includes( name )
					? notes.modifiers[ name ].map( ( value ) => name + value )
					: [ name ]
			)
			.sort()
			.map( describeClass )
			.join( ', ' );

	const findKeys = ( name ) => {
		const start = php.indexOf( '{', php.indexOf( 'function ' + name ) );
		const keys = [
			...php
				.slice( start, findEnd( php, start ) )
				.matchAll( /^\t\t'([a-z-]+)' +=>/gm ),
		].map( ( [ , key ] ) => key );
		if ( ! keys.length ) {
			throw new Error( 'No keys found in ' + name + '()' );
		}
		return keys;
	};

	const hooks = files.flatMap( ( file ) => findHooks( read( file ), file ) );
	const calls = unique(
		[
			...php.matchAll(
				/(?:apply_filters|do_action)\(\s*'(gaffr_[a-z_]+)'/g
			),
		].map( ( [ , name ] ) => name )
	);
	const undocumented = calls.filter(
		( name ) => ! hooks.some( ( hook ) => hook.name === name )
	);
	if ( undocumented.length ) {
		throw new Error(
			'No comment above the hook ' + undocumented.join( ', ' )
		);
	}
	const withoutPrivate = ( text ) =>
		text
			.replace(
				'See gaffr_prepare_entry().',
				'Its [keys](#the-entry) are below.'
			)
			.replace( 'See gaffr_get_score().', notes.score )
			.replace( 'gaffr_get_icons()', '`gaffr_icons`' );

	const describeHooks = ( type ) =>
		hooks
			.filter( ( hook ) => hook.type === type )
			.sort( ( a, b ) => a.name.localeCompare( b.name ) )
			.map( ( hook ) =>
				[
					'### ' + code( hook.name ),
					hook.summary,
					table(
						[ 'Parameter', 'Type', 'What it is' ],
						hook.parameters.map(
							( { type: kind, variable, description } ) => [
								code( variable ),
								code( kind ),
								withoutPrivate( description ),
							]
						)
					),
					'In ' + code( hook.file ) + '.',
				].join( '\n\n' )
			)
			.join( '\n\n' );

	const describeDefault = ( { type, default: value } ) =>
		value === '' || value === undefined
			? { undefined: 'Not set', '': 'Empty' }[ value ]
			: code( type === 'string' ? value : JSON.stringify( value ) );

	return (
		[
			'# Style reference',
			'Every custom property, theme.json key, class name, hook and block attribute.',
			'<!-- Written by bin/build-reference.js. Do not edit. -->',
			'Everything on this page is public and follows the rules in [the contract](theming.md#the-contract). Anything else can change at any time.',
			'- [Blocks in theme.json](#blocks-in-themejson)\n- [Custom properties](#custom-properties)\n- [Class names](#class-names)\n- [Filters](#filters)\n- [Actions](#actions)\n- [Block attributes](#block-attributes)',
			'## Blocks in theme.json',
			'Style a block under ' +
				code( 'styles.blocks' ) +
				', with its name as the key. The same names work in ' +
				code( 'blockTypes' ) +
				' of a block style.',
			'Every block below that is not inside another one takes these keys: ' +
				list( sharedKeys ) +
				'.',
			table(
				[ 'Block', 'Name', 'Selector', 'Keys' ],
				[ ...parents, ...children ].map( ( block ) => {
					const keys = getThemeJsonKeys( block.supports );
					const own = block.parent
						? keys
						: keys.filter(
								( key ) => ! sharedKeys.includes( key )
							);
					return [
						block.title,
						code( block.name ),
						code( selector( block ) ),
						( block.parent ? '' : 'Shared' ) +
							( own.length && ! block.parent ? ', ' : '' ) +
							list( own ),
					];
				} )
			),
			'Every block except the child blocks can be wide. All but the lineup and the player card can be full width.',
			'## Custom properties',
			'Set them on ' +
				code( ':root' ) +
				', on a block or on anything around it. Set them in your stylesheet, or in `css` in theme.json. A property set on an element inside a block has no effect, except the chip properties, which also work on ' +
				code( '.gaffr-chip' ) +
				'.',
			table(
				[ 'Property', 'Default', 'Blocks', 'What it changes' ],
				settable.map( ( { name, fallbacks, blocks: titles } ) => [
					code( '--gaffr-' + name ),
					fallbacks.map( code ).join( ' or ' ),
					titles.length === parents.length
						? 'All'
						: titles.join( ', ' ),
					notes.properties[ name ],
				] )
			),
			'The plugin sets ' +
				list( internal.map( ( name ) => '--gaffr-' + name ) ) +
				' itself. Leave those alone, and everything that starts with ' +
				code( '--_' ) +
				'.',
			'## Class names',
			table(
				[ 'Block', 'Wrapper and states', 'Parts' ],
				parents.map( ( block ) => [
					block.title,
					list( [
						selector( block ),
						...( notes.states[ block.name ] ?? [] ).map(
							( state ) => '.' + state
						),
					] ),
					classList( block.name.replace( '/', '-' ) + '__' ),
				] )
			),
			'The plugin sets ' +
				notes.private
					.map( ( name ) => code( '.' + name + '<number>' ) )
					.join( ', ' ) +
				' itself, to fit a table in its place. Do not style them.',
			'Kind chips, in the live blog and the timeline: ' +
				classList( 'gaffr-chip' ) +
				'. Icons: ' +
				classList( 'gaffr-icon' ) +
				'.',
			'Kinds: ' +
				list( findKeys( 'gaffr_get_built_in_kinds' ) ) +
				'. Icon names: ' +
				list( findKeys( 'gaffr_get_icons' ) ) +
				'.',
			'## Filters',
			describeHooks( 'filter' ),
			'## Actions',
			describeHooks( 'action' ),
			'### The entry',
			'What the actions above pass as ' + code( '$entry' ) + ':',
			table(
				[ 'Key', 'Type', 'What it is' ],
				notes.entry.map( ( [ name, type, description ] ) => [
					code( name ),
					code( type ),
					description,
				] )
			),
			'## Block attributes',
			...[ ...parents, ...children ].map( ( block ) => {
				const described = notes.attributes[ block.name ] ?? {};
				return [
					'### ' + block.title,
					code( block.name ) +
						( block.parent
							? ', inside ' + list( block.parent )
							: '' ),
					table(
						[ 'Attribute', 'Type', 'Default', 'What it is' ],
						Object.entries( block.attributes ).map(
							( [ name, attribute ] ) => [
								code( name ),
								attribute.enum
									? attribute.enum
											.filter( ( value ) => value !== '' )
											.map( ( value ) =>
												code( String( value ) )
											)
											.join( ' or ' )
									: attribute.type,
								describeDefault( attribute ),
								described[ name ] ?? '',
							]
						)
					),
				].join( '\n\n' );
			} ),
		].join( '\n\n' ) + '\n'
	);
}

function main() {
	const reference = build();
	if ( ! process.argv.includes( '--check' ) ) {
		fs.mkdirSync( path.dirname( target ), { recursive: true } );
		fs.writeFileSync( target, reference );
		return;
	}
	const current = fs.existsSync( target )
		? fs.readFileSync( target, 'utf8' )
		: '';
	if ( current !== reference ) {
		console.error(
			'docs/reference.md is out of date. Run "npm run docs:reference" and commit the result.'
		);
		process.exit( 1 );
	}
}

if ( require.main === module ) {
	try {
		main();
	} catch ( error ) {
		console.error( error.message );
		process.exit( 1 );
	}
}

module.exports = { findClasses, findHooks, getProperties };
