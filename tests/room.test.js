import { describe, expect, it } from 'vitest';

import { getSoccerColumns } from '../src/standings/columns';
import { getRoom } from '../src/standings/room';

const read = ( columns ) =>
	Object.fromEntries(
		Object.entries( getRoom( columns ).classes ).map( ( [ key, name ] ) => [
			key,
			Number( name.split( '--' )[ 1 ] ?? 1 ),
		] )
	);
const without = ( ...keys ) =>
	getSoccerColumns().filter( ( [ key ] ) => ! keys.includes( key ) );

// The same tables as in tests/php/standings-test.php.
describe( 'room for the columns of a table', () => {
	it( 'is there for the points first, and for the goals last', () => {
		expect( read( getSoccerColumns() ) ).toEqual( {
			played: 3,
			won: 6,
			drawn: 6,
			lost: 6,
			for: 8,
			against: 8,
			difference: 2,
			points: 1,
		} );
		expect( getRoom( getSoccerColumns() ).room ).toBe( 8 );
	} );

	it( 'goes to the next columns when some are off', () => {
		expect( read( without( 'difference' ) ) ).toEqual( {
			played: 2,
			won: 5,
			drawn: 5,
			lost: 5,
			for: 7,
			against: 7,
			points: 1,
		} );
		expect( read( without( 'points', 'won', 'for' ) ).difference ).toBe(
			1
		);
		expect( getRoom( [] ) ).toEqual( { classes: {}, room: 0 } );
	} );

	it( 'follows the priority of a column of another sport', () => {
		const columns = [
			[ 'played', 'P', 'Played', null ],
			[ 'goals', 'G', 'Goals', null ],
			[ 'sport-bonus', 'BP', 'Bonus points', null ],
			[ 'sport-extra', 'X', 'Extra', null ],
			[ 'sport-first', 'F', 'First', 95 ],
			[ 'points', 'Pts', 'Points', 5 ],
		];
		expect( read( columns ) ).toEqual( {
			played: 3,
			goals: 7,
			'sport-bonus': 4,
			'sport-extra': 5,
			'sport-first': 2,
			points: 1,
		} );
	} );
} );
