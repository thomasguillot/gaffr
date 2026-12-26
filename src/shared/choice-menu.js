import {
	MenuGroup,
	MenuItemsChoice,
	ToolbarDropdownMenu,
} from '@wordpress/components';

/**
 * A menu in the block toolbar that shows the current choice with a check.
 *
 * Any other prop goes to `ToolbarDropdownMenu`, such as `label` and `text`.
 *
 * @param {Object}   props
 * @param {string}   props.value     Value of the current choice.
 * @param {Object[]} props.choices   Choices: value and label.
 * @param {Function} props.onChange  Called with the value of another choice.
 * @param {Function} props.toggleRef Ref for the button. Optional.
 * @param {Function} props.children  Gets a function that closes the menu. Returns
 *                                   what to show after the choices. Optional.
 */
export default function ChoiceMenu( {
	value,
	choices,
	onChange,
	toggleRef,
	children,
	...props
} ) {
	return (
		<ToolbarDropdownMenu ref={ toggleRef } icon={ null } { ...props }>
			{ ( { onClose } ) => (
				<>
					<MenuGroup>
						<MenuItemsChoice
							choices={ choices }
							value={ value }
							onSelect={ ( next ) => {
								onClose();
								onChange( next );
							} }
						/>
					</MenuGroup>
					{ children?.( onClose ) }
				</>
			) }
		</ToolbarDropdownMenu>
	);
}
