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
export const lineupIcon = icon(
	'M9.25 4.75c.4 1.35 1.45 2 2.75 2s2.35-.65 2.75-2l4.5 2.15L18 10.75l-1.75-.5v9h-8.5v-9l-1.75.5L4.75 6.9z'
);
export const formIcon = icon( 'M10.5 10.5h3v3h-3z', [
	<Path key="first" d="M4.75 10.5h3v3h-3z" fill="currentColor" />,
	<Path key="last" d="M16.25 10.5h3v3h-3z" fill="currentColor" />,
] );
export const playerIcon = icon(
	'M5.75 20v-2.5a3.25 3.25 0 0 1 3.25-3.25h6a3.25 3.25 0 0 1 3.25 3.25V20',
	<Circle cx="12" cy="8" r="3.25" />
);
export const competitionIcon = icon(
	'M8 4.75h8v5a4 4 0 0 1-8 0zM8 6.5H4.75c0 2.5 1 4 3.5 4M16 6.5h3.25c0 2.5-1 4-3.5 4M12 13.75v5M8.5 19.25h7'
);
export const liveScoresIcon = icon(
	'M8 7h7M8 12h7M8 17h7M19 7h1M19 12h1M19 17h1',
	[
		<Circle key="first" cx="4.75" cy="7" r="1" fill="currentColor" />,
		<Circle key="second" cx="4.75" cy="12" r="1" fill="currentColor" />,
		<Circle key="third" cx="4.75" cy="17" r="1" />,
	]
);
export const standingsIcon = icon(
	'M4 7h1.5M8 7h8M18.5 7H20M4 12h1.5M8 12h8M18.5 12H20M4 17h1.5M8 17h8M18.5 17H20'
);
