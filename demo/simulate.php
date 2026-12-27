<?php
/**
 * Publishes live blog entries in the demo match, one every few seconds.
 *
 * Usage: wp eval-file demo/simulate.php [seconds between entries] [entries]
 *
 * @package gaffr
 */

if ( ! defined( 'WP_CLI' ) || ! WP_CLI ) {
	exit;
}

$gaffr_demo_seconds = max( 1, isset( $args[0] ) ? (int) $args[0] : 20 );
$gaffr_demo_count   = max( 1, isset( $args[1] ) ? (int) $args[1] : 10 );
$gaffr_demo_post    = get_page_by_path( 'lakemont-athletic-port-ellery-live', OBJECT, 'post' );
if ( ! $gaffr_demo_post ) {
	WP_CLI::error( 'Run demo/seed.php first.' );
}

$gaffr_demo_lines = array(
	array( '', 'Obi-Lund warms up in front of the home end, who have advice for him.' ),
	array( '', 'Ten players, two lines of four, and Harvold alone up front for Lakemont.' ),
	array( 'yellow-card', 'Dembinski takes one for the team.', 'away', 'Dembinski' ),
	array( '', 'Delacorn shoots early and Wexley holds on at the second attempt.' ),
	array( 'substitution', 'Trelk on for Prindow, who gets a warm hand on the way off.', 'home', 'Trelk', 'Prindow' ),
	array( '', 'Long spell for Lakemont now, a player short. Port Ellery are sitting very deep.' ),
	array( 'goal', '<strong>Lakemont Athletic 2–2 Port Ellery.</strong> A scramble in the box, and Harvold gets the last touch.', 'home', 'Harvold' ),
	array( '', 'The referee has a word with both benches. Everyone breathes.' ),
);

$gaffr_demo_minute = 68;
for ( $gaffr_demo_index = 0; $gaffr_demo_index < $gaffr_demo_count; $gaffr_demo_index++ ) {
	if ( $gaffr_demo_index ) {
		sleep( $gaffr_demo_seconds );
	}
	list( $gaffr_demo_kind, $gaffr_demo_text, $gaffr_demo_team, $gaffr_demo_player, $gaffr_demo_off ) = array_pad( $gaffr_demo_lines[ $gaffr_demo_index % count( $gaffr_demo_lines ) ], 5, '' );

	$gaffr_demo_entry = gaffr_save_entry(
		$gaffr_demo_post->ID,
		'gaffr-demo-live-match',
		array(
			'minute'    => ( $gaffr_demo_minute + 2 * $gaffr_demo_index ) . "'",
			'kind'      => $gaffr_demo_kind,
			'content'   => $gaffr_demo_text,
			'pinned'    => 'goal' === $gaffr_demo_kind,
			'team'      => $gaffr_demo_team,
			'player'    => $gaffr_demo_player,
			'playerOff' => $gaffr_demo_off,
		)
	);
	if ( is_wp_error( $gaffr_demo_entry ) ) {
		WP_CLI::error( $gaffr_demo_entry );
	}
	WP_CLI::log( sprintf( '%s Entry %d published.', wp_date( 'H:i:s' ), $gaffr_demo_entry['id'] ) );
}
