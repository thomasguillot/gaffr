import apiFetch from '@wordpress/api-fetch';
import {
	BlockControls,
	MediaUpload,
	MediaUploadCheck,
	RichText,
	Warning,
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	Icon,
	MenuGroup,
	MenuItemsChoice,
	Notice,
	TextControl,
	ToggleControl,
	ToolbarButton,
	ToolbarDropdownMenu,
	ToolbarGroup,
	Tooltip,
} from '@wordpress/components';
import { useInstanceId, useMergeRefs } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { image as imageIcon } from '@wordpress/icons';
import { displayShortcut, isKeyboardEvent } from '@wordpress/keycodes';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs } from '@wordpress/url';

import { fromLines, toLines } from './scorers';
import useLinkedScore from './use-linked-score';
import { toImage } from '../shared/image';
import ImageToolbar from '../shared/image-toolbar';
import { SettingsItem, SettingsPanel } from '../shared/settings-panel';
import SourceMenu, { useLiveblogIds } from '../shared/source-menu';
import { Text } from '../shared/text';
import useActiveCell from '../shared/use-active-cell';
import useTabWithin from '../shared/use-tab-within';

const STATES = {
	'not-started': 'scheduled',
	live: 'live',
	paused: 'live',
	ended: 'ended',
};

const getScore = ( {
	homeScore,
	awayScore,
	status,
	homeScorers,
	awayScorers,
} ) => ( { homeScore, awayScore, status, homeScorers, awayScorers } );

function StateMenu( { value, onChange } ) {
	const states = {
		scheduled: __( 'Not started', 'gaffr' ),
		live: __( 'Live', 'gaffr' ),
		ended: __( 'Ended', 'gaffr' ),
	};
	return (
		<BlockControls group="block">
			<ToolbarDropdownMenu
				icon={ null }
				text={ states[ value ] }
				label={ __( 'Change state', 'gaffr' ) }
			>
				{ ( { onClose } ) => (
					<MenuGroup>
						<MenuItemsChoice
							choices={ Object.entries( states ).map(
								( [ state, label ] ) => ( {
									value: state,
									label,
								} )
							) }
							value={ value }
							onSelect={ ( state ) => {
								onClose();
								onChange( state );
							} }
						/>
					</MenuGroup>
				) }
			</ToolbarDropdownMenu>
		</BlockControls>
	);
}

function Crest( { value, onChange, onActivate, isActive, labels } ) {
	const hasImage = !! value?.url;
	const buttonRef = useRef();
	const content = hasImage ? (
		<img className="gaffr-scoreboard__crest" src={ value.url } alt="" />
	) : (
		<span className="gaffr-scoreboard__crest gaffr-scoreboard__crest--empty">
			<Icon icon={ imageIcon } />
		</span>
	);
	const getButton = ( open ) => (
		<Button
			ref={ buttonRef }
			className={
				'gaffr-scoreboard__crest-button' +
				( isActive ? ' is-active' : '' )
			}
			label={ hasImage ? labels.crest : labels.addCrest }
			showTooltip={ ! hasImage }
			onFocus={ onActivate }
			onClick={ hasImage ? onActivate : open }
		>
			{ content }
		</Button>
	);
	return (
		<MediaUploadCheck fallback={ hasImage ? getButton() : content }>
			<MediaUpload
				allowedTypes={ [ 'image' ] }
				value={ value?.id }
				onSelect={ ( media ) => {
					const image = toImage( media );
					if ( image ) {
						onChange( image );
					}
				} }
				onClose={ () => buttonRef.current?.focus() }
				render={ ( { open } ) => getButton( open ) }
			/>
		</MediaUploadCheck>
	);
}

function Scorers( { side, label, value, onChange, isWaiting } ) {
	const id = useInstanceId( Scorers, 'gaffr-scorers' );
	const className =
		'gaffr-scoreboard__scorers gaffr-scoreboard__scorers--' + side;
	const placeholder = __( 'Scorers', 'gaffr' );
	const html = toLines( value );

	if ( isWaiting ) {
		const reason = __(
			'You can edit the scorers once the score has loaded.',
			'gaffr'
		);
		return (
			<div className={ className }>
				<Tooltip text={ reason }>
					<div
						role="textbox"
						tabIndex={ 0 }
						aria-readonly="true"
						aria-multiline="true"
						aria-label={ label }
						aria-describedby={ id }
						className={
							html ? undefined : 'gaffr-scoreboard__placeholder'
						}
						dangerouslySetInnerHTML={ {
							__html: html || placeholder,
						} }
					/>
				</Tooltip>
				<span id={ id } hidden>
					{ reason }
				</span>
			</div>
		);
	}
	return (
		<RichText
			identifier={ id }
			tagName="div"
			className={ className }
			allowedFormats={ [] }
			withoutInteractiveFormatting
			aria-label={ label }
			placeholder={ placeholder }
			value={ html }
			onChange={ ( lines ) => onChange( fromLines( lines ) ) }
		/>
	);
}

export default function Edit( {
	attributes,
	setAttributes,
	isSelected,
	context,
} ) {
	const { liveblogId, showCompetition, showScorers, showVenue } = attributes;
	const { postId } = context;
	const ids = useLiveblogIds();
	const isLinked = !! ( postId && liveblogId );
	const linked = useLinkedScore(
		postId,
		isLinked ? liveblogId : '',
		getScore( attributes )
	);
	const values = isLinked ? linked.score : attributes;
	const { homeScore, awayScore } = values;
	const state = isLinked ? STATES[ linked.status ] : attributes.state;
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );
	const setValue = ( key ) => ( value ) =>
		( isLinked ? linked.change : setAttributes )( { [ key ]: value } );
	const { createNotice } = useDispatch( noticesStore );
	const hasScore = homeScore !== '' || awayScore !== '';
	const { activeCell, setActiveCell } = useActiveCell( isSelected );
	const isPreview = useSelect(
		( select ) => !! select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);
	const blockRef = useRef();
	const blockProps = useBlockProps( {
		ref: useMergeRefs( [ useTabWithin(), blockRef ] ),
		className: 'is-' + state,
	} );

	const setLiveblog = async ( id ) => {
		if ( ! id ) {
			setAttributes( { ...getScore( values ), liveblogId: '' } );
			return;
		}
		const path = '/gaffr/v1/liveblogs/' + postId + '/' + id;
		try {
			const { score } = await apiFetch( {
				// Only the score is needed, not the entries.
				path: addQueryArgs( path, {
					since: Math.floor( Date.now() / 1000 ),
				} ),
			} );
			if ( ! score ) {
				await apiFetch( {
					path,
					method: 'PUT',
					data: { score: getScore( values ) },
				} );
			}
			setAttributes( { liveblogId: id } );
		} catch ( failure ) {
			createNotice( 'error', failure.message, { type: 'snackbar' } );
		}
	};

	const save = async () => {
		if ( await linked.save() ) {
			createNotice( 'info', __( 'Score updated.', 'gaffr' ), {
				type: 'snackbar',
			} );
		}
	};

	const onKeyDown = ( event ) => {
		if ( isLinked && isKeyboardEvent.primary( event, 'Enter' ) ) {
			event.preventDefault();
			event.stopPropagation();
			save();
		}
	};

	const isMissing = isLinked && ! ids.includes( liveblogId );

	const sides = {
		home: {
			name: __( 'Home team', 'gaffr' ),
			crest: __( 'Home crest', 'gaffr' ),
			addCrest: __( 'Add home crest', 'gaffr' ),
			score: __( 'Home score', 'gaffr' ),
			scorers: __( 'Home scorers', 'gaffr' ),
		},
		away: {
			name: __( 'Away team', 'gaffr' ),
			crest: __( 'Away crest', 'gaffr' ),
			addCrest: __( 'Add away crest', 'gaffr' ),
			score: __( 'Away score', 'gaffr' ),
			scorers: __( 'Away scorers', 'gaffr' ),
		},
	};

	const getSide = ( key ) => (
		<div
			className={
				'gaffr-scoreboard__side gaffr-scoreboard__side--' + key
			}
		>
			{ ( ! isPreview || attributes[ key + 'Crest' ]?.url ) && (
				<Crest
					value={ attributes[ key + 'Crest' ] }
					onChange={ set( key + 'Crest' ) }
					onActivate={ () => setActiveCell( key + 'Crest' ) }
					isActive={ activeCell === key + 'Crest' }
					labels={ sides[ key ] }
				/>
			) }
			<Text
				identifier={ key + 'Name' }
				className="gaffr-scoreboard__name"
				label={ sides[ key ].name }
				value={ attributes[ key + 'Name' ] }
				onChange={ set( key + 'Name' ) }
			/>
		</div>
	);

	const getDigits = ( key ) => (
		<Text
			className="gaffr-scoreboard__digits"
			label={ sides[ key ].score }
			placeholder="0"
			value={ values[ key + 'Score' ] }
			onChange={ setValue( key + 'Score' ) }
		/>
	);

	const getScorers = ( key ) => (
		<Scorers
			side={ key }
			label={ sides[ key ].scorers }
			value={ values[ key + 'Scorers' ] }
			onChange={ setValue( key + 'Scorers' ) }
			// A change to one scorer sends the whole list, so it has to be the
			// saved one.
			isWaiting={ isLinked && ! linked.isLoaded }
		/>
	);

	const getNotice = ( status, message, label, onClick ) => (
		<Notice
			status={ status }
			isDismissible={ false }
			actions={ [
				{
					label,
					disabled: status !== 'error' && ! linked.isLoaded,
					onClick: () => {
						// The notice goes away, and focus would go with it.
						blockRef.current.focus();
						onClick();
					},
				},
			] }
		>
			{ message }
		</Notice>
	);

	const controls = (
		<>
			{ ! isLinked && (
				<StateMenu value={ state } onChange={ set( 'state' ) } />
			) }
			{ isLinked && (
				<BlockControls group="other">
					<ToolbarGroup>
						<ToolbarButton
							isBusy={ linked.isSaving }
							disabled={
								! linked.isLoaded ||
								! linked.isDirty ||
								linked.isSaving
							}
							accessibleWhenDisabled
							shortcut={ displayShortcut.primary( 'Enter' ) }
							aria-keyshortcuts="Meta+Enter Control+Enter"
							onClick={ save }
						>
							{ __( 'Update Score', 'gaffr' ) }
						</ToolbarButton>
					</ToolbarGroup>
				</BlockControls>
			) }
			{ activeCell && (
				<ImageToolbar
					value={ attributes[ activeCell ] }
					onChange={ set( activeCell ) }
				/>
			) }
			<SettingsPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			>
				<SettingsItem
					attribute="showCompetition"
					label={ __( 'Competition', 'gaffr' ) }
				>
					<ToggleControl
						label={ __( 'Show competition', 'gaffr' ) }
						checked={ showCompetition }
						onChange={ set( 'showCompetition' ) }
					/>
				</SettingsItem>
				<SettingsItem
					attribute="showScorers"
					label={ __( 'Scorers', 'gaffr' ) }
				>
					<ToggleControl
						label={ __( 'Show scorers', 'gaffr' ) }
						checked={ showScorers }
						onChange={ set( 'showScorers' ) }
					/>
				</SettingsItem>
				<SettingsItem
					attribute="showVenue"
					label={ __( 'Venue', 'gaffr' ) }
				>
					<ToggleControl
						label={ __( 'Show venue', 'gaffr' ) }
						checked={ showVenue }
						onChange={ set( 'showVenue' ) }
					/>
				</SettingsItem>
				{ ! hasScore && (
					<SettingsItem
						attribute="versus"
						label={ __( 'Text before kickoff', 'gaffr' ) }
					>
						<TextControl
							__next40pxDefaultSize
							label={ __( 'Text before kickoff', 'gaffr' ) }
							help={ __(
								'Shown between the teams until there is a score.',
								'gaffr'
							) }
							placeholder={ __( 'v', 'gaffr' ) }
							value={ attributes.versus }
							onChange={ set( 'versus' ) }
						/>
					</SettingsItem>
				) }
			</SettingsPanel>
		</>
	);

	const warning = (
		<Warning
			actions={ [
				<Button
					key="manual"
					__next40pxDefaultSize
					variant="primary"
					disabled={ ! linked.isLoaded && ! linked.error }
					accessibleWhenDisabled
					onClick={ () => {
						setLiveblog( '' );
						blockRef.current.focus();
					} }
				>
					{ __( 'Enter Score Manually', 'gaffr' ) }
				</Button>,
			] }
		>
			{ __(
				'The live blog for this scoreboard is no longer in the post.',
				'gaffr'
			) }
		</Warning>
	);

	const board = (
		<>
			{ showCompetition && (
				<Text
					identifier="competition"
					tagName="p"
					className="gaffr-scoreboard__competition"
					label={ __( 'Competition', 'gaffr' ) }
					value={ attributes.competition }
					onChange={ set( 'competition' ) }
				/>
			) }
			<div className="gaffr-scoreboard__board">
				{ getSide( 'home' ) }
				<div className="gaffr-scoreboard__middle">
					<span className="gaffr-scoreboard__score">
						{ getDigits( 'home' ) }
						<span className="gaffr-scoreboard__separator">–</span>
						{ getDigits( 'away' ) }
					</span>
					<span className="gaffr-scoreboard__status">
						{ state === 'live' && (
							<span className="gaffr-scoreboard__dot" />
						) }
						<Text
							label={ __( 'Status', 'gaffr' ) }
							value={ values.status }
							onChange={ setValue( 'status' ) }
						/>
					</span>
				</div>
				{ getSide( 'away' ) }
			</div>
			{ showScorers && (
				<div className="gaffr-scoreboard__details">
					{ getScorers( 'home' ) }
					{ getScorers( 'away' ) }
				</div>
			) }
			{ showVenue && (
				<Text
					identifier="venue"
					tagName="p"
					className="gaffr-scoreboard__venue"
					label={ __( 'Venue', 'gaffr' ) }
					value={ attributes.venue }
					onChange={ set( 'venue' ) }
				/>
			) }
			{ isLinked &&
				linked.error &&
				getNotice(
					'error',
					linked.error,
					__( 'Try Again', 'gaffr' ),
					linked.isLoaded && linked.isDirty ? save : linked.reload
				) }
			{ isLinked &&
				! linked.error &&
				linked.isDirty &&
				getNotice(
					'warning',
					__( 'Readers do not see your changes yet.', 'gaffr' ),
					__( 'Update Score', 'gaffr' ),
					save
				) }
		</>
	);

	return (
		<>
			<SourceMenu value={ liveblogId } onChange={ setLiveblog } />
			{ ! isMissing && controls }
			<div
				{ ...blockProps }
				onKeyDownCapture={ onKeyDown }
				onFocusCapture={ () => setActiveCell( null ) }
			>
				{ isMissing ? warning : board }
			</div>
		</>
	);
}
