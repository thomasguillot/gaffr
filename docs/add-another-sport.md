# Add another sport

How a small plugin adds its sport to the blocks.

Gaffr is a soccer plugin. The live blog, and the score, scorers and timeline that follow it, are not tied to soccer though: another plugin can add a sport with three filters. Soccer posts stay exactly as they are. This page shows how, and says what does not work yet. A *kind* is what the editor calls a **Type**, such as Goal.

## Copy Gaffr Rugby

[Gaffr Rugby](https://github.com/thomasguillot/gaffr-extensions/tree/main/rugby) is the first extension, and it is made to be copied. It has tries, conversions and penalties, lineups of fifteen and seven on a rugby field, and tables with bonus points. Its README [goes through a copy step by step](https://github.com/thomasguillot/gaffr-extensions/tree/main/rugby#make-your-own), with hockey as the example.

For motor racing there is [Gaffr Racing](https://github.com/thomasguillot/gaffr-extensions/tree/main/racing).

![A rugby match: Brackenholt 27, Saltmarrow 21, with the scorers of tries, conversions and penalties, and the first events of the timeline](images/rugby.png)

## Or start small

This is a complete plugin too, in one file. It adds three ways to score, with an icon of its own, and a table with bonus points.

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
		'rugby-try'        => array( 'label' => 'Try', 'icon' => 'rugby-ball', 'points' => 5, 'short' => 'try', 'sport' => 'rugby' ),
		'rugby-conversion' => array( 'label' => 'Conversion', 'icon' => 'rugby-ball', 'points' => 2, 'short' => 'con', 'sport' => 'rugby' ),
		'rugby-penalty'    => array( 'label' => 'Penalty', 'icon' => 'rugby-ball', 'points' => 3, 'short' => 'pen', 'sport' => 'rugby' ),
	);
} );

add_filter( 'gaffr_sports', function ( $sports ) {
	$sports['rugby'] = array(
		'columns' => array(
			'played'      => array( 'short' => 'P', 'label' => 'Played' ),
			'difference'  => array( 'short' => 'PD', 'label' => 'Points difference' ),
			'rugby-bonus' => array( 'short' => 'BP', 'label' => 'Bonus points', 'priority' => 60 ),
			'points'      => array( 'short' => 'Pts', 'label' => 'Points' ),
		),
	);
	return $sports;
} );

add_filter( 'get_block_type_variations', function ( $variations, $block_type ) {
	if ( in_array( $block_type->name, array( 'gaffr/liveblog', 'gaffr/standings' ), true ) ) {
		$variations[] = array(
			'name'       => 'rugby',
			'title'      => 'Rugby ' . $block_type->title,
			'attributes' => array( 'sport' => 'rugby' ),
			'isActive'   => array( 'sport' ),
		);
	}
	return $variations;
}, 10, 2 );
```

Save it as `wp-content/plugins/rugby-for-gaffr/rugby-for-gaffr.php` and activate it under **Plugins**. Turn off Gaffr Rugby first, if you have it. Then add a **Rugby Live Blog** to a post: **Type** in an entry now lists Try, Conversion and Penalty.

The variations put a Rugby Live Blog and Rugby Standings in the block inserter. That is how an editor chooses the sport: there is no setting, and a block without one is for soccer.

Icons are drawn on a grid of 24 by 24. `tests/php/extension-test.php` plays a match with a set like this.

## Choose Gaffr's Types for your sport

Without more code, the **Type** menu of your sport has your own Types and most of Gaffr's. It shows Yellow card, Red card, Substitution, Kickoff, Halftime and Full time, because Gaffr does not know that your sport has none of them. A live blog of a sailing race would offer **Yellow card**.

The `kinds` key of your sport says which of Gaffr's Types to offer instead. It takes their slugs:

```php
$sports['sailing'] = array(
	'kinds' => array( 'update', 'full-time' ),
);
```

Without the key, all of them are offered, and the optional ones once an editor renames them. With an empty array, none is.

These are the Types you can list:

| Slug | Label | What it is for |
| --- | --- | --- |
| `update` | Update | Any news. It is optional: unlisted, it shows only once renamed. |
| `yellow-card` | Yellow card | A warning for a player. |
| `red-card` | Red card | A player sent off. |
| `card` | Card | A card of another color, under a new name. It is optional. |
| `substitution` | Substitution | One player comes on for another. |
| `kick-off` | Kickoff | The start of a period. |
| `half-time` | Halftime | The end of a period. |
| `full-time` | Full time | The end of the match. The scoreboard no longer shows it as live. |

A listed Type is offered even if it is optional, with no need to rename it.

`goal` and `review` belong to soccer and cannot be listed. If you list one of them, misspell a slug or name a Type of another sport, Gaffr ignores that slug without a warning. The other slugs in your list still work. If a Type you listed is not in the menu, compare it with the table.

Your own Types need no listing. A Type with your `sport` is always offered, unless it is optional and not renamed. So are Types that other plugins add without a sport.

The list only changes the menus of the editor. An entry that already has another Type keeps it, with its chip on the page, and its menu still shows it. An editor who picks another Type for that entry cannot go back.

### A complete example

A sailing race with two Types of its own, and two of Gaffr's:

```php
<?php
/**
 * Plugin Name:      Sailing for Gaffr
 * Requires Plugins: gaffr
 */

add_filter( 'gaffr_kinds', function ( $kinds ) {
	return $kinds + array(
		'sailing-start' => array( 'label' => 'Start', 'icon' => 'play', 'sport' => 'sailing' ),
		'sailing-mark'  => array( 'label' => 'Mark rounding', 'icon' => 'update', 'sport' => 'sailing' ),
	);
} );

add_filter( 'gaffr_sports', function ( $sports ) {
	$sports['sailing'] = array(
		'kinds' => array( 'update', 'full-time' ),
	);
	return $sports;
} );

add_filter( 'get_block_type_variations', function ( $variations, $block_type ) {
	if ( 'gaffr/liveblog' === $block_type->name ) {
		$variations[] = array(
			'name'       => 'sailing',
			'title'      => 'Sailing Live Blog',
			'attributes' => array( 'sport' => 'sailing' ),
			'isActive'   => array( 'sport' ),
		);
	}
	return $variations;
}, 10, 2 );
```

Save it as `wp-content/plugins/sailing-for-gaffr/sailing-for-gaffr.php`, activate it and add a **Sailing Live Blog** to a post. **Type** in a new entry then offers **None**, **Update**, **Full time**, **Start** and **Mark rounding**.

## Rules

- **Start the slugs of kinds, icons and columns with the name of your plugin**, such as `rugby-try`. They are saved with entries and tables, so they cannot change later, and a plain `penalty` can clash with another plugin. Gaffr's own columns keep their names. `team`, `crest`, `zone`, `highlight`, `form`, `movement`, `was` and `position` are not free: a column with one of these names is left out.
- **To style a column of your own**, use `.gaffr-standings__column--` and its name, such as `.gaffr-standings__column--rugby-bonus`. Gaffr's own columns, and `goals`, have `.gaffr-standings__points` and so on.
- **Use the plain name of the sport as its slug**, such as `rugby`, and not that of your plugin. It is saved in every block. Plugins for the same sport share it, so that another one can take over old posts. If two are active, the last one wins, so use only one at a time.
- **Give your kinds a `sport`.** Without one they are offered in every live blog and timeline on the site, also those for soccer.
- **Never remove or replace Gaffr's own kinds.** The filter is for the whole site, and other matches on it use them. If a site removes one anyway, entries that have it keep their mark and their result, but nobody can enter new ones.

## When your plugin is turned off

The points are saved with an entry when it is published, so the score stays, and so do the names and minutes of the scorers and the events in the timeline. What comes from your kinds is gone until the plugin is back: the note after a minute, so "Marsh 13′ (con)" is "Marsh 13′", and the label in place of a missing name, so "Penalty 30′" is "30′". A change of the points is for new entries. Entries of your kinds lose their icon and label until the plugin is back, and keep the rest, also when somebody edits them. The label of a period of your own is gone from the scoreboard as well: it then shows the last minute, or "Ended".

A lineup keeps its players and loses the markings. Players in places of your own go back to the rows of the formation. A table has the columns of soccer again, and keeps the numbers in yours for when the plugin is back. Save headings and labels that have to stay, such as "Points for and against", in the attributes of your variation.

## What a kind can say

| Key | What it does |
| --- | --- |
| `label` | Name in the menu and on the chip. Required. |
| `icon` | Name of an icon from `gaffr_icons`, or SVG markup. |
| `points` | Whole number that an entry adds to the score of its team. It also gives the entry a team and a player, lists the player as a scorer and marks a new entry as a key event. A goal has 1, the other kinds of Gaffr have none. |
| `team` | The entry has a team and a player, without points. For cards, for example. |
| `period` | `start` or `end`: the scoreboard shows the label in place of the minute, and the entry is put before or after the others with that minute. |
| `ends_match` | The scoreboard no longer shows the match as live, until an entry with a later minute or a new period follows. |
| `short` | Goes after the minute in the list of scorers: "Marsh 13′ (con)". Without a player, the list has the label in place of the name. |
| `sport` | Offered only in blocks with this `sport`. The kinds of Gaffr without one, such as cards, substitutions and halftime, are there in every sport that does not [list its own](#choose-gaffrs-types-for-your-sport). |
| `optional` | Offered only once an editor renames it, or when a sport [lists it](#choose-gaffrs-types-for-your-sport). |

## What a sport can say

| Key | What it does |
| --- | --- |
| `kinds` | Slugs of Gaffr's Types to offer. See [Choose Gaffr's Types for your sport](#choose-gaffrs-types-for-your-sport). |
| `columns` | Columns of a table after the team, in order, keyed by slug. Each has a `label` with the full name, and a `short` heading. Gaffr's own are `played`, `won`, `drawn`, `lost`, `for`, `against`, `difference` and `points`. A table is sorted by `points`, then by `difference`, which is worked out from `for` and `against` when it is empty. With `goals` in place of those two, a sport has both numbers in one column. A narrow table leaves columns out, the one with the lowest `priority` first, and those with the same one together. It is a number from 1 to 99, and optional: `difference` has 90, `played` 80, `won`, `drawn` and `lost` 70, `for`, `against` and `goals` 40, and one of your own just under 60. `points` always shows. |
| `formations` | Formations of a lineup, keyed by numbers with hyphens such as `3-2-2`. Each has a `label` and `places`: x and y of every player, in percent of the field from the top left, as `array( 26, 10 )`, also in right-to-left languages. If one of them is not two numbers, the players go in rows. The first formation is the default. |
| `field` | The markings: a `label` for the setting, and `shapes` in SVG on a field of 300 by 380. They are drawn as lines of 1.5 in the color of the text. |

Gaffr ignores keys that it does not know, so a plugin can use one from a newer version.

## What works without more code

- The score is the sum of the points. Entries without a team never count.
- Scorers are listed by team with their minutes, also on open pages.
- The timeline puts each event on the side of its team.
- Halftime and full time work at any minute, such as 40 and 80. For quarters, add kinds with a `period`.
- The minute is free text. A number is a minute, gets its prime and sets the order. Any other text, such as "Q3 4 left" or "Lap 34", prints as typed, and those entries keep the order of publishing.
- An editor can rename kinds and the headings of Standings, in each block.

## What an extension cannot change yet

- **Marks in a lineup.** Only goals, own goals, yellow and red cards and substitutions are shown by a player.
- **Own goals.** Only the kind `goal` has them.
- **Substitutions.** Only the kind `substitution` has a player who goes off.
- **End of a period without a minute.** It is put after stoppage time at 45, 90, 105 and 120 minutes. In a sport with other periods, give that entry its minute.
- **Words in the editor**, such as "Player", "Coach" and "Pitch", are the same for every sport. An editor can rename "Substitutes" and "Coach", and so can a variation.

These need a change in Gaffr itself. Functions that start with `gaffr_` and are not in the [reference](reference.md) are private, and can change in any version.
