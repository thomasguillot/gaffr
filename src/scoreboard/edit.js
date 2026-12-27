import {
	BlockControls,
	MediaUpload,
	MediaUploadCheck,
	RichText,
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	Icon,
	Notice,
	TextControl,
	ToggleControl,
	ToolbarButton,
	ToolbarGroup,
	Tooltip,
} from '@wordpress/components';
import { useInstanceId, useMergeRefs } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import { useRef } from '@wordpress/element';
import { decodeEntities } from '@wordpress/html-entities';
import { __ } from '@wordpress/i18n';
import { image as imageIcon } from '@wordpress/icons';
import { displayShortcut, isKeyboardEvent } from '@wordpress/keycodes';
import { store as noticesStore } from '@wordpress/notices';

import { EMPTY } from './score';
import { fromLines, toLines } from './scorers';
import useLinkedScore from './use-linked-score';
import ChoiceMenu from '../shared/choice-menu';
import {
	getFollowedId,
	useKeepWhenRemoved,
	useLinkedTeams,
} from '../shared/follow';
import { toImage } from '../shared/image';
import ImageToolbar from '../shared/image-toolbar';
import { SettingsItem, SettingsPanel } from '../shared/settings-panel';
import { toText } from '../shared/lineups';
import { getScoreboardFit } from '../shared/scoreboard-fit';
import SourceMenu, { useLiveblogIds } from '../shared/source-menu';
import { Text } from '../shared/text';
import useActiveCell from '../shared/use-active-cell';
import useTabWithin from '../shared/use-tab-within';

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
			<ChoiceMenu
				text={ states[ value ] }
				label={ __( 'Change status', 'gaffr' ) }
				value={ value }
				choices={ Object.entries( states ).map(
					( [ state, label ] ) => ( { value: state, label } )
				) }
				onChange={ onChange }
			/>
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

function Scorers( {
	side,
	label,
	value,
	onChange,
	isWaiting,
	placeholder = __( 'Scorers', 'gaffr' ),
	isManual,
	...props
} ) {
	const id = useInstanceId( Scorers, 'gaffr-scorers' );
	const className =
		'gaffr-scoreboard__scorers gaffr-scoreboard__scorers--' +
		side +
		( isManual ? ' is-manual' : '' );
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
			{ ...props }
		/>
	);
}

export default function Edit( {
	attributes,
	setAttributes,
	isSelected,
	context,
} ) {
	const { showCompetition, showScorers, showVenue } = attributes;
	const { postId } = context;
	const ids = useLiveblogIds();
	const followedId = postId ? getFollowedId( attributes, ids ) : '';
	const isLinked = ids.includes( followedId );
	const teams = useLinkedTeams( followedId );
	const linked = useLinkedScore( postId, followedId, getScore( attributes ) );
	// Without its live blog, a scoreboard still shows what it had.
	const isKept = ! isLinked && !! followedId && linked.hasScore;
	const values = isLinked || isKept ? linked.score : attributes;
	const { homeScore, awayScore } = values;
	const { state } = isLinked || isKept ? linked.counted : attributes;
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );
	const getTyped = () => ( { ...getScore( values ), state, liveblogId: '' } );
	// Nothing would end the match on a scoreboard without its live blog.
	const getLast = () => ( {
		...getTyped(),
		...( state === 'live' && {
			state: 'ended',
			status:
				values.status === linked.counted.late
					? __( 'Ended', 'gaffr' )
					: values.status,
		} ),
	} );
	const setValue = ( key ) => ( value ) => {
		if ( isLinked ) {
			linked.change( { [ key ]: value } );
		} else {
			setAttributes( {
				...( isKept ? getLast() : {} ),
				[ key ]: value,
			} );
		}
	};
	const latestAttributes = useRef();
	latestAttributes.current = attributes;
	const { __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );
	useKeepWhenRemoved( followedId, ids, ( left ) => {
		const change = ( changes ) => {
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( changes );
		};
		const typed = linked.isLoaded
			? { ...getLast(), source: left.length ? 'manual' : '' }
			: { liveblogId: followedId };
		change( typed );
		return () => {
			const isUntouched = Object.keys( typed ).every(
				( key ) => latestAttributes.current[ key ] === typed[ key ]
			);
			if ( isUntouched ) {
				change(
					Object.fromEntries(
						Object.keys( typed ).map( ( key ) => [
							key,
							attributes[ key ],
						] )
					)
				);
			}
		};
	} );
	const { createNotice } = useDispatch( noticesStore );
	const hasScore = homeScore !== '' || awayScore !== '';
	const { activeCell, setActiveCell } = useActiveCell( isSelected );
	const isPreview = useSelect(
		( select ) => !! select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);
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

	const blockRef = useRef();
	const blockProps = useBlockProps( {
		ref: useMergeRefs( [ useTabWithin(), blockRef ] ),
		className: 'is-' + state,
		'data-gaffr-fit':
			getScoreboardFit(
				[
					teams?.home.name ||
						toText( attributes.homeName ) ||
						sides.home.name,
					teams?.away.name ||
						toText( attributes.awayName ) ||
						sides.away.name,
				],
				toText( homeScore ) + toText( awayScore )
			) || undefined,
	} );

	const setLiveblog = ( id ) =>
		setAttributes(
			id
				? {
						...EMPTY,
						source: '',
						// The first one needs no link, and stays the choice when the
						// live blog is replaced by another.
						liveblogId: id === ids[ 0 ] ? '' : id,
					}
				: { ...getTyped(), source: 'manual' }
		);

	const save = async () => {
		if ( await linked.save() ) {
			createNotice( 'info', __( 'Score updated.', 'gaffr' ), {
				type: 'snackbar',
			} );
		}
	};

	const followAgain = async () => {
		// The button goes away, and focus would go with it.
		blockRef.current.focus();
		if ( await linked.followAgain() ) {
			if ( linked.manual.some( ( key ) => attributes[ key ].length ) ) {
				setAttributes( EMPTY );
			}
			createNotice(
				'info',
				__(
					'The scoreboard shows the values of the live blog.',
					'gaffr'
				),
				{ type: 'snackbar' }
			);
		}
	};

	const onKeyDown = ( event ) => {
		if ( isLinked && isKeyboardEvent.primary( event, 'Enter' ) ) {
			event.preventDefault();
			event.stopPropagation();
			save();
		}
	};

	const getManualProps = ( key ) => {
		if ( ! isLinked ) {
			return {};
		}
		const counted = linked.counted[ key ];
		const isManual = linked.manual.includes( key );
		return {
			isManual,
			placeholder:
				( Array.isArray( counted )
					? counted.map( ( { text } ) => text ).join( ', ' )
					: counted ) || undefined,
			title: isManual
				? __(
						'Entered manually. Empty the field to use the live blog.',
						'gaffr'
					)
				: undefined,
		};
	};

	const getSide = ( key ) => (
		<div
			className={
				'gaffr-scoreboard__side gaffr-scoreboard__side--' + key
			}
		>
			{ ( ! isPreview || attributes[ key + 'Crest' ]?.url ) && (
				<Crest
					value={
						attributes[ key + 'Crest' ]?.url
							? attributes[ key + 'Crest' ]
							: teams?.[ key ].crest
					}
					onChange={ set( key + 'Crest' ) }
					onActivate={ () => setActiveCell( key + 'Crest' ) }
					isActive={ activeCell === key + 'Crest' }
					labels={ sides[ key ] }
				/>
			) }
			{ teams ? (
				<span
					className="gaffr-scoreboard__name"
					title={ __(
						'From the competition of the live blog.',
						'gaffr'
					) }
				>
					{ teams[ key ].name }
				</span>
			) : (
				<Text
					identifier={ key + 'Name' }
					className="gaffr-scoreboard__name"
					label={ sides[ key ].name }
					value={ attributes[ key + 'Name' ] }
					onChange={ set( key + 'Name' ) }
				/>
			) }
		</div>
	);

	const getValue = ( key, { className = '', ...props } ) => {
		const { isManual, placeholder, title } = getManualProps( key );
		return (
			<Text
				className={ className + ( isManual ? ' is-manual' : '' ) }
				value={ values[ key ] }
				onChange={ setValue( key ) }
				title={ title }
				{ ...props }
				placeholder={ decodeEntities(
					placeholder ?? props.placeholder ?? props.label
				) }
			/>
		);
	};

	const getDigits = ( key ) =>
		getValue( key + 'Score', {
			className: 'gaffr-scoreboard__digits',
			label: sides[ key ].score,
			placeholder: '0',
		} );

	const getScorers = ( key ) => (
		<Scorers
			side={ key }
			label={ sides[ key ].scorers }
			value={ values[ key + 'Scorers' ] }
			onChange={ setValue( key + 'Scorers' ) }
			{ ...getManualProps( key + 'Scorers' ) }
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
						{ linked.manual.length > 0 && (
							<ToolbarButton
								disabled={
									! linked.isLoaded || linked.isSaving
								}
								accessibleWhenDisabled
								onClick={ followAgain }
							>
								{ __( 'Use Live Blog', 'gaffr' ) }
							</ToolbarButton>
						) }
					</ToolbarGroup>
				</BlockControls>
			) }
			{ activeCell && (
				<ImageToolbar
					value={ attributes[ activeCell ] }
					onChange={ set( activeCell ) }
					addLabel={ __( 'Add crest', 'gaffr' ) }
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

	const board = (
		<>
			{ showCompetition && (
				<Text
					identifier="competition"
					tagName="p"
					className="gaffr-scoreboard__competition"
					label={ __( 'Competition', 'gaffr' ) }
					placeholder={ teams?.title }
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
						{ state === 'live' &&
							values.status !== __( 'Paused', 'gaffr' ) && (
								<span className="gaffr-scoreboard__dot" />
							) }
						{ getValue( 'status', {
							label: __( 'Minute or result', 'gaffr' ),
						} ) }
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
			<SourceMenu
				value={ isLinked ? followedId : '' }
				onChange={ setLiveblog }
			/>
			{ controls }
			<div
				{ ...blockProps }
				onKeyDownCapture={ onKeyDown }
				onFocusCapture={ () => setActiveCell( null ) }
			>
				{ board }
			</div>
		</>
	);
}
