const config = require( '@wordpress/scripts/config/webpack.config' );

const getEntries = ( entry ) => async () => ( {
	...( typeof entry === 'function' ? await entry() : entry ),
	'tabs/index': './src/tabs/tabs.scss',
} );

const [ scripts, ...modules ] = [ config ].flat();

module.exports = [
	{ ...scripts, entry: getEntries( scripts.entry ) },
	...modules,
];
