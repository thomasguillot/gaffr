import { speak } from '@wordpress/a11y';
import {
	InspectorControls,
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import {
	Button,
	Modal,
	Notice,
	PanelBody,
	Placeholder,
	RangeControl,
	SelectControl,
	Spinner,
	TextControl,
	ToggleControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalToggleGroupControl as ToggleGroupControl,
	// eslint-disable-next-line @wordpress/no-unsafe-wp-apis
	__experimentalToggleGroupControlOption as ToggleGroupControlOption,
} from '@wordpress/components';
import { useDispatch, useSelect } from '@wordpress/data';
import { placeCaretAtHorizontalEdge } from '@wordpress/dom';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { store as noticesStore } from '@wordpress/notices';

import Entry from './entry';
import EntryForm from './entry-form';
import toBlocks from './export';
import {
	dropUnsent,
	getText,
	isPublished,
	keepUnsent,
	useUnsent,
} from './unsent';
import useLiveblog from './use-liveblog';
import useLiveblogId from './use-liveblog-id';
import { liveblogIcon } from '../shared/icons';
import { KindChip, getKindLabel, getKinds } from '../shared/kinds';
import useTabWithin from '../shared/use-tab-within';

const EMPTY = {
	minute: '',
	kind: '',
	content: '',
	image: 0,
	imageUrl: '',
	imageAlt: '',
};

const getStatuses = () => [
	{ value: 'not-started', label: __( 'Not started', 'gaffr' ) },
	{ value: 'live', label: __( 'Live', 'gaffr' ) },
	{ value: 'paused', label: __( 'Paused', 'gaffr' ) },
	{ value: 'ended', label: __( 'Ended', 'gaffr' ) },
];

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
			'This post is private or password-protected. People who can open it see the entries, but have to reload the page for new ones.',
			'gaffr'
		);
	}
	if ( post.status !== 'publish' ) {
		return __(
			'This post is not published yet. Entries are saved as soon as you publish them here, but readers cannot see them until the post is published too.',
			'gaffr'
		);
	}
	const content = post.content?.raw ?? post.content ?? '';
	if ( ! content.includes( liveblogId ) && ! /wp:block /.test( content ) ) {
		return __(
			'This live blog is not on the published page yet. Save the post once to add it. After that, entries go live without saving the post.',
			'gaffr'
		);
	}
	return null;
}

function KindLabels( { labels, onSave } ) {
	// Only what is being typed: the rest may be renamed by someone else meanwhile.
	const [ edits, setEdits ] = useState( {} );
	const save = async ( slug ) => {
		const value = edits[ slug ];
		if ( value === undefined ) {
			return;
		}
		if (
			value !== ( labels[ slug ] ?? '' ) &&
			! ( await onSave( { ...labels, [ slug ]: value } ) )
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
		<PanelBody title={ __( 'Kind labels', 'gaffr' ) } initialOpen={ false }>
			<p>
				{ __(
					'Rename the kinds to suit your sport. Changes are saved at once, without saving the post.',
					'gaffr'
				) }
			</p>
			{ getKinds().map( ( { slug, label } ) => (
				<TextControl
					__next40pxDefaultSize
					key={ slug }
					label={ label }
					placeholder={ label }
					value={ edits[ slug ] ?? labels[ slug ] ?? '' }
					onChange={ ( value ) =>
						setEdits( { ...edits, [ slug ]: value } )
					}
					onBlur={ () => save( slug ) }
				/>
			) ) }
		</PanelBody>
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

function LiveBlog( { attributes, setAttributes, clientId, postId } ) {
	const {
		liveblogId,
		order,
		perPage,
		showKinds,
		showKeyEvents,
		timeFormat,
		interval,
	} = attributes;
	const {
		isLoading,
		error,
		status,
		labels,
		entries,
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
	const [ edited, setEdited ] = useState( [] );
	const [ isExporting, setIsExporting ] = useState( false );
	const contentRef = useRef();
	const takesFocus = useRef( false );
	const latestDraft = useRef();
	latestDraft.current = draft;
	const feedRef = useRef();
	const visibility = useVisibilityMessage( liveblogId );
	const { createNotice } = useDispatch( noticesStore );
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
		const sent = {
			id: String( Date.now() ),
			entry: draft,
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
			const { minute, kind, content, image } = sent.entry;
			await saveEntry( { minute, kind, content, image } );
			dropUnsent( draftKey, sent.id );
			speak( __( 'Entry published.', 'gaffr' ) );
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
				'[data-entry="' + next.id + '"] .gaffr-liveblog__edit'
			);
		( target || contentRef.current )?.focus();
		createNotice( 'info', __( 'Entry deleted.', 'gaffr' ), {
			type: 'snackbar',
			actions: [
				{
					label: __( 'Undo', 'gaffr' ),
					onClick: () => restoreEntry( entry.id ).catch( fail ),
				},
			],
		} );
	};

	const exportEntries = async () => {
		try {
			const blocks = toBlocks( await fetchAll(), attributes, labels );
			setIsExporting( false );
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

	const statusHelp = {
		'not-started': __(
			'Set the live blog to Live when coverage begins.',
			'gaffr'
		),
		live: sprintf(
			/* translators: %d: number of seconds. */
			__( 'Open pages check for entries every %d seconds.', 'gaffr' ),
			interval
		),
		paused: sprintf(
			/* translators: %d: number of seconds. */
			__(
				'Readers see “Paused”. Open pages still check every %d seconds.',
				'gaffr'
			),
			interval
		),
		ended: __(
			'Open pages no longer check for entries. New ones show after a reload.',
			'gaffr'
		),
	};

	return (
		<>
			<InspectorControls>
				<PanelBody title={ __( 'Live blog', 'gaffr' ) }>
					<p>
						{ __(
							'These settings are part of the post. Save it to apply them.',
							'gaffr'
						) }
					</p>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Order for readers', 'gaffr' ) }
						value={ order }
						options={ [
							{
								value: 'desc',
								label: __( 'Newest first', 'gaffr' ),
							},
							{
								value: 'asc',
								label: __( 'Oldest first', 'gaffr' ),
							},
						] }
						onChange={ ( value ) =>
							setAttributes( { order: value } )
						}
					/>
					<RangeControl
						__next40pxDefaultSize
						label={ __( 'Entries before “Load more”', 'gaffr' ) }
						help={ __( 'Set to 0 to show them all.', 'gaffr' ) }
						min={ 0 }
						max={ 50 }
						value={ perPage }
						onChange={ ( value ) =>
							setAttributes( { perPage: value } )
						}
					/>
					<ToggleControl
						label={ __( 'Show kinds', 'gaffr' ) }
						checked={ showKinds }
						onChange={ ( value ) =>
							setAttributes( { showKinds: value } )
						}
					/>
					<ToggleControl
						label={ __( 'Show key events at the top', 'gaffr' ) }
						checked={ showKeyEvents }
						onChange={ ( value ) =>
							setAttributes( { showKeyEvents: value } )
						}
					/>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Time', 'gaffr' ) }
						help={ __(
							'An entry without a minute shows the time it was published.',
							'gaffr'
						) }
						value={ timeFormat }
						options={ [
							{
								value: 'label',
								label: __( 'Minute, as typed', 'gaffr' ),
							},
							{
								value: 'clock',
								label: __( 'Time of publishing', 'gaffr' ),
							},
						] }
						onChange={ ( value ) =>
							setAttributes( { timeFormat: value } )
						}
					/>
					<SelectControl
						__next40pxDefaultSize
						label={ __( 'Check for updates every', 'gaffr' ) }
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
				</PanelBody>
				{ ! isLoading && (
					<KindLabels
						labels={ labels }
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
				<PanelBody
					title={ __( 'After the event', 'gaffr' ) }
					initialOpen={ false }
				>
					<p>
						{ __(
							'Turn the entries into ordinary blocks, so the coverage stays in the post without this plugin.',
							'gaffr'
						) }
					</p>
					<Button
						__next40pxDefaultSize
						variant="secondary"
						disabled={ ! entries.length }
						accessibleWhenDisabled
						onClick={ () => setIsExporting( true ) }
					>
						{ __( 'Export to Post Content', 'gaffr' ) }
					</Button>
				</PanelBody>
			</InspectorControls>

			{ isExporting && (
				<Modal
					title={ __( 'Export to post content?', 'gaffr' ) }
					onRequestClose={ () => setIsExporting( false ) }
					size="medium"
				>
					<p>
						{ sprintf(
							/* translators: %d: number of entries. */
							_n(
								'%d entry becomes ordinary blocks in this post: paragraphs, images, and a list of key events.',
								'%d entries become ordinary blocks in this post: paragraphs, images, and a list of key events.',
								entries.length,
								'gaffr'
							),
							entries.length
						) }
					</p>
					<p>
						{ __(
							'The live blog block is removed, so the page stops updating by itself. Nothing changes for readers until you save the post, and Undo in the editor brings the live blog back.',
							'gaffr'
						) }
					</p>
					<div className="gaffr-modal-actions">
						<Button
							__next40pxDefaultSize
							variant="tertiary"
							onClick={ () => setIsExporting( false ) }
						>
							{ __( 'Cancel', 'gaffr' ) }
						</Button>
						<Button
							__next40pxDefaultSize
							variant="primary"
							onClick={ exportEntries }
						>
							{ __( 'Export Entries', 'gaffr' ) }
						</Button>
					</div>
				</Modal>
			) }

			<div className="gaffr-ui gaffr-liveblog__header">
				<ToggleGroupControl
					__next40pxDefaultSize
					isBlock
					label={ __( 'Status', 'gaffr' ) }
					help={ statusHelp[ status ] }
					value={ status }
					onChange={ ( value ) =>
						updateState( { status: value } ).catch( fail )
					}
				>
					{ getStatuses().map( ( option ) => (
						<ToggleGroupControlOption
							key={ option.value }
							{ ...option }
						/>
					) ) }
				</ToggleGroupControl>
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

			<div className="gaffr-ui gaffr-liveblog__composer">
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
					value={ draft }
					onChange={ ( changes ) =>
						setDraft( ( current ) => ( {
							...current,
							...changes,
						} ) )
					}
					onSubmit={ publish }
					label={ __( 'New entry', 'gaffr' ) }
					submitLabel={ __( 'Publish Entry', 'gaffr' ) }
					isBusy={ isPublishing }
					labels={ labels }
					contentRef={ contentRef }
				/>
				<p className="gaffr-liveblog__help">
					{ __(
						'Publishing, editing and deleting entries takes effect at once. You do not need to save the post.',
						'gaffr'
					) }
				</p>
			</div>

			{ isLoading && <Spinner /> }
			{ ! isLoading && ! entries.length && ! error && (
				<p className="gaffr-ui gaffr-liveblog__empty">
					{ __( 'No entries yet.', 'gaffr' ) }
				</p>
			) }
			<ol
				className="gaffr-liveblog__feed"
				aria-label={ __( 'Entries, newest first', 'gaffr' ) }
				ref={ feedRef }
			>
				{ entries
					.filter(
						( { id }, index ) =>
							index < visible || edited.includes( id )
					)
					.map( ( entry ) => (
						<Entry
							key={ entry.id }
							entry={ entry }
							labels={ labels }
							showKinds={ showKinds }
							timeFormat={ timeFormat }
							onEdit={ () =>
								setEdited( ( ids ) => [ ...ids, entry.id ] )
							}
							onSave={ async ( data ) => {
								const saved = await saveEntry( data, entry.id );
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
} ) {
	const { liveblogId } = attributes;
	const { postId } = context;
	const isPreview = useSelect(
		( select ) => !! select( blockEditorStore ).getSettings().isPreviewMode,
		[]
	);
	useLiveblogId( clientId, liveblogId, isPreview );
	const blockProps = useBlockProps( { ref: useTabWithin() } );

	if ( isPreview ) {
		return (
			<div { ...blockProps }>
				<Preview />
			</div>
		);
	}

	return (
		<div { ...blockProps }>
			{ ! postId && (
				<Placeholder
					icon={ liveblogIcon }
					label={ __( 'Live Blog', 'gaffr' ) }
					instructions={ __(
						'Entries belong to a post or page. Open one in the editor to publish entries.',
						'gaffr'
					) }
				/>
			) }
			{ !! postId && liveblogId && (
				<LiveBlog
					key={ postId + liveblogId }
					attributes={ attributes }
					setAttributes={ setAttributes }
					clientId={ clientId }
					postId={ postId }
				/>
			) }
		</div>
	);
}
