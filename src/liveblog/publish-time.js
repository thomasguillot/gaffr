import { Button, DateTimePicker, Dropdown } from '@wordpress/components';
import { dateI18n, getDate, getSettings } from '@wordpress/date';
import { __ } from '@wordpress/i18n';
import { scheduled } from '@wordpress/icons';

/**
 * Changes when an entry was published, which sets its place in the feed.
 *
 * @param {Object}   props
 * @param {number}   props.value    Unix timestamp.
 * @param {Function} props.onChange Called with the new timestamp.
 */
export default function PublishTime( { value, onChange } ) {
	const { formats } = getSettings();
	const is12Hour = /a/i.test( formats.time.replace( /\\./g, '' ) );
	return (
		<Dropdown
			popoverProps={ { placement: 'bottom-start' } }
			renderToggle={ ( { isOpen, onToggle } ) => (
				<Button
					__next40pxDefaultSize
					icon={ scheduled }
					label={ __( 'Change publishing time', 'gaffr' ) }
					aria-expanded={ isOpen }
					onClick={ onToggle }
				/>
			) }
			renderContent={ () => (
				<DateTimePicker
					currentDate={ dateI18n( 'Y-m-d\\TH:i:s', value * 1000 ) }
					is12Hour={ is12Hour }
					onChange={ ( date ) =>
						// In the time zone of the site, like the picker.
						onChange(
							Math.floor( getDate( date ).getTime() / 1000 )
						)
					}
				/>
			) }
		/>
	);
}
