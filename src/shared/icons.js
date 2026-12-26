import { Circle, Path, Rect, SVG } from '@wordpress/primitives';

// Drawn as the icons of WordPress: lines of 1.5 on a grid of 24, between 4 and 20.
const icon = ( d, children ) => (
	<SVG
		viewBox="0 0 24 24"
		xmlns="http://www.w3.org/2000/svg"
		style={ { fill: 'none' } }
		stroke="currentColor"
		strokeWidth="1.5"
	>
		{ children }
		<Path d={ d } />
	</SVG>
);

const dot = ( cx, cy ) => (
	<Circle
		key={ cx + ' ' + cy }
		cx={ cx }
		cy={ cy }
		r="1.25"
		fill="currentColor"
		stroke="none"
	/>
);

export const liveblogIcon = icon(
	'M11 7h9M4 12.5h16M4 17.5h10',
	<Circle cx="6.5" cy="7" r="1.75" fill="currentColor" />
);
export const scoreboardIcon = icon(
	'M12 6.75v10.5M8.5 10v4M15.5 10v4',
	<Rect x="4.75" y="6.75" width="14.5" height="10.5" rx="1.25" />
);
export const timelineIcon = icon( 'M12 4v16M12 7H5M12 12h7M12 17H7' );
export const statsIcon = icon(
	'M10.5 7H4M13.5 7H17M10.5 12H7M13.5 12H20M10.5 17H5.5M13.5 17H18'
);
export const lineupIcon = icon( '', [
	<Rect key="pitch" x="5.75" y="4.75" width="12.5" height="14.5" rx="1.25" />,
	dot( 12, 8.25 ),
	dot( 9, 12 ),
	dot( 15, 12 ),
	dot( 12, 15.75 ),
] );
export const formIcon = icon( 'M10.5 10.5h3v3h-3z', [
	<Path key="first" d="M4.75 10.5h3v3h-3z" fill="currentColor" />,
	<Path key="last" d="M16.25 10.5h3v3h-3z" fill="currentColor" />,
] );
export const playerIcon = icon(
	'M5.75 20v-2.5a3.25 3.25 0 0 1 3.25-3.25h6a3.25 3.25 0 0 1 3.25 3.25V20',
	<Circle cx="12" cy="8" r="3.25" />
);
export const standingsIcon = icon(
	'M4 7h1.5M8 7h8M18.5 7H20M4 12h1.5M8 12h8M18.5 12H20M4 17h1.5M8 17h8M18.5 17H20'
);
