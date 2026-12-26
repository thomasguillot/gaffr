import {
	InspectorControls,
	RichText,
	useBlockProps,
} from '@wordpress/block-editor';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	Notice,
	PanelBody,
	SelectControl,
	TextControl,
} from '@wordpress/components';
import { useInstanceId } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { __, sprintf } from '@wordpress/i18n';
import { isKeyboardEvent } from '@wordpress/keycodes';
import { store as noticesStore } from '@wordpress/notices';
import { addQueryArgs } from '@wordpress/url';

import useLinkedScore from './use-linked-score';
import { ImageField, Rows, Text } from '../shared/fields';
import LiveblogSelect, { useLiveblogIds } from '../shared/liveblog-select';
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

export default function Edit( {
	attributes,
	setAttributes,
	isSelected,
	context,
} ) {
	const { liveblogId } = attributes;
	const { postId } = context;
	const ids = useLiveblogIds();
	const isLinked = !! ( postId && liveblogId );
	const linked = useLinkedScore(
		postId,
		isLinked ? liveblogId : '',
		getScore( attributes )
	);
	const values = isLinked ? linked.score : attributes;
	const { homeScore, awayScore, status, homeScorers, awayScorers } = values;
	const state = isLinked ? STATES[ linked.status ] : attributes.state;
	const set = ( key ) => ( value ) => setAttributes( { [ key ]: value } );
	const setValue = ( key ) => ( value ) =>
		( isLinked ? linked.change : setAttributes )( { [ key ]: value } );
	const { createNotice } = useDispatch( noticesStore );
	const hasScore = homeScore !== '' || awayScore !== '';
	const waitingId = useInstanceId( Edit, 'gaffr-scoreboard-waiting' );
	// A change to one scorer sends the whole list, so it has to be the saved one.
	const isWaiting = isLinked && ! linked.isLoaded;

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

	const onKeyDown = ( event ) => {
		if ( isLinked && isKeyboardEvent.primary( event, 'Enter' ) ) {
			event.preventDefault();
			event.stopPropagation();
			linked.save();
		}
	};

	const sides = {
		home: {
			name: __( 'Home team', 'gaffr' ),
			crest: __( 'Home crest', 'gaffr' ),
			score: __( 'Home score', 'gaffr' ),
			scorers: __( 'Add Home Scorer', 'gaffr' ),
		},
		away: {
			name: __( 'Away team', 'gaffr' ),
			crest: __( 'Away crest', 'gaffr' ),
			score: __( 'Away score', 'gaffr' ),
			scorers: __( 'Add Away Scorer', 'gaffr' ),
		},
	};

	const side = ( key ) => (
		<div
			className={
				'gaffr-scoreboard__side gaffr-scoreboard__side--' + key
			}
		>
			<ImageField
				className="gaffr-scoreboard__crest"
				label={ sides[ key ].crest }
				value={ attributes[ key + 'Crest' ] }
				onChange={ set( key + 'Crest' ) }
				isActive={ isSelected }
			/>
			<Text
				className="gaffr-scoreboard__name"
				label={ sides[ key ].name }
				value={ attributes[ key + 'Name' ] }
				onChange={ set( key + 'Name' ) }
			/>
		</div>
	);

	const digits = ( key ) => (
		<Text
			className="gaffr-scoreboard__digits"
			label={ sides[ key ].score }
			placeholder="0"
			value={ values[ key + 'Score' ] }
			onChange={ setValue( key + 'Score' ) }
		/>
	);

	const scorers = ( key ) => (
		<div>
			<Rows
				className={
					'gaffr-scoreboard__scorers gaffr-scoreboard__scorers--' +
					key
				}
				rows={ values[ key + 'Scorers' ] }
				onChange={ setValue( key + 'Scorers' ) }
				newRow={ { text: '' } }
				addLabel={ sides[ key ].scorers }
				isActive={ isSelected }
				disabledBy={ isWaiting ? waitingId : '' }
			>
				{ ( row, update, index ) =>
					isWaiting ? (
						<RichText.Content tagName="span" value={ row.text } />
					) : (
						<Text
							label={ sprintf(
								/* translators: %d: row number. */
								__( 'Scorer %d', 'gaffr' ),
								index + 1
							) }
							placeholder={ __( 'Name 12’', 'gaffr' ) }
							value={ row.text }
							onChange={ ( text ) => update( { text } ) }
						/>
					)
				}
			</Rows>
		</div>
	);

	return (
		<div
			{ ...useBlockProps( {
				ref: useTabWithin(),
				className: 'is-' + state,
			} ) }
			onKeyDownCapture={ onKeyDown }
		>
			<InspectorControls>
				<PanelBody title={ __( 'Match', 'gaffr' ) }>
					<LiveblogSelect
						label={ __( 'Score and status', 'gaffr' ) }
						help={ __(
							'Linked to a live blog in this post, they can change without saving the post, and open pages follow.',
							'gaffr'
						) }
						value={ liveblogId }
						onChange={ setLiveblog }
					/>
					{ ! isLinked && (
						<SelectControl
							__next40pxDefaultSize
							label={ __( 'State', 'gaffr' ) }
							help={ __(
								'Live adds a dot next to the status.',
								'gaffr'
							) }
							value={ state }
							options={ [
								{
									value: 'scheduled',
									label: __( 'Not started', 'gaffr' ),
								},
								{ value: 'live', label: __( 'Live', 'gaffr' ) },
								{
									value: 'ended',
									label: __( 'Ended', 'gaffr' ),
								},
							] }
							onChange={ set( 'state' ) }
						/>
					) }
					{ ! hasScore && (
						<TextControl
							__next40pxDefaultSize
							label={ __( 'Word between the teams', 'gaffr' ) }
							help={ __(
								'Shown until there is a score.',
								'gaffr'
							) }
							placeholder={ __( 'v', 'gaffr' ) }
							value={ attributes.versus }
							onChange={ set( 'versus' ) }
						/>
					) }
				</PanelBody>
			</InspectorControls>
			{ ( isSelected || attributes.competition ) && (
				<Text
					tagName="p"
					className="gaffr-scoreboard__competition"
					label={ __( 'Competition', 'gaffr' ) }
					value={ attributes.competition }
					onChange={ set( 'competition' ) }
				/>
			) }
			<div className="gaffr-scoreboard__board">
				{ side( 'home' ) }
				<div className="gaffr-scoreboard__middle">
					<span className="gaffr-scoreboard__score">
						{ digits( 'home' ) }
						<span className="gaffr-scoreboard__separator">–</span>
						{ digits( 'away' ) }
					</span>
					{ ( isSelected || status ) && (
						<span className="gaffr-scoreboard__status">
							{ state === 'live' && (
								<span className="gaffr-scoreboard__dot" />
							) }
							<Text
								label={ __( 'Status', 'gaffr' ) }
								placeholder={ __(
									'FT, 67’, 7:30 PM',
									'gaffr'
								) }
								value={ status }
								onChange={ setValue( 'status' ) }
							/>
						</span>
					) }
				</div>
				{ side( 'away' ) }
			</div>
			{ ( isSelected ||
				homeScorers.length > 0 ||
				awayScorers.length > 0 ) && (
				<div className="gaffr-scoreboard__details">
					{ scorers( 'home' ) }
					{ scorers( 'away' ) }
				</div>
			) }
			{ isWaiting && isSelected && (
				<p
					id={ waitingId }
					className="gaffr-ui gaffr-scoreboard__waiting"
				>
					{ __(
						'You can edit the scorers once the score has loaded.',
						'gaffr'
					) }
				</p>
			) }
			{ ( isSelected || attributes.venue ) && (
				<Text
					tagName="p"
					className="gaffr-scoreboard__venue"
					label={ __( 'Venue', 'gaffr' ) }
					value={ attributes.venue }
					onChange={ set( 'venue' ) }
				/>
			) }
			{ isLinked && ! ids.includes( liveblogId ) && (
				<Notice status="warning" isDismissible={ false }>
					{ __(
						'The live blog this scoreboard follows is no longer in the post, so open pages do not update. Pick another in the block settings.',
						'gaffr'
					) }
				</Notice>
			) }
			{ isLinked && linked.error && (
				<Notice status="error" isDismissible={ false }>
					{ linked.error }
				</Notice>
			) }
			{ isLinked && ( isSelected || linked.isDirty ) && (
				<div className="gaffr-ui gaffr-scoreboard__update">
					<Button
						__next40pxDefaultSize
						variant="primary"
						isBusy={ linked.isSaving }
						disabled={
							! linked.isLoaded ||
							! linked.isDirty ||
							linked.isSaving
						}
						accessibleWhenDisabled
						aria-keyshortcuts="Meta+Enter Control+Enter"
						onClick={ linked.save }
					>
						{ __( 'Update Score', 'gaffr' ) }
					</Button>
					<span>
						{ linked.isDirty
							? __(
									'Readers do not see your changes yet.',
									'gaffr'
								)
							: __(
									'Score, status and scorers go live from here, without saving the post.',
									'gaffr'
								) }
					</span>
				</div>
			) }
		</div>
	);
}
