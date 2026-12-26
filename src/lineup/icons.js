import { Path, Rect, SVG } from '@wordpress/primitives';

export const captainIcon = (
	<SVG
		viewBox="0 0 24 24"
		xmlns="http://www.w3.org/2000/svg"
		style={ { fill: 'none' } }
		stroke="currentColor"
		strokeWidth="1.5"
	>
		<Rect x="4.75" y="5.75" width="14.5" height="12.5" rx="1.25" />
		<Path d="M14.12 9.88a3 3 0 1 0 0 4.24" />
	</SVG>
);
