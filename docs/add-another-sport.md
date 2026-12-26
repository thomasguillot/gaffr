# Add another sport

How a small plugin adds the events and points of its sport.

Gaffr is a soccer plugin. The live blog, and the score, scorers and timeline that follow it, are not tied to soccer though: another plugin can add the events of its sport with two filters. This page shows how, and says what does not work yet.

## Example: rugby

A complete plugin. It adds three ways to score, with an icon of its own.

```php
<?php
/**
 * Plugin Name:      Rugby for Gaffr
 * Requires Plugins: gaffr
 */

add_filter( 'gaffr_icons', function ( $icons ) {
	$icons['rugby-ball'] = '<path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14Z"/>';
	return $icons;
} );

add_filter( 'gaffr_kinds', function ( $kinds ) {
	return $kinds + array(
		'rugby-try'        => array( 'label' => 'Try', 'icon' => 'rugby-ball', 'points' => 5 ),
		'rugby-conversion' => array( 'label' => 'Conversion', 'icon' => 'rugby-ball', 'points' => 2 ),
		'rugby-penalty'    => array( 'label' => 'Penalty', 'icon' => 'rugby-ball', 'points' => 3 ),
	);
} );
```

Icons are drawn on a grid of 24 by 24. The same set is in `tests/php/extension-test.php`, which plays a match with it.

## Two rules

- **Start every slug with the name of your plugin**, such as `rugby-try`. The slug is saved with every entry, so it cannot change later, and a plain `penalty` can clash with another plugin.
- **Never remove or replace Gaffr's own kinds.** The filter is for the whole site, and other matches on it use them. If a site removes one anyway, entries that have it keep their mark and their result, but nobody can enter new ones.

## When your plugin is turned off

The points are saved with an entry when it is published, so the score, the scorers and the timeline stay as they were. A change of the points is for new entries. Entries of your kinds lose their icon and label until the plugin is back, and keep the rest, also when somebody edits them. The label of a period of your own is gone from the scoreboard as well: it then shows the last minute, or "Ended".

## What a kind can say

| Key | What it does |
| --- | --- |
| `label` | Name in the menu and on the chip. Required. |
| `icon` | Name of an icon from `gaffr_icons`, or SVG markup. |
| `points` | Whole number that an entry adds to the score of its team. It also gives the entry a team and a player, lists the player as a scorer and marks a new entry as a key event. A goal has 1, the other kinds of Gaffr have none. |
| `team` | The entry has a team and a player, without points. For cards, for example. |
| `period` | `start` or `end`: the scoreboard shows the label in place of the minute, and the entry is put before or after the others with that minute. |
| `ends_match` | The scoreboard no longer shows the match as live, until an entry with a later minute or a new period follows. |
| `optional` | Offered only once an editor renames it. |

## What works without more code

- The score is the sum of the points. Entries without a team never count.
- Scorers are listed by team with their minutes, also on open pages.
- The timeline puts each event on the side of its team.
- Half-time and full-time work at any minute, such as 40 and 80. For quarters, add kinds with a `period`.
- The minute is free text. A number is a minute, gets its prime and sets the order. Any other text, such as "Q3 4 left" or "Lap 34", prints as typed, and those entries keep the order of publishing.
- An editor can rename kinds and the headings of Standings, in each block.

## What an extension cannot change yet

- **Field drawing.** A lineup has the soccer pitch, a plain area or none.
- **Formations.** The choices are those of soccer. An editor can type any other numbers with hyphens, such as 3-4-3-1, but an extension cannot add to the list or place players freely.
- **Table columns.** Standings has seven fixed columns: played, won, drawn, lost, goals, difference and points. They can be renamed and hidden, but none can be added.
- **Marks in a lineup.** Only goals, own goals, yellow cards and red cards are shown there. The live blog passes other scores on, but nothing draws them.
- **Kind of score.** The list of scorers has the minutes, but not whether it was a try or a penalty.
- **Own goals.** Only the kind `goal` has them.
- **Substitutions.** Only the kind `substitution` has a player who goes off.
- **End of a period without a minute.** It is put after stoppage time at 45, 90, 105 and 120 minutes. In a sport with other periods, give that entry its minute.
- **Words in the editor**, such as "Player" and "Not in the score", are the same for every sport.

These need a change in Gaffr itself. Functions that start with `gaffr_` and are not in the [reference](reference.md) are private, and can change in any version.
