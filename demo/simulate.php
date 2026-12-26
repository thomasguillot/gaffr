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
$gaffr_demo_post    = get_page_by_path( 'tarrow-bay-lantern-falls-live', OBJECT, 'post' );
if ( ! $gaffr_demo_post ) {
	WP_CLI::error( 'Run demo/seed.php first.' );
}

$gaffr_demo_lines = array(
	array( '', 'Wrenfield turns away from two and wins a corner.' ),
	array( '', 'Cleared at the near post. Fairlark has not lost a header all night.' ),
	array( 'yellow-card', 'Castellow takes one for the team.', 'home', 'Castellow' ),
	array( '', 'Osterby shoots early and Brisgrove holds on at the second attempt.' ),
	array( 'substitution', 'Stannick on for Rushmere, who gets a warm hand on the way off.', 'home', 'Stannick', 'Rushmere' ),
	array( '', 'Long spell for the visitors now. Tarrow Bay are sitting very deep.' ),
	array( 'goal', '<strong>Tarrow Bay 3–1 Lantern Falls.</strong> A scramble in the box, and Kestrelby gets the last touch.', 'home', 'Kestrelby' ),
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
