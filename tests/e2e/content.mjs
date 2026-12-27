/**
 * One of each block with everything filled in, for the browser tests.
 */

export const LIVEBLOG = 'e2e-editor-0001';

const players = [ 'Abvell', 'Birch', 'Castorley', 'Dembinski' ].map(
	( name, index ) => ( { number: String( index + 1 ), name } )
);
const teams = { homeName: 'Home Side', awayName: 'Away Side' };

// Name, attributes and inner blocks of each block with everything filled in.
export const FILLED = {
	liveblog: [ { liveblogId: LIVEBLOG } ],
	scoreboard: [
		{
			...teams,
			source: 'manual',
			homeScore: '2',
			awayScore: '1',
			state: 'live',
			status: "67'",
			competition: 'Example League',
			venue: 'Example Park',
			homeScorers: [ { text: "Abvell 12'" }, { text: "Birch 60'" } ],
			awayScorers: [ { text: "Castorley 30'" } ],
		},
	],
	timeline: [
		teams,
		[
			[
				'timeline-event',
				{
					minute: "12'",
					kind: 'goal',
					side: 'home',
					text: 'Abvell, 1–0',
				},
			],
			[ 'timeline-event', { minute: "45'", kind: 'half-time' } ],
			[
				'timeline-event',
				{
					minute: "60'",
					kind: 'red-card',
					side: 'away',
					text: 'Castorley',
				},
			],
		],
	],
	'match-stats': [
		teams,
		[
			[ 'match-stat', { label: 'Shots', home: '9', away: '15' } ],
			[ 'match-stat', { label: 'Possession', home: '58%', away: '42%' } ],
		],
	],
	lineup: [
		{
			teamName: 'Home Side',
			formation: '1-2',
			players,
			bench: players.slice( 0, 2 ),
			coach: 'Whitfield',
		},
	],
	'form-guide': [
		{ teamName: 'Home Side' },
		[
			[
				'form-result',
				{ result: 'win', opponent: 'Away Side', score: '2–1' },
			],
			[ 'form-result', { result: 'loss' } ],
		],
	],
	'player-card': [
		{
			photo: {
				url: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
				alt: '',
			},
			name: 'Abvell',
			number: '9',
			position: 'Forward',
			team: 'Home Side',
		},
		[
			[ 'player-stat', { label: 'Goals', value: '7' } ],
			[ 'player-stat', { label: 'Assists', value: '3' } ],
		],
	],
	standings: [
		{
			caption: 'Example League',
			rows: [ 'Home Side', 'Away Side' ].map( ( team ) => ( {
				team,
				played: '17',
				points: '37',
				zone: 'zone-1',
			} ) ),
			zones: [ { slug: 'zone-1', label: 'Promotion' } ],
		},
	],
};
