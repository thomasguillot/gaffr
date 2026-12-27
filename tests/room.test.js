import { describe, expect, it } from 'vitest';

import { getSoccerColumns } from '../src/standings/columns';
import { getRoomClasses, getTextSizes, getWidth } from '../src/standings/room';

const read = ( columns ) =>
	Object.fromEntries(
		Object.entries( getRoomClasses( columns ).columns ).map(
			( [ key, name ] ) => [ key, Number( name.split( '--' )[ 1 ] ?? 0 ) ]
		)
	);
const without = ( ...keys ) =>
	getSoccerColumns().filter( ( [ key ] ) => ! keys.includes( key ) );

// The same tables as in tests/php/standings-test.php.
describe( 'room for the columns of a table', () => {
	it( 'is there for the points first, and for the goals last', () => {
		expect( read( getSoccerColumns() ) ).toEqual( {
			played: 14,
			won: 28,
			drawn: 28,
			lost: 28,
			for: 32,
			against: 32,
			difference: 13,
			points: 0,
		} );
		expect( getRoomClasses( getSoccerColumns() ).form ).toBe(
			' gaffr-standings__table--form-38'
		);
	} );

	it( 'goes to the next columns when some are off', () => {
		expect( read( without( 'difference' ) ) ).toEqual( {
			played: 13,
			won: 24,
			drawn: 24,
			lost: 24,
			for: 30,
			against: 30,
			points: 0,
		} );
		expect( read( without( 'points', 'won', 'for' ) ).difference ).toBe(
			0
		);
		expect( getRoomClasses( [] ).columns ).toEqual( {} );
	} );

	it( 'takes the longest text for the size of a column with text', () => {
		const columns = [
			[ 'sport-team', 'Team', 'Team', 20, true ],
			[ 'played', 'P', 'Played', null ],
			[ 'points', 'Pts', 'Points', null ],
		];
		const rows = [ { 'sport-team': 'Quillgate Racing' }, {} ];
		const sizes = getTextSizes( columns, rows, {}, ( text ) => text ?? '' );
		expect( sizes ).toEqual( { 'sport-team': 4 } );
		const { columns: classes, widths } = getRoomClasses(
			columns,
			{},
			sizes
		);
		expect( widths[ 'sport-team' ] ).toBe( getWidth( 6 ) );
		expect( classes ).toEqual( {
			'sport-team': ` gaffr-standings__room--${ getWidth( 6 ) } is-text`,
			played: ` gaffr-standings__room--${ getWidth( 2 ) }`,
			points: '',
		} );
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
			played: 14,
			goals: 30,
			'sport-bonus': 21,
			'sport-extra': 24,
			'sport-first': 13,
			points: 0,
		} );
	} );

	it.each( [
		[ 3, {}, 14 ],
		[ 3, { movement: true }, 15 ],
		[ 3, { crests: true }, 17 ],
		[ 3, { movement: true, crests: true }, 18 ],
		[ 6, { movement: true, crests: true }, 30 ],
		[ 8, { movement: true, form: true }, 40 ],
		[ 40, {}, 60 ],
	] )(
		'takes what is next to %d columns into account: %o',
		( count, extras, width ) => {
			expect( getWidth( count, extras ) ).toBe( width );
		}
	);
} );
