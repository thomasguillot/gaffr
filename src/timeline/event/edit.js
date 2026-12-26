import { BlockControls, useBlockProps } from '@wordpress/block-editor';
import { ToolbarDropdownMenu } from '@wordpress/components';
import { decodeEntities } from '@wordpress/html-entities';
import { __, isRTL } from '@wordpress/i18n';
import { justifyCenter, justifyLeft, justifyRight } from '@wordpress/icons';

import { useScoreboardNames } from '../../shared/follow';
import { KindChip } from '../../shared/kinds';
import { Text, useRemoveWhenEmpty } from '../../shared/text';
import { TypeMenu } from '../../shared/type-menu';

const getSides = () => [
	{
		value: 'home',
		title: __( 'Home team', 'gaffr' ),
		icon: isRTL() ? justifyRight : justifyLeft,
	},
	{ value: '', title: __( 'Both teams', 'gaffr' ), icon: justifyCenter },
	{
		value: 'away',
		title: __( 'Away team', 'gaffr' ),
		icon: isRTL() ? justifyLeft : justifyRight,
	},
];

export default function Edit( {
	attributes,
	setAttributes,
	clientId,
	context,
	isSelected,
} ) {
	const { minute, kind, side, text } = attributes;
	const labels = context[ 'gaffr/kindLabels' ];
	const names = useScoreboardNames();
	const team =
		side === 'home'
			? context[ 'gaffr/homeName' ] || names.home || __( 'Home', 'gaffr' )
			: context[ 'gaffr/awayName' ] ||
				names.away ||
				__( 'Away', 'gaffr' );
	const sides = getSides();
	const onRemove = useRemoveWhenEmpty( clientId, [ minute, kind, text ] );

	return (
		<li
			{ ...useBlockProps( {
				className:
					'gaffr-timeline__event gaffr-timeline__event--' +
					( side || 'none' ),
			} ) }
		>
			<BlockControls group="block">
				<TypeMenu
					value={ kind }
					labels={ labels }
					sport={ context[ 'gaffr/sport' ] }
					onChange={ ( value ) => setAttributes( { kind: value } ) }
				/>
				<ToolbarDropdownMenu
					icon={ sides.find( ( { value } ) => value === side )?.icon }
					label={ __( 'Change team', 'gaffr' ) }
					controls={ sides.map( ( { value, ...control } ) => ( {
						...control,
						role: 'menuitemradio',
						isActive: value === side,
						onClick: () => setAttributes( { side: value } ),
					} ) ) }
				/>
			</BlockControls>
			<Text
				identifier="minute"
				className="gaffr-timeline__minute"
				label={ __( 'Minute', 'gaffr' ) }
				placeholder={ __( '12’', 'gaffr' ) }
				value={ minute }
				onChange={ ( value ) => setAttributes( { minute: value } ) }
				onRemove={ onRemove }
			/>
			<div className="gaffr-timeline__body">
				{ side && (
					<span className="gaffr-timeline__team gaffr-visually-hidden">
						{ decodeEntities( team ) + ': ' }
					</span>
				) }
				<KindChip slug={ kind } labels={ labels } />
				{ ( text || side || ! kind || isSelected ) && (
					<Text
						identifier="text"
						className="gaffr-timeline__text"
						label={ __( 'What happened', 'gaffr' ) }
						value={ text }
						onChange={ ( value ) =>
							setAttributes( { text: value } )
						}
						onRemove={ onRemove }
					/>
				) }
			</div>
		</li>
	);
}
