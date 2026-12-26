import {
	InspectorControls,
	useBlockEditContext,
} from '@wordpress/block-editor';
import { getBlockType } from '@wordpress/blocks';
/* eslint-disable @wordpress/no-unsafe-wp-apis -- the settings panel of core blocks has no other name. */
import {
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
/* eslint-enable @wordpress/no-unsafe-wp-apis */
import { useViewportMatch } from '@wordpress/compose';
import { createContext, useContext } from '@wordpress/element';
import { __ } from '@wordpress/i18n';

const SettingsContext = createContext( {} );

/**
 * A panel of settings in the sidebar, each of which can be reset.
 *
 * @param {Object}   props
 * @param {string}   props.label         Title of the panel.
 * @param {Object}   props.attributes    Block attributes.
 * @param {Function} props.setAttributes Changes the block attributes.
 * @param {Element}  props.children      `SettingsItem` elements.
 */
export function SettingsPanel( {
	label = __( 'Settings', 'gaffr' ),
	attributes,
	setAttributes,
	children,
} ) {
	const isMobile = useViewportMatch( 'medium', '<' );
	return (
		<InspectorControls>
			<ToolsPanel
				label={ label }
				resetAll={ ( filters = [] ) =>
					setAttributes(
						filters.reduce(
							( changes, filter ) => ( {
								...changes,
								...filter( { ...attributes, ...changes } ),
							} ),
							{}
						)
					)
				}
				dropdownMenuProps={
					isMobile
						? {}
						: {
								popoverProps: {
									placement: 'left-start',
									offset: 259,
								},
							}
				}
			>
				<SettingsContext.Provider
					value={ { attributes, setAttributes } }
				>
					{ children }
				</SettingsContext.Provider>
			</ToolsPanel>
		</InspectorControls>
	);
}

/**
 * One setting in a `SettingsPanel`. Resets to the default in block.json.
 *
 * A setting that shares an attribute with others passes `hasValue` and `reset`
 * instead of `attribute`.
 *
 * @param {Object}   props
 * @param {string}   props.label            Name in the panel's menu.
 * @param {string}   props.attribute        Name of the attribute it changes.
 * @param {boolean}  props.isShownByDefault Whether it shows before it is changed.
 * @param {Function} props.hasValue         Gets the attributes. Returns whether the
 *                                          setting was changed.
 * @param {Function} props.reset            Gets the attributes. Returns the changes that
 *                                          reset the setting. It may only use what it
 *                                          gets, since the panel keeps the first one.
 * @param {Element}  props.children         The control.
 */
export function SettingsItem( {
	label,
	attribute,
	isShownByDefault = true,
	hasValue,
	reset,
	children,
} ) {
	const { name } = useBlockEditContext();
	const { attributes, setAttributes } = useContext( SettingsContext );
	const fallback = getBlockType( name )?.attributes[ attribute ]?.default;
	const getReset = reset ?? ( () => ( { [ attribute ]: fallback } ) );
	return (
		<ToolsPanelItem
			label={ label }
			isShownByDefault={ isShownByDefault }
			hasValue={ () =>
				hasValue
					? hasValue( attributes )
					: attributes[ attribute ] !== fallback
			}
			onDeselect={ () => setAttributes( getReset( attributes ) ) }
			resetAllFilter={ getReset }
		>
			{ children }
		</ToolsPanelItem>
	);
}
