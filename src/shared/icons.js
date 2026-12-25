import { Path, SVG } from '@wordpress/primitives';

const icon = ( d ) => (
	<SVG viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
		<Path fillRule="evenodd" clipRule="evenodd" d={ d } />
	</SVG>
);

export const liveblogIcon = icon(
	'M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM12 5.75h8v1.5h-8zM4 11.75h16v1.5H4zM4 16.75h11v1.5H4z'
);
export const scoreboardIcon = icon(
	'M4 6h16v12H4zM5.5 7.5v9h5.75v-9zM12.75 7.5v9h5.75v-9zM7.75 9.5h1.5v5h-1.5zM15 9.5h1.5v5H15z'
);
export const timelineIcon = icon(
	'M11.25 4h1.5v16h-1.5zM4 6.5h5.5V8H4zM14.5 11.25H20v1.5h-5.5zM4 16h5.5v1.5H4z'
);
export const statsIcon = icon(
	'M4 6h7v2H4zM13 6h4v2h-4zM7 11h4v2H7zM13 11h7v2h-7zM5 16h6v2H5zM13 16h5v2h-5z'
);
export const lineupIcon = icon(
	'M5 4h14v16H5zM6.5 5.5v13h11v-13zM12 7a1.25 1.25 0 1 1 0 2.5A1.25 1.25 0 0 1 12 7ZM9 11.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM15 11.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5ZM12 15.25h0a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z'
);
export const formIcon = icon(
	'M3 9h5v6H3zM9.5 9h5v6h-5zM11 10.5v3h2v-3zM16 9h5v6h-5z'
);
export const playerIcon = icon(
	'M12 4a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7ZM12 5.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5 20v-2.5A4.5 4.5 0 0 1 9.5 13h5a4.5 4.5 0 0 1 4.5 4.5V20h-1.5v-2.5a3 3 0 0 0-3-3h-5a3 3 0 0 0-3 3V20z'
);
export const standingsIcon = icon(
	'M4 5h16v1.5H4zM4 9h2v1.5H4zM8 9h8v1.5H8zM18 9h2v1.5h-2zM4 13h2v1.5H4zM8 13h8v1.5H8zM18 13h2v1.5h-2zM4 17h2v1.5H4zM8 17h8v1.5H8zM18 17h2v1.5h-2z'
);
