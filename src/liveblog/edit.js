import { speak } from '@wordpress/a11y';
import {
	BlockControls,
	BlockSettingsMenuControls,
	store as blockEditorStore,
	useBlockEditingMode,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	MenuItemsChoice,
	Modal,
	Notice,
	Placeholder,
	RangeControl,
	SelectControl,
	Spinner,
	ToggleControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalHStack as HStack,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { placeCaretAtHorizontalEdge } from '@wordpress/dom';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { chevronDownSmall } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';

import Counter from './counter';
import DeletedEntries from './deleted-entries';
import Entry from './entry';
import EntryForm from './entry-form';
import isMinuteForgotten from './forgotten-minute';
import MatchSettings from './match-settings';
import toBlocks, { timeOf } from './export';
import {
	dropUnsent,
	getText,
	isPublished,
	keepUnsent,
	useUnsent,
} from './unsent';
import useLiveblog from './use-liveblog';
import useLiveblogId from './use-liveblog-id';
import useRemovalNotice from './use-removal-notice';
import ChoiceMenu from '../shared/choice-menu';
import {
	useHasBlockFollower,
	useHasTimeline,
	useLineups,
	useTeams,
} from '../shared/follow';
import { liveblogIcon } from '../shared/icons';
import {
	KindChip,
	getExtraFields,
	getKindLabel,
	startsPlay,
} from '../shared/kinds';
import { TypeLabelSettings } from '../shared/label-settings';
import { SettingsItem, SettingsPanel } from '../shared/settings-panel';
import { getSport, getUnit } from '../shared/sports';
import { getServerTime } from '../shared/server-time';
import useLiveblogData from '../shared/use-liveblog-data';
import useTabWithin from '../shared/use-tab-within';

const EMPTY = {
	minute: '',
	kind: '',
	content: '',
	image: 0,
	imageUrl: '',
	imageAlt: '',
	pinned: false,
	team: '',
	player: '',
	playerOff: '',
	value: '',
};

const getStatuses = () => ( {
	'not-started': __( 'Not started', 'gaffr' ),
	live: __( 'Live', 'gaffr' ),
	paused: __( 'Paused', 'gaffr' ),
	ended: __( 'Ended', 'gaffr' ),
} );

const isEmpty = ( { content, minute, kind, image } ) =>
	! ( content || minute || kind || image );

function readDraft( key ) {
	try {
		return {
			...EMPTY,
			...JSON.parse( window.localStorage.getItem( key ) ),
		};
	} catch {
		return EMPTY;
	}
}

function writeDraft( key, draft ) {
	try {
		if ( isEmpty( draft ) ) {
			window.localStorage.removeItem( key );
		} else {
			window.localStorage.setItem( key, JSON.stringify( draft ) );
		}
	} catch {}
}

/**
 * Says who can see the entries, which depends on the post around the block.
 *
 * @param {string} liveblogId Live blog ID.
 */
function useVisibilityMessage( liveblogId ) {
	const post = useSelect(
		( select ) => select( 'core/editor' )?.getCurrentPost?.(),
		[]
	);
	if ( ! post?.id ) {
		return null;
	}
	if ( post.status === 'private' || ( post.password ?? '' ) !== '' ) {
		return __(
			'This post is private or password-protected. Readers have to reload the page to see new entries.',
			'gaffr'
		);
	}
	if ( post.status !== 'publish' ) {
		return __(
			'Readers will see entries once this post is published.',
			'gaffr'
		);
	}
	const content = post.content?.raw ?? post.content ?? '';
	if ( ! content.includes( liveblogId ) && ! /wp:block /.test( content ) ) {
		return __(
			'Readers will see this live blog once you save the post.',
			'gaffr'
		);
	}
	return null;
}

/**
 * Whether the block is in a synced pattern in a post. WordPress lets nobody use
 * anything in there, so no entries can be published.
 *
 * @param {string} clientId Client ID of the block.
 * @return {boolean} Whether it is.
 */
const useIsInPattern = ( clientId ) =>
	useSelect(
		( select ) => {
			const { getBlockEditingMode, getBlockParentsByBlockName } =
				select( blockEditorStore );
			return (
				getBlockEditingMode( clientId ) === 'disabled' &&
				getBlockParentsByBlockName( clientId, 'core/block' ).length > 0
			);
		},
		[ clientId ]
	);

function KindLabels( { labels, sport, onSave } ) {
	// Only what is being typed: the rest may be renamed by someone else meanwhile.
	const [ edits, setEdits ] = useState( {} );
	const save = async ( slug ) => {
		const value = edits[ slug ];
		if ( value === undefined ) {
			return;
		}
		if (
			value !== ( labels[ slug ] ?? '' ) &&
			! ( await onSave( { [ slug ]: value } ) )
		) {
			return;
		}
		setEdits( ( { [ slug ]: current, ...others } ) =>
			current === undefined || current === value
				? others
				: { ...others, [ slug ]: current }
		);
	};
	return (
		<TypeLabelSettings
			labels={ { ...labels, ...edits } }
			sport={ sport }
			help={ __(
				'Changes apply at once, without saving the post.',
				'gaffr'
			) }
			onChange={ ( slug, value ) =>
				setEdits( { ...edits, [ slug ]: value } )
			}
			onBlur={ save }
		/>
	);
}

function UnsentEntry( { item, labels, onRestore } ) {
	const { entry, reason, message } = item;
	let text = __(
		'This entry may not have been published. Check the entries below before you publish it again.',
		'gaffr'
	);
	if ( reason === 'failed' ) {
		text = sprintf(
			/* translators: %s: error message. */
			__( 'This entry is not published yet. %s', 'gaffr' ),
			message
		);
	} else if ( reason === 'replaced' ) {
		text = __( 'The entry you were writing is kept here.', 'gaffr' );
	}
	const summary = [
		getText( entry.minute ),
		getKindLabel( entry.kind, labels ),
		getText( entry.content ) ||
			entry.player ||
			entry.playerOff ||
			entry.imageAlt ||
			( entry.image ? __( 'Image', 'gaffr' ) : '' ),
	]
		.filter( Boolean )
		.join( ' ' );
	return (
		<Notice
			status={ reason === 'replaced' ? 'info' : 'warning' }
			isDismissible={ false }
			spokenMessage={ text }
			actions={ [
				{ label: __( 'Restore Entry', 'gaffr' ), onClick: onRestore },
			] }
		>
			<p>{ text }</p>
			{ summary && <blockquote>{ summary }</blockquote> }
		</Notice>
	);
}

const getStatusChoices = () =>
	Object.entries( getStatuses() ).map( ( [ value, label ] ) => ( {
		value,
		label,
		info:
			value === 'paused'
				? __( 'For an interruption, such as bad weather', 'gaffr' )
				: undefined,
	} ) );

/**
 * The status in the block, which opens the same choice as the one in the toolbar.
 *
 * @param {Object}   props
 * @param {string}   props.value    Status.
 * @param {Function} props.onChange Called with the new status.
 */
function StatusLabel( { value, onChange } ) {
	return (
		<DropdownMenu
			icon={ chevronDownSmall }
			text={ getStatuses()[ value ] }
			label={ __( 'Change status', 'gaffr' ) }
			popoverProps={ { placement: 'bottom-start' } }
			toggleProps={ {
				className: 'gaffr-liveblog__status-button',
				iconPosition: 'right',
				showTooltip: false,
			} }
		>
			{ ( { onClose } ) => (
				<MenuGroup>
					<MenuItemsChoice
						choices={ getStatusChoices() }
						value={ value }
						onSelect={ ( status ) => {
							onClose();
							onChange( status );
						} }
					/>
				</MenuGroup>
			) }
		</DropdownMenu>
	);
}

function StatusMenu( { value, onChange, isUnknown } ) {
	const statuses = getStatuses();
	return (
		<BlockControls group="block">
			<ChoiceMenu
				text={ isUnknown ? __( 'Status', 'gaffr' ) : statuses[ value ] }
				label={ __( 'Change status', 'gaffr' ) }
				toggleProps={ {
					disabled: isUnknown,
					accessibleWhenDisabled: true,
				} }
				value={ value }
				choices={ getStatusChoices() }
				onChange={ onChange }
			/>
		</BlockControls>
	);
}

function ConvertToBlocks( { clientId, count, onConvert } ) {
	const [ isOpen, setIsOpen ] = useState( false );
	const isDefaultMode = useBlockEditingMode() === 'default';
	const canConvert = useSelect(
		( select ) => {
			const { canRemoveBlock, getSelectedBlockClientIds } =
				select( blockEditorStore );
			return (
				canRemoveBlock( clientId ) &&
				getSelectedBlockClientIds().join() === clientId
			);
		},
		[ clientId ]
	);
	return (
		<>
			{ isDefaultMode && canConvert && count > 0 && (
				<BlockSettingsMenuControls>
					{ ( { onClose } ) => (
						<MenuItem
							onClick={ () => {
								onClose();
								setIsOpen( true );
							} }
						>
							{ __( 'Convert to blocks', 'gaffr' ) }
						</MenuItem>
					) }
				</BlockSettingsMenuControls>
			) }
			{ isOpen && (
				<Modal
					title={ __( 'Convert to blocks?', 'gaffr' ) }
					onRequestClose={ () => setIsOpen( false ) }
					size="medium"
				>
					<p>
						{ sprintf(
							/* translators: %d: number of entries. */
							_n(
								'%d entry becomes ordinary blocks in this post, such as paragraphs and images.',
								'%d entries become ordinary blocks in this post, such as paragraphs and images.',
								count,
								'gaffr'
							),
							count
						) }
					</p>
					<p>
						{ __(
							'The live blog block is removed, so the page stops updating by itself. Nothing changes for readers until you save the post, and Undo in the editor brings the live blog back.',
							'gaffr'
						) }
					</p>
					<HStack justify="right">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ () => setIsOpen( false ) }
						>
							{ __( 'Cancel', 'gaffr' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ onConvert }
						>
							{ __( 'Convert', 'gaffr' ) }
						</Button>
					</HStack>
				</Modal>
			) }
		</>
	);
}

function LiveBlog( {
	attributes,
	setAttributes,
	clientId,
	isSelected,
	postId,
	blockProps,
} ) {
	const {
		sport,
		unit: unitSlug,
		liveblogId,
		order,
		perPage,
		showKinds,
		timeFormat,
		interval,
	} = attributes;
	const {
		isLoading,
		error,
		status,
		labels,
		entries,
		count,
		saveEntry,
		deleteEntry,
		restoreEntry,
		updateState,
		fetchAll,
	} = useLiveblog( postId, liveblogId );
	const draftKey = 'gaffr-draft-' + postId + '-' + liveblogId;
	const [ draft, setDraft ] = useState( () => readDraft( draftKey ) );
	const unsent = useUnsent( draftKey );
	const isPublishing = unsent.some( ( { isSending } ) => isSending );
	const [ formKey, setFormKey ] = useState( 0 );
	const [ formError, setFormError ] = useState( '' );
	const [ visible, setVisible ] = useState( 20 );
	// Closing the question is not an answer: the next try publishes.
	const [ isAsked, setIsAsked ] = useState( false );
	const [ isQuestionShown, setIsQuestionShown ] = useState( false );
	const [ isReminded, setIsReminded ] = useState( false );
	const [ edited, setEdited ] = useState( [] );
	// Entries that are open for editing, which stay when someone else deletes them.
	const [ open, setOpen ] = useState( {} );
	const deleted = Object.values( open ).filter(
		( { id } ) => ! entries.some( ( entry ) => entry.id === id )
	);
	const contentRef = useRef();
	const takesFocus = useRef( false );
	const latestDraft = useRef();
	latestDraft.current = draft;
	const feedRef = useRef();
	const hasLoaded = useRef( false );
	hasLoaded.current = hasLoaded.current || ( ! isLoading && ! error );
	const isUnknown = ! hasLoaded.current;
	const isKept = useRemovalNotice( postId, liveblogId, entries.length );
	const visibility = useVisibilityMessage( liveblogId );
	const isInPattern = useIsInPattern( clientId );
	const teams = useTeams( liveblogId );
	const lineups = useLineups( liveblogId );
	// Blocks of other plugins, which say what an entry can be about.
	const hasFollower = useHasBlockFollower( liveblogId );
	const { data: counted } = useLiveblogData(
		postId,
		hasFollower ? liveblogId : '',
		'counted'
	);
	const followers = Object.values( counted?.followers ?? {} );
	// The first of two that can have the same player. The label can differ.
	const players = hasFollower
		? followers
				.flatMap( ( follower ) => follower.players )
				.filter(
					( { value }, index, all ) =>
						all.findIndex( ( other ) => other.value === value ) ===
						index
				)
		: null;
	// What one block has taken in is no problem.
	const problems = Object.fromEntries(
		Object.entries( followers[ 0 ]?.problems ?? {} ).filter( ( [ id ] ) =>
			followers.every( ( follower ) => follower.problems[ id ] )
		)
	);
	const units = Object.entries( getSport( sport )?.units ?? {} );
	const unit = getUnit( sport, unitSlug );
	const isCounting = !! count && [ 'live', 'paused' ].includes( status );
	// What the counter shows before it is published.
	const [ waiting, setWaiting ] = useState( null );
	const lastNumber = isCounting
		? String( ( waiting ?? count.number ) || '' )
		: '';
	// A new entry starts with the latest lap, until somebody types another one or readers no
	// longer see it. An old lap would be a mistake that nobody has made.
	const compose = () => {
		if ( draft.hasMinute || draft.minute ) {
			return draft;
		}
		const isOld =
			waiting === null &&
			count?.until > 0 &&
			getServerTime() >= count.until;
		return {
			...draft,
			minute: isOld ? '' : lastNumber,
			hasMinute: false,
		};
	};
	const composed = compose();
	const [ , setExpired ] = useState( 0 );
	const until = isCounting ? count.until : 0;
	useEffect( () => {
		if ( ! until ) {
			return;
		}
		// The field shows it at once, and not with the next answer from the server.
		const timer = setTimeout(
			() => setExpired( until ),
			Math.max( 0, until - getServerTime() ) * 1000 + 500
		);
		return () => clearTimeout( timer );
	}, [ until ] );
	// Without a choice, one of the two has the key events, as on the page.
	const hasTimeline = useHasTimeline( liveblogId );
	const showKeyEvents = attributes.showKeyEvents ?? ! hasTimeline;
	const { createNotice, removeNotice } = useDispatch( noticesStore );
	const { replaceBlocks } = useDispatch( blockEditorStore );

	useEffect( () => writeDraft( draftKey, draft ), [ draftKey, draft ] );

	useEffect(
		() => () => {
			latestDraft.current = null;
		},
		[]
	);

	useEffect( () => {
		unsent
			.filter( ( item ) => ! item.isSending )
			.filter( ( item ) => isPublished( item, entries ) )
			.forEach( ( { id } ) => dropUnsent( draftKey, id ) );
	}, [ draftKey, unsent, entries ] );

	useEffect( () => {
		if ( takesFocus.current ) {
			takesFocus.current = false;
			placeCaretAtHorizontalEdge( contentRef.current, true );
		}
	}, [ formKey ] );

	// A block without an ID, or a copy, is mounted again once it has its own, and
	// the focus it had is gone.
	useEffect( () => {
		const { ownerDocument } = contentRef.current ?? {};
		if (
			ownerDocument &&
			isSelected &&
			ownerDocument.hasFocus() &&
			ownerDocument.activeElement === ownerDocument.body
		) {
			placeCaretAtHorizontalEdge( contentRef.current, true );
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- only when the block is mounted.
	}, [] );

	const fail = ( failure ) =>
		createNotice( 'error', failure.message, { type: 'snackbar' } );

	// A new key also starts a new undo history, so that undo cannot bring back
	// the text of another entry.
	const fillComposer = ( entry, shouldFocus ) => {
		takesFocus.current = shouldFocus;
		setDraft( entry );
		setFormKey( ( current ) => current + 1 );
	};

	const publish = async () => {
		if ( isPublishing ) {
			return;
		}
		setIsAsked( false );
		// Again, since the lap can have become old after the field was drawn.
		const ready = compose();
		const sent = {
			id: String( Date.now() ),
			entry: isEmpty( draft )
				? draft
				: { ...ready, hasMinute: !! ready.minute },
			after:
				isLoading || error
					? null
					: Math.max( 0, ...entries.map( ( { id } ) => id ) ),
		};
		keepUnsent( draftKey, { ...sent, isSending: true } );
		setFormError( '' );
		// Cleared before the request, so the next entry can be typed meanwhile.
		setDraft( EMPTY );
		contentRef.current?.focus();
		try {
			const { imageUrl, imageAlt, hasMinute, ...data } = sent.entry;
			await saveEntry( data );
			dropUnsent( draftKey, sent.id );
			speak( __( 'Entry published.', 'gaffr' ) );
			if ( status === 'not-started' && startsPlay( data.kind ) ) {
				changeStatus( 'live' );
			} else {
				setIsReminded( status === 'not-started' );
			}
		} catch ( failure ) {
			// Closing the page also fails the request, and it may have reached the
			// server. The page is gone before this wait ends, and the entry
			// then stays stored as it was sent.
			await new Promise( ( resolve ) => setTimeout( resolve, 100 ) );
			const isUnused =
				latestDraft.current && isEmpty( latestDraft.current );
			if ( isUnused || isEmpty( sent.entry ) ) {
				if ( isUnused ) {
					fillComposer(
						sent.entry,
						contentRef.current
							?.closest( '.gaffr-entry-form' )
							?.contains(
								contentRef.current.ownerDocument.activeElement
							)
					);
				}
				dropUnsent( draftKey, sent.id );
				setFormError( failure.message );
			} else {
				keepUnsent( draftKey, {
					...sent,
					reason: 'failed',
					message: failure.message,
				} );
			}
		}
	};

	const submit = () => {
		if (
			! isAsked &&
			status === 'live' &&
			! isEmpty( draft ) &&
			! unit &&
			isMinuteForgotten( draft, entries, attributes )
		) {
			setIsAsked( true );
			setIsQuestionShown( true );
			contentRef.current
				?.closest( '.gaffr-entry-form' )
				.querySelector( '.gaffr-entry-form__minute input' )
				.focus();
			return false;
		}
		publish();
	};

	const restore = ( { id, entry } ) => {
		if ( ! isEmpty( draft ) ) {
			keepUnsent( draftKey, {
				id: String( Date.now() ),
				entry: draft,
				after: null,
				reason: 'replaced',
			} );
		}
		setFormError( '' );
		fillComposer( entry, true );
		dropUnsent( draftKey, id );
	};

	const remove = async ( entry ) => {
		const index = entries.indexOf( entry );
		const next = entries[ index + 1 ] ?? entries[ index - 1 ];
		try {
			await deleteEntry( entry.id );
		} catch ( failure ) {
			fail( failure );
			return;
		}
		const target =
			next &&
			feedRef.current?.querySelector(
				'[data-entry="' + next.id + '"] .gaffr-liveblog__options button'
			);
		( target || contentRef.current )?.focus();
		const kind = getExtraFields( entry.kind );
		followers
			.filter(
				( { since } ) =>
					entry.player && kind.player && entry.date <= since
			)
			.forEach( ( { title } ) =>
				createNotice(
					'warning',
					sprintf(
						/* translators: 1: type of an entry, such as Disqualified, 2: player, 3: title of a block, such as Race Results. */
						__(
							'Deleted: %1$s, %2$s. %3$s still has what it changed, because it was updated later. Change it there.',
							'gaffr'
						),
						getKindLabel( entry.kind, labels ),
						entry.player,
						title
					),
					{ id: 'gaffr-deleted-' + entry.id }
				)
			);
		createNotice( 'info', __( 'Entry deleted.', 'gaffr' ), {
			type: 'snackbar',
			actions: [
				{
					label: __( 'Undo', 'gaffr' ),
					onClick: () => {
						removeNotice( 'gaffr-deleted-' + entry.id );
						restoreEntry( entry.id ).catch( fail );
					},
				},
			],
		} );
	};

	const convert = async () => {
		try {
			const blocks = toBlocks(
				await fetchAll(),
				{ ...attributes, showKeyEvents },
				labels,
				teams
			);
			isKept.current = true;
			replaceBlocks( clientId, blocks );
			createNotice(
				'info',
				__(
					'Live blog converted to blocks. Save the post to update the page.',
					'gaffr'
				),
				{ type: 'snackbar' }
			);
		} catch ( failure ) {
			fail( failure );
		}
	};

	const changeStatus = async ( value ) => {
		const messages = {
			'not-started': __( 'Live blog has not started.', 'gaffr' ),
			live: sprintf(
				/* translators: %d: number of seconds. */
				__(
					'Live blog is live. Open pages update every %d seconds.',
					'gaffr'
				),
				interval
			),
			paused: sprintf(
				/* translators: %d: number of seconds. */
				__(
					'Live blog is paused. Open pages still check every %d seconds.',
					'gaffr'
				),
				interval
			),
			ended: __(
				'Live blog has ended. Open pages no longer update.',
				'gaffr'
			),
		};
		try {
			await updateState( { status: value } );
			createNotice( 'info', messages[ value ], { type: 'snackbar' } );
		} catch ( failure ) {
			fail( failure );
		}
	};

	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );

	return (
		<>
			<StatusMenu
				value={ status }
				onChange={ changeStatus }
				isUnknown={ isUnknown }
			/>
			<ConvertToBlocks
				clientId={ clientId }
				count={ entries.length }
				onConvert={ convert }
			/>
			{ ! isInPattern && (
				<MatchSettings
					attributes={ attributes }
					setAttributes={ setAttributes }
					postId={ postId }
				/>
			) }
			<SettingsPanel
				attributes={ attributes }
				setAttributes={ setAttributes }
			>
				<SettingsItem
					attribute="order"
					label={ __( 'Order', 'gaffr' ) }
				>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Order', 'gaffr' ) }
						value={ order }
						options={ [
							{
								value: 'desc',
								label: __( 'Newest to oldest', 'gaffr' ),
							},
							{
								value: 'asc',
								label: __( 'Oldest to newest', 'gaffr' ),
							},
						] }
						onChange={ set( 'order' ) }
					/>
				</SettingsItem>
				<SettingsItem
					attribute="perPage"
					label={ __( 'Entries per page', 'gaffr' ) }
				>
					<RangeControl
						__next40pxDefaultSize
						label={ __( 'Entries per page', 'gaffr' ) }
						help={ __( 'Set to 0 to show them all.', 'gaffr' ) }
						min={ 0 }
						max={ 50 }
						value={ perPage }
						onChange={ set( 'perPage' ) }
					/>
				</SettingsItem>
				<SettingsItem
					attribute="showKinds"
					label={ __( 'Types', 'gaffr' ) }
				>
					<ToggleControl
						label={ __( 'Show types', 'gaffr' ) }
						checked={ showKinds }
						onChange={ set( 'showKinds' ) }
					/>
				</SettingsItem>
				<SettingsItem
					attribute="showKeyEvents"
					label={ __( 'Key events', 'gaffr' ) }
				>
					<ToggleControl
						label={ __( 'Show key events', 'gaffr' ) }
						help={
							hasTimeline
								? __(
										'The timeline in this post has them already.',
										'gaffr'
									)
								: undefined
						}
						checked={ showKeyEvents }
						onChange={ ( value ) =>
							setAttributes( {
								showKeyEvents:
									value === ! hasTimeline ? undefined : value,
							} )
						}
					/>
				</SettingsItem>
				{ units.length > 1 && (
					<SettingsItem
						attribute="unit"
						label={ __( 'Counts in', 'gaffr' ) }
					>
						<SelectControl
							__next40pxDefaultSize
							label={ __( 'Counts in', 'gaffr' ) }
							value={ unitSlug || units[ 0 ][ 0 ] }
							options={ units.map( ( [ value, { label } ] ) => ( {
								value,
								label,
							} ) ) }
							onChange={ set( 'unit' ) }
						/>
					</SettingsItem>
				) }
				<SettingsItem
					attribute="timeFormat"
					label={ __( 'Time', 'gaffr' ) }
				>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Time', 'gaffr' ) }
						help={
							unit?.help
								? sprintf(
										/* translators: %s: what can be typed, such as "A number is a lap." */
										__(
											'%s An entry without one shows the time it was published.',
											'gaffr'
										),
										unit.help
									)
								: __(
										'A number is a minute. Any other text, such as Lap 34, is shown as typed. An entry without either shows the time it was published.',
										'gaffr'
									)
						}
						value={ timeFormat }
						options={ [
							{
								value: 'label',
								label: unit
									? __( 'As typed', 'gaffr' )
									: __( 'Minute, as typed', 'gaffr' ),
							},
							{
								value: 'clock',
								label: __( 'Time of publishing', 'gaffr' ),
							},
						] }
						onChange={ set( 'timeFormat' ) }
					/>
				</SettingsItem>
				<SettingsItem
					attribute="interval"
					label={ __( 'Update interval', 'gaffr' ) }
				>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Update interval', 'gaffr' ) }
						value={ String( interval ) }
						options={ [ 30, 60, 120 ].map( ( seconds ) => ( {
							value: String( seconds ),
							label: sprintf(
								/* translators: %d: number of seconds. */
								_n(
									'%d second',
									'%d seconds',
									seconds,
									'gaffr'
								),
								seconds
							),
						} ) ) }
						onChange={ ( value ) =>
							setAttributes( { interval: Number( value ) } )
						}
					/>
				</SettingsItem>
			</SettingsPanel>
			{ ! isLoading && (
				<KindLabels
					labels={ labels }
					sport={ sport }
					onSave={ ( value ) =>
						updateState( { labels: value } ).then(
							() => true,
							( failure ) => {
								fail( failure );
								return false;
							}
						)
					}
				/>
			) }

			<div
				{ ...blockProps }
				className={ blockProps.className + ' is-' + status }
			>
				<div className="gaffr-liveblog__header">
					<span className="gaffr-liveblog__status">
						{ ! isUnknown && (
							<span className="gaffr-liveblog__dot" />
						) }
						{ isUnknown ? (
							'\xA0'
						) : (
							<StatusLabel
								value={ status }
								onChange={ changeStatus }
							/>
						) }
					</span>
					{ isCounting && hasFollower && unit && (
						<Counter
							count={ count }
							unit={ unit }
							onSave={ ( number, from ) =>
								updateState( {
									count: { number, from },
								} ).catch( ( failure ) => {
									fail( failure );
									throw failure;
								} )
							}
							onDraft={ setWaiting }
						/>
					) }
				</div>

				{ visibility && (
					<Notice status="warning" isDismissible={ false }>
						{ visibility }
					</Notice>
				) }
				{ error && (
					<Notice status="error" isDismissible={ false }>
						{ error.message }
					</Notice>
				) }
				{ isReminded && status === 'not-started' && (
					<Notice
						status="warning"
						onRemove={ () => setIsReminded( false ) }
						actions={ [
							{
								label: __( 'Set to Live', 'gaffr' ),
								onClick: () => {
									contentRef.current?.focus();
									changeStatus( 'live' );
								},
							},
						] }
					>
						{ __(
							'The live blog has not started. Until it is live, open pages check for entries only every 5 minutes.',
							'gaffr'
						) }
					</Notice>
				) }

				{ isInPattern && (
					<Notice status="info" isDismissible={ false }>
						{ __(
							'This live blog is in a synced pattern. To publish entries, select the pattern and choose Detach in its Options menu.',
							'gaffr'
						) }
					</Notice>
				) }
				{ ! isInPattern && (
					<div className="gaffr-liveblog__composer">
						{ isAsked && isQuestionShown && ! draft.minute && (
							<Notice
								status="warning"
								onRemove={ () => setIsQuestionShown( false ) }
							>
								{ __(
									'This entry has no minute. Type one, or publish it again to go without.',
									'gaffr'
								) }
							</Notice>
						) }
						{ followers
							.filter( ( follower ) => follower.error )
							.map( ( follower ) => (
								<Notice
									key={ follower.error }
									status="warning"
									isDismissible={ false }
								>
									{ follower.error }
								</Notice>
							) ) }
						{ formError && (
							<Notice
								status="error"
								onRemove={ () => setFormError( '' ) }
							>
								{ formError }
							</Notice>
						) }
						{ unsent
							.filter(
								( { isSending, reason } ) =>
									! isSending && ( reason || ! isLoading )
							)
							.map( ( item ) => (
								<UnsentEntry
									key={ item.id }
									item={ item }
									labels={ labels }
									onRestore={ () => restore( item ) }
								/>
							) ) }
						<EntryForm
							key={ formKey }
							value={ composed }
							onChange={ ( changes ) =>
								setDraft( ( current ) => ( {
									...current,
									...changes,
									// Undo sends whole entries, also with a lap that nobody typed.
									...( changes.hasMinute === false && {
										minute: '',
									} ),
								} ) )
							}
							onSubmit={ submit }
							label={ __( 'New entry', 'gaffr' ) }
							submitLabel={ __( 'Publish Entry', 'gaffr' ) }
							isBusy={ isPublishing }
							labels={ labels }
							sport={ sport }
							unit={ unit }
							lastNumber={ lastNumber }
							teams={ teams }
							lineups={ lineups }
							players={ players }
							entries={ entries }
							contentRef={ contentRef }
						/>
					</div>
				) }

				{ isLoading && <Spinner /> }
				{ ! isLoading && ! entries.length && ! error && (
					<p className="gaffr-liveblog__empty">
						{ __( 'No updates yet.', 'gaffr' ) }
					</p>
				) }
				<ol
					className="gaffr-liveblog__feed"
					aria-label={ __( 'Entries, newest first', 'gaffr' ) }
					ref={ feedRef }
					data-minutes={ Array.from(
						new Set(
							entries.map( ( entry ) =>
								timeOf( entry, timeFormat, unit ).replace(
									/\p{Nd}/gu,
									'0'
								)
							)
						)
					).join( '\n' ) }
				>
					{ entries
						.filter(
							( { id }, index ) =>
								index < visible || edited.includes( id )
						)
						.concat( deleted )
						.sort( ( a, b ) => b.date - a.date || b.id - a.id )
						.map( ( entry ) => (
							<Entry
								key={ entry.id }
								entry={ entry }
								labels={ labels }
								sport={ sport }
								unit={ unit }
								teams={ teams }
								lineups={ lineups }
								players={ players }
								problem={ problems[ entry.id ] }
								entries={ entries }
								showKinds={ showKinds }
								timeFormat={ timeFormat }
								onEdit={ () => {
									setEdited( ( ids ) => [
										...ids,
										entry.id,
									] );
									setOpen( ( current ) => ( {
										...current,
										[ entry.id ]: entry,
									} ) );
								} }
								onEditEnd={ () => {
									setOpen(
										( {
											[ entry.id ]: closed,
											...others
										} ) => others
									);
									if ( deleted.includes( entry ) ) {
										contentRef.current?.focus();
									}
								} }
								isDeleted={ deleted.includes( entry ) }
								onRestore={ () => restoreEntry( entry.id ) }
								onRepublish={ async ( data ) => {
									await saveEntry( data );
									speak( __( 'Entry published.', 'gaffr' ) );
								} }
								onSave={ async ( data ) => {
									const saved = await saveEntry(
										data,
										entry.id
									);
									speak( __( 'Entry saved.', 'gaffr' ) );
									return saved;
								} }
								onDelete={ () => remove( entry ) }
							/>
						) ) }
				</ol>
				{ entries.length > visible && (
					<Button
						__next40pxDefaultSize
						variant="secondary"
						onClick={ () => setVisible( visible + 20 ) }
					>
						{ __( 'Show Older Entries', 'gaffr' ) }
					</Button>
				) }
				{ ! isLoading && (
					<DeletedEntries
						postId={ postId }
						liveblogId={ liveblogId }
						count={ entries.length }
						labels={ labels }
						onRestore={ async ( id ) => {
							try {
								await restoreEntry( id );
							} catch ( failure ) {
								fail( failure );
								return false;
							}
							speak( __( 'Entry restored.', 'gaffr' ) );
							contentRef.current?.focus();
							return true;
						} }
					/>
				) }
			</div>
		</>
	);
}

function Preview() {
	return (
		<>
			<div className="gaffr-liveblog__header">
				<span className="gaffr-liveblog__status">
					<span className="gaffr-liveblog__dot" />
					{ __( 'Live', 'gaffr' ) }
				</span>
			</div>
			<ol className="gaffr-liveblog__feed">
				{ [
					[
						'70’',
						'goal',
						__(
							'A low drive from the edge of the box. 2–1.',
							'gaffr'
						),
					],
					[
						'64’',
						'substitution',
						__( 'Fresh legs on the left side.', 'gaffr' ),
					],
					[
						'46’',
						'kick-off',
						__( 'The second half is under way.', 'gaffr' ),
					],
				].map( ( [ minute, kind, text ] ) => (
					<li key={ minute } className="gaffr-liveblog__entry">
						<div className="gaffr-liveblog__meta">
							<span className="gaffr-liveblog__minute">
								{ minute }
							</span>
							<KindChip slug={ kind } />
						</div>
						<div className="gaffr-liveblog__content">{ text }</div>
					</li>
				) ) }
			</ol>
		</>
	);
}

export default function Edit( {
	attributes,
	setAttributes,
	clientId,
	context,
	isSelected,
} ) {
	const { liveblogId } = attributes;
	const { postId } = context;
	const isPreview = useSelect(
		( select ) => !! select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);
	const isPattern = useSelect( ( select ) => {
		const editor = select( 'core/editor' );
		return (
			editor?.getCurrentPostType?.() === 'wp_block' &&
			editor.getEditedPostAttribute( 'wp_pattern_sync_status' ) !==
				'unsynced'
		);
	}, [] );
	useLiveblogId( clientId, liveblogId, isPreview );
	const blockProps = useBlockProps( { ref: useTabWithin() } );

	if ( isPreview ) {
		return (
			<div
				{ ...blockProps }
				className={ blockProps.className + ' is-live' }
			>
				<Preview />
			</div>
		);
	}

	if ( postId && liveblogId ) {
		return (
			<LiveBlog
				key={ postId + liveblogId }
				attributes={ attributes }
				setAttributes={ setAttributes }
				clientId={ clientId }
				isSelected={ isSelected }
				postId={ postId }
				blockProps={ blockProps }
			/>
		);
	}

	return (
		<div { ...blockProps }>
			{ ! postId && (
				<Placeholder
					icon={ liveblogIcon }
					label={ __( 'Live Blog', 'gaffr' ) }
					instructions={
						isPattern
							? __(
									'Entries belong to a post or page. In one that uses this synced pattern, detach the pattern to publish entries.',
									'gaffr'
								)
							: __(
									'Entries belong to a post or page. Open one in the editor to publish entries.',
									'gaffr'
								)
					}
				/>
			) }
		</div>
	);
}
