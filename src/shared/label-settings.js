import { InspectorControls } from '@wordpress/block-editor';
import { BaseControl, TextControl } from '@wordpress/components';
import { __ } from '@wordpress/i18n';

import { getSportKinds } from './sports';

/**
 * A group of text fields in the Advanced panel that rename things.
 *
 * @param {Object}   props
 * @param {string}   props.title  Title of the group.
 * @param {string}   props.help   Text under the title. Optional.
 * @param {Object[]} props.fields Props for each `TextControl`, with a key.
 */
export function LabelSettings( { title, help, fields } ) {
	return (
		<InspectorControls group="advanced">
			<fieldset>
				<div>
					<BaseControl.VisualLabel as="legend">
						{ title }
					</BaseControl.VisualLabel>
					{ help && <p>{ help }</p> }
				</div>
				{ fields.map( ( { key, ...field } ) => (
					<TextControl
						__next40pxDefaultSize
						key={ key }
						{ ...field }
					/>
				) ) }
			</fieldset>
		</InspectorControls>
	);
}

/**
 * Renames the types of entries and events.
 *
 * @param {Object}   props
 * @param {Object}   props.labels   Replacement labels, keyed by slug.
 * @param {string}   props.sport    Slug of the sport.
 * @param {Function} props.onChange Called with a slug and its new label.
 * @param {Function} props.onBlur   Called with a slug when its field loses focus.
 *                                  Optional.
 * @param {string}   props.help     Text under the title. Optional.
 */
export function TypeLabelSettings( { labels, sport, onChange, onBlur, help } ) {
	return (
		<LabelSettings
			title={ __( 'Type labels', 'gaffr' ) }
			help={ help }
			fields={ getSportKinds( sport ).map( ( { slug, label } ) => ( {
				key: slug,
				label,
				placeholder: label,
				value: labels[ slug ] ?? '',
				onChange: ( value ) => onChange( slug, value ),
				onBlur: onBlur && ( () => onBlur( slug ) ),
			} ) ) }
		/>
	);
}
