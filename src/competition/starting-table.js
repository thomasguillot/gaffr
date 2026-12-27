import { MediaUpload, MediaUploadCheck } from '@wordpress/block-editor';
import { Button, Notice, TextControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { image as imageIcon, trash } from '@wordpress/icons';

import { getOddPoints } from './teams';
import { toNumber } from '../standings/difference';
import { toImage } from '../shared/image';

function Cell( { label, value, placeholder, onChange } ) {
	const [ text, setText ] = useState( null );
	const commit = () => {
		if ( text === '' ) {
			onChange( undefined );
		} else if ( text !== null && toNumber( text ) !== null ) {
			onChange( toNumber( text ) );
		}
		setText( null );
	};
	return (
		<input
			aria-label={ label }
			inputMode="numeric"
			autoComplete="off"
			placeholder={ placeholder }
			value={ text ?? value ?? '' }
			onFocus={ ( event ) => event.target.select() }
			onChange={ ( event ) => setText( event.target.value ) }
			onBlur={ commit }
			onKeyDown={ ( event ) => {
				if ( event.key === 'Enter' ) {
					event.preventDefault();
					commit();
				}
			} }
		/>
	);
}

/**
 * The table that the results are added to. It waits for Save, like the rules.
 *
 * @param {Object}   props
 * @param {Object[]} props.teams    Teams.
 * @param {Array[]}  props.columns  Columns of the sport.
 * @param {Object}   props.given    Points for "win", "draw" and "loss".
 * @param {string}   props.bonus    Column with bonus points, or an empty string.
 * @param {string[]} props.busy     IDs of teams with matches.
 * @param {Function} props.onChange Gets the new teams.
 */
export default function StartingTable( {
	teams,
	columns,
	given,
	bonus,
	busy,
	onChange,
} ) {
	const change = ( id, changes ) =>
		onChange(
			teams.map( ( team ) =>
				team.id === id ? { ...team, ...changes } : team
			)
		);
	return (
		<>
			{ teams.map( ( team ) => {
				const odd = getOddPoints( team, given, bonus );
				if ( ! odd ) {
					return null;
				}
				const count = Math.abs( odd );
				return (
					<Notice
						key={ team.id }
						status="info"
						isDismissible={ false }
						actions={
							odd < 0
								? [
										{
											label: __(
												'Show as Points Taken Away',
												'gaffr'
											),
											onClick: () =>
												change( team.id, {
													deducted:
														( team.deducted ?? 0 ) +
														count,
													start: {
														...team.start,
														points:
															team.start.points +
															count,
													},
												} ),
										},
									]
								: []
						}
					>
						{ odd < 0
							? sprintf(
									/* translators: 1: team, 2: number of points. */
									_n(
										'%1$s: %2$d point fewer than the results give. That is right if the league took it.',
										'%1$s: %2$d points fewer than the results give. That is right if the league took them.',
										count,
										'gaffr'
									),
									team.name,
									count
								)
							: sprintf(
									/* translators: 1: team, 2: number of points. */
									_n(
										'%1$s: %2$d point more than the results give. That is right if the league gave it.',
										'%1$s: %2$d points more than the results give. That is right if the league gave them.',
										count,
										'gaffr'
									),
									team.name,
									count
								) }
					</Notice>
				);
			} ) }
			<div
				className="gaffr-starting-table"
				role="region"
				aria-label={ __( 'Starting table', 'gaffr' ) }
				// eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- it scrolls.
				tabIndex={ 0 }
			>
				<table>
					<thead>
						<tr>
							<th scope="col">{ __( 'Team', 'gaffr' ) }</th>
							{ columns.map( ( [ key, short, full ] ) => (
								<th scope="col" key={ key }>
									<abbr title={ full }>{ short }</abbr>
								</th>
							) ) }
							<th scope="col">{ __( 'Taken away', 'gaffr' ) }</th>
							<th scope="col">
								<span className="gaffr-visually-hidden">
									{ __( 'Actions', 'gaffr' ) }
								</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{ teams.map( ( team ) => (
							<tr key={ team.id }>
								<th scope="row">
									<span className="gaffr-starting-table__team">
										<MediaUploadCheck>
											<MediaUpload
												allowedTypes={ [ 'image' ] }
												value={ team.crest?.id }
												onSelect={ ( media ) => {
													const crest =
														toImage( media );
													if ( crest ) {
														change( team.id, {
															crest,
														} );
													}
												} }
												render={ ( { open } ) => (
													<Button
														size="compact"
														icon={
															team.crest?.url ? (
																<img
																	src={
																		team
																			.crest
																			.url
																	}
																	alt=""
																/>
															) : (
																imageIcon
															)
														}
														label={ sprintf(
															/* translators: %s: name of a team. */
															__(
																'Crest of %s',
																'gaffr'
															),
															team.name
														) }
														onClick={ open }
													/>
												) }
											/>
										</MediaUploadCheck>
										<input
											type="text"
											aria-label={ __(
												'Name of the team',
												'gaffr'
											) }
											maxLength={ 80 }
											value={ team.name }
											onChange={ ( event ) =>
												change( team.id, {
													name: event.target.value,
												} )
											}
										/>
									</span>
								</th>
								{ columns.map( ( [ key, , full ] ) => (
									<td key={ key }>
										<Cell
											label={ team.name + ', ' + full }
											value={ team.start?.[ key ] }
											placeholder={
												key === 'difference'
													? String(
															( team.start?.for ??
																0 ) -
																( team.start
																	?.against ??
																	0 )
														)
													: '0'
											}
											onChange={ ( value ) =>
												change( team.id, {
													start: {
														...team.start,
														[ key ]: value,
													},
												} )
											}
										/>
									</td>
								) ) }
								<td>
									<Cell
										label={
											team.name +
											', ' +
											__( 'points taken away', 'gaffr' )
										}
										value={ team.deducted || undefined }
										placeholder="0"
										onChange={ ( value ) =>
											change( team.id, {
												deducted: Math.max(
													0,
													value ?? 0
												),
											} )
										}
									/>
								</td>
								<td>
									<Button
										size="compact"
										icon={ trash }
										label={
											busy.includes( team.id )
												? sprintf(
														/* translators: %s: name of a team. */
														__(
															'%s has matches, and cannot be removed',
															'gaffr'
														),
														team.name
													)
												: sprintf(
														/* translators: %s: name of a team. */
														__(
															'Remove %s',
															'gaffr'
														),
														team.name
													)
										}
										disabled={ busy.includes( team.id ) }
										accessibleWhenDisabled
										onClick={ () =>
											onChange(
												teams.filter(
													( { id } ) => id !== team.id
												)
											)
										}
									/>
								</td>
							</tr>
						) ) }
					</tbody>
				</table>
			</div>
			{ teams
				.filter( ( { deducted } ) => deducted > 0 )
				.map( ( { id, name, note = '' } ) => (
					<TextControl
						key={ id }
						__next40pxDefaultSize
						label={ sprintf(
							/* translators: %s: name of a team. */
							__( 'Why %s lost points', 'gaffr' ),
							name
						) }
						help={ __(
							'Readers see it under the table, after the number of points.',
							'gaffr'
						) }
						maxLength={ 200 }
						value={ note }
						onChange={ ( value ) => change( id, { note: value } ) }
					/>
				) ) }
		</>
	);
}
