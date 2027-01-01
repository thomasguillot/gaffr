# Gaffr

A live blog and match blocks for soccer (football). The live blog also works for other events.

Add the Live Blog block to a post and publish entries from it. Each one goes live at once, without saving the post, and pages that readers have open update by themselves. Eight more blocks cover the rest: scoreboard, timeline, stats, lineup, form guide, player card, standings and live scores. A competition ties the matches of a league together, so that a goal in one live blog changes the table on every page.

Works with any block theme. Needs WordPress 7.2 and PHP 8.3.

## Development

Needs Node 22.22 or later and Composer.

```bash
npm install
composer install
npm start        # build and watch
npm run build    # production build into build/
npm test         # JavaScript unit tests
npm run lint     # JavaScript, CSS and PHP
```

| Path | What it is |
| --- | --- |
| `gaffr.php` | Plugin file: registers the blocks. |
| `includes/` | Storage, REST routes, structured data and the live blog. |
| `includes/blocks/` | Rendering, one file per block. |
| `src/<block>/` | Editor code and styles, one folder per block. A block's child block has a folder inside it. |
| `src/liveblog/view.js` | Keeps a live blog up to date on open pages, with `followers.js` and `polling.js`. |
| `src/live-scores/view.js` | Does the same for live scores and tables that follow a competition. |
| `src/competition/` | The screen of a competition. |
| `src/shared/tabs.js`, `src/shared/announcer.js` | What both scripts on open pages share: closed tabs, and the one place that screen readers hear news from. |
| `includes/patterns.php` | The patterns for a match page. |
| `src/shared/` | Style tokens and editor controls shared by the blocks. |
| `tests/` | Unit, PHP and browser tests. |
| `demo/` | Demo content for development. Not shipped. See [demo/README.md](demo/README.md). |
| `docs/` | Documentation, also on the site of Gaffr. Not shipped. |
| `bin/` | Release scripts, and the one that writes `docs/reference.md`. |

`build/` is not committed. `npm run release:archive` puts the plugin zip in `release/`, from a fixed list of paths.

### PHP tests

They need the [WordPress test library](https://make.wordpress.org/core/handbook/testing/automated-testing/phpunit/). Point `WP_TESTS_DIR` at it, then run `npm run test:php`.

### Browser test

Selects every block, filled and empty, and checks that its height stays the same. Then tries every block in the layouts of WordPress, undo, autosave, content-only editing and a synced pattern. Then checks league tables and a live match on a phone. Then runs the live flow with a reader and an editor side by side, a round of a league with several of both, and a match page in tabs. Needs a throwaway site with the plugin active, where it creates its own posts and users and deletes them afterward.

```bash
SITE_URL=https://example.test WP_CLI="wp --path=/path/to/site" npm run test:e2e
```

## The live blog

### Data model

Each entry is a post of the type `gaffr_entry`, which has no screens, URLs or REST routes of its own. Nobody has the capabilities to edit one as a post, so the routes below are the only way in.

| Where | What |
| --- | --- |
| `post_parent` | The post that contains the block. |
| `post_content` | The text, limited to bold, italic, strikethrough, code, links and line breaks. |
| `post_date` | When it was published. Sets the order. |
| `post_modified_gmt` | When it last changed. Sets the cursor. |
| `_gaffr_liveblog` | The block's `liveblogId` attribute. |
| `_gaffr_minute`, `_gaffr_kind`, `_gaffr_image`, `_gaffr_pinned` | The rest of the entry. |
| `_gaffr_team`, `_gaffr_player`, `_gaffr_player_off` | Team (`home` or `away`) and player, for goals, cards and substitutions. In a substitution they are the player who comes on and the one who goes off. |
| `_gaffr_points` | What the entry adds to the score, from its kind when it was published. The score stays when the plugin that added the kind is turned off or changes its points. |

A live blog is identified by its post **and** its ID. Two blocks in a post have different IDs, and the same block pasted into another post has a different parent, so neither shares entries by accident. Duplicating a block in the editor gives the copy a new ID.

Entries are posts because that brings dates, authors, caching, import and export with it, and saving one never touches the post around the block. An entry keeps the attachment ID of its image, so after an import into a site that already has content, an entry can show another image until its own is set again.

The status and its times are in the parent's `_gaffr_liveblog_<id>` meta, any renamed kinds in `_gaffr_liveblog_labels_<id>`, values set by hand for scoreboards that follow the live blog in `_gaffr_liveblog_score_<id>`, and what was published for a block of another plugin in `_gaffr_liveblog_follower_<id>_<block>`, so they also change without saving the post. The score itself is not stored: it is counted from the entries. Order, length and other display settings are block attributes, saved with the post.

A deleted entry goes to the trash. That is how open pages learn that it is gone, and how **Recently Deleted** in the block can bring it back. WordPress empties the trash after 30 days. Deleting the post for good deletes its entries.

A live blog in a synced pattern has separate entries on each page that shows the pattern, but nobody can publish any: WordPress locks what is inside a synced pattern. The block says so in the editor. Detach the pattern in the post first. The entries it had there stay.

### Blocks that follow

A scoreboard in a post with a live blog follows it from the start, whichever was added first. So does a timeline without events of its own. Nothing is saved for that: `gaffr_get_followed_id()` works it out on the page, and `src/shared/follow.js` in the editor. With several live blogs it is the first one. The source menu in the toolbar offers the others, and **Entered manually**.

| Saved attributes | Follows |
| --- | --- |
| Neither `source` nor `liveblogId` | The first live blog in the post. |
| `liveblogId` | That one. |
| `"source": "liveblog"`, timeline only | The one in `liveblogId`, or else the first, also when the timeline has events of its own. |
| `"source": "manual"` | None, also when there is a live blog. |

A block in a template or a synced pattern follows the live blog of the post it is shown in. A lineup in a template does too, but open pages do not update it.

`gaffr_count_match()` in `includes/match.php` makes the score, scorers and minute from the entries:

- **Score.** The points of the entries with a team: 1 for a goal. Goals without one never count, and the editor says so at the entry. Before the first minute, kickoff or goal there is no score.
- **Scorers.** Listed by team, each player once: "Pellwick 13', 60' (pen)". Anything in parentheses after the name goes after the minute, so an own goal is a goal for the team it counts for, with the player as "Vintner (og)". It is stored that way in any language and shown in that of the site.
- **Minute.** The field is free text. A number, such as 13 or 45+2, is a minute: it gets its prime and sets the order of play. Any other text, such as "Lap 34", prints as typed, and those entries keep the order of publishing. The scoreboard has the minute of the latest entry in the order of play, so 46' stays when an entry for 45+2' is published after it. Kickoff, Halftime and Full time show their label. Nobody updates a minute that no longer holds, so after 4 minutes (`GAFFR_MINUTE_LIFETIME`) the scoreboard has the status of the live blog in its place, such as "Live", until the next entry with one. The end of a period stays. Open pages and those from a cache know when from `data-gaffr-until`, and do it without a request of their own. They take the time from the `Date` and `Age` headers of the last answer, because the clock of a device can be wrong. An entry without a minute changes nothing, and a time of day such as 7:45 PM is ignored. Once the live blog has ended, it reads "Full time" if there was such an entry, or else "Ended".

An edited, deleted or restored entry corrects all of it, on open pages too.

What an editor types into a scoreboard that follows wins, for that field only. It has a mark in the editor. **Update Score** publishes it at once, without saving the post, and **Use Live Blog** or an empty field goes back to the count. Values that were typed before the live blog was added are kept in the same way.

The live blog tells the story, and the other blocks give the facts. A timeline that follows shows the key events in the order of play, on the side of their team, each as `gaffr_get_short_form()` has it: the kind and the player, such as "Goal Pellwick" or "Second yellow card Vintner". An entry with neither has the first words of its text. The list of key events in the live blog has the same on one line, with the team. It is left out while a timeline in the post follows that WordPress hides from nobody, unless `showKeyEvents` is `true`. Nothing is saved for that: `gaffr_has_timeline()` works it out on the page, and `useHasTimeline()` in the editor.

Two facts need the whole match, and `gaffr_add_match_facts()` adds them: a yellow card that is the second of a player, and the score at the end of a period. With a score that was corrected by hand, only the entry that ends the match has one. An event without a scoreboard or a goal has none. A new goal, red card or second yellow card is a key event from the start, when a scoreboard or timeline follows. It takes the team names from the scoreboard, or else the lineups, unless it has its own.

When the live blog is removed from the post in the editor, the blocks keep what they showed as typed content.

Open pages refresh them from the live blog's own requests, so they make none of their own, and all stop when the live blog ends.

#### Goals, cards and substitutions in lineups

A lineup in a post with a live blog follows it too. `includes/players.php` gives the Goal, Yellow card, Red card and Substitution entries with a team and a player to the players, starting or substitute. `src/shared/lineups.js` does the same in the editor, and both are tested with `tests/fixtures/lineups.json`.

- **Side.** The one chosen in the toolbar, or else that of the team name on the scoreboard or timeline, or else by order: the first lineup is home, the second away. A single lineup with another name than both teams follows neither until a side is chosen, and says so in the editor.
- **Player.** Names match without case, accents and punctuation. A first name can be missing or an initial, on either side. A name that fits two players marks nobody, unless it is exactly that of one. The player field suggests the players of the chosen team, and an entry that marks nobody says so in the editor.
- **Own goals.** An entry has the team that gets the goal, and "(og)", "(own goal)" or the translation of "OG" after the player. The mark goes to that player in the other team's lineup.
- **Cards.** Two yellow cards become a second yellow card, with or without an entry for the red one. One yellow and one red show both, because nobody can tell whether the red was straight. The Card kind is for other sports and is not shown.
- **Substitutions.** The player who comes on gets an arrow up with the minute, the one who goes off an arrow down. With several, the last minute of each counts.

What is entered in a lineup is `goals`, `ownGoals`, `card`, `on` and `off` on the player. The last two are minutes, empty when the minute is not known. A lineup that has any of them follows nothing until someone chooses the live blog, which clears them. **Entered manually** copies the current ones and stops following.

### Several people

The live blog is made for more than one person: entries are saved one by one, each editor shows the others' within 10 seconds, and nobody overwrites an entry unseen. WordPress is not. It locks a post while somebody has it open, and a second person can only leave or take over, which locks out the first. Without a change, these work:

- One person with the post open in several windows or devices.
- Several people who take turns.
- Several people who use the routes below, for example from an app of their own. The lock does not apply to them.

For several people in the editor at once, a site has to turn the lock off for its live posts. The `show_post_locked_dialog` filter alone is not enough: it lets the second person in, and the next heartbeat locks one of the two out. This does both, and was tested with two people in WordPress 7.2:

```php
add_filter( 'show_post_locked_dialog', '__return_false' );
add_action( 'admin_init', function () {
	remove_filter( 'heartbeat_received', 'wp_refresh_post_lock', 10 );
} );
```

It applies to every post, and then nothing protects the post itself: who saves it last wins, with all blocks as they have them. Entries, the status, kind labels and values of a scoreboard that follows are safe, because they are not saved with the post. So let one person save the post, and the others only publish entries.

### Routes

All under `gaffr/v1/liveblogs/<post>/<liveblog>`.

| Route | Method | Who | What |
| --- | --- | --- | --- |
| `/updates` | GET | Everyone | What changed since a cursor. |
| `/` | GET, PUT | Editors of the post | Read everything, or only the key events with `pinned`; change the status, the kind labels or the values set by hand. With `counted`, the count is included, and the goals and cards of players. |
| `/entries` | POST | Editors of the post | Publish an entry. |
| `/entries?deleted=1` | GET | Editors of the post | The 20 entries that were deleted last. |
| `/entries/<id>` | PUT, DELETE | Editors of the post | Edit, pin, move or delete an entry. `date` sets when it was published, and with it its place. |
| `/entries/<id>/restore` | POST | Editors of the post | Undo a deletion. |

"Editors of the post" means anyone with the `edit_post` capability for it, checked with the usual REST cookie and nonce or an application password.

`/updates` answers with a 404 unless the post is published, has no password and contains the block, itself or in a synced pattern. Errors are sent with `Cache-Control: no-store`. It takes `time` (`label` or `clock`), `kinds` (0 or 1), `timeline` (0 or 1, when a timeline on the page follows the live blog) and `since`, a cursor. Without `since` it answers with the last 10 changes. It returns:

```json
{
	"revision": 1798237121,
	"status": "live",
	"statusLabel": "Live",
	"from": 1798236940,
	"cursor": 1798237118,
	"updated": 1798237058,
	"entries": [ { "id": 42, "date": 1798237058, "version": "0c1f5e2a9b", "html": "<li …>" } ],
	"deleted": [ 41 ],
	"ids": [ 38, 39, 42 ],
	"labels": { "goal": "Goal", "…": "…" },
	"keyEvents": "<li …>",
	"state": "live",
	"calledOff": "",
	"score": { "home": "2", "away": "1", "status": "67&#8242;", "state": "live", "homeScorers": "<li>…</li>", "awayScorers": "", "edited": [ "status" ], "until": 0, "late": "Live" },
	"timeline": "<li …>",
	"lineups": { "5f0c2b7d1e": "<span …>" },
	"blocks": { "gaffr-racing/results": "<div …>" }
}
```

`entries` and `deleted` hold what changed. `entries` also has the yellow cards and the ends of periods, because a change to another entry can change what those show. Their `version` changes with it. A page whose cursor is below `from` has missed more than that, and asks again with `since`. `ids` lists every entry there is. The page removes any it has that is not listed, which covers entries deleted for good, and asks for everything once if one is missing. `state` is that of the scoreboards that follow: `scheduled`, `live` or `ended`. `calledOff` is "Abandoned" or "Postponed" when an editor has set the match to that in its competition, and the scoreboards then say so. `score` has the values to show. `until` says when its minute has to make place for `late`, and is 0 when it stays. `edited` lists the values that were set by hand through the live blog. The others do not replace what was typed into a scoreboard itself, which is listed in its `data-gaffr-typed`. `timeline` is only there when asked for. `lineups` is only there when a lineup in the post follows, so the URL stays the same. It has the players with a goal or card, by the key in their `data-gaffr-player`, which is made of the team, number and name: a change to the lineup does not move a mark to someone else. `blocks` is only there when a block of another plugin in the post follows, and has its markup.

The page ignores a response with a `revision` below its own: that is an older answer from a cache.

The cursor is the time of the last change. A request also repeats the 10 seconds before it, so that an entry saved in the same second, or by a slow request, is not missed. The page skips any entry whose `version` it already has.

A `PUT` with an outdated `version` gets a 409 with the current entry.

### Caching

Every open page asks for the same URL and gets the latest changes. WordPress keeps that answer until something changes, so it is made once, not once per reader.

- **Revision.** Every change to an entry, the status, the score or the kind labels raises a number kept with the post, in `_gaffr_liveblog__revision`. Two live blogs in a post share it. A page prints the revision it was made from, and ignores an answer with a lower one: that comes from a cache that is behind.
- **Stored answer.** The answer is stored with its revision in the object cache, or in a transient without one. A poll without news runs no query for entries. The answer is made again when the revision changes, and after a minute in any case, straight from the database. That covers what raises no revision, such as an image's alt text. With an object cache, one request makes the new answer while the others get the previous one. Only this answer and the one with every entry (`since=0`) are stored.
- **Latest changes.** The answer holds the last 10 changes, and `from` says how far back they go. A page that has missed more asks once more with its cursor. A page from a cache therefore catches up at once.
- **Headers.** `Cache-Control: public, max-age=0, s-maxage=10, stale-if-error=60` and an `ETag`. Browsers ask every time and get an empty 304 without news. A shared cache keeps an answer for 10 seconds, so an entry arrives within the block's interval plus 10 seconds.
- **Only the URL counts.** Options are read from the query string. Anything but a plain GET without a body is answered with `no-store`, and so are errors and requests by someone who is logged in. Otherwise anyone could put an answer of their own in a shared cache.
- **Privacy.** Every request that reaches WordPress checks that the post is public before the stored answer is used. After a post is unpublished, a shared cache can still have the last answer for 10 seconds, or for another 60 while the site fails.
- **Pace.** Each page picks a pace between 80% and 100% of the interval, so that readers who arrive together do not keep asking together. After an error the wait doubles, up to 15 minutes, and a slow answer makes it longer too. A hidden tab does not ask, and catches up on return. Several live blogs on a page share a timer. Before the start a page asks about every 5 minutes. It stops at Ended and after a 404, and a page printed after the end makes no requests.
- **Page cache.** Changing the status clears the post's cache with `clean_post_cache()`, which page cache plugins listen to. So does any change to the entries, score or kind labels after the live blog ended, and when its match is called off then. Before that, publishing an entry does not: on a busy page it would empty the cache every minute. Use `gaffr_entry_saved` to do so anyway.

A site needs none of this set up. For a busy match, a host can add:

1. A persistent object cache.
2. A shared cache for `/wp-json/gaffr/` that keeps the query string and the times in `Cache-Control`. Leave the route out of a cache that cannot. In nginx, `fastcgi_cache_use_stale updating` with `fastcgi_cache_background_update on` sends one request for an answer that ran out, instead of several.
3. A purge, to keep answers longer than 10 seconds:

```php
add_action( 'gaffr_updates_changed', function ( $post_id, $url ) {
	my_cdn_purge_prefix( $url );
}, 10, 2 );
add_filter( 'gaffr_updates_max_age', function () {
	return 60;
} );
```

`gaffr_updates_changed` runs after every change, and when a post with a live blog is unpublished, gets a password, has its content edited or is deleted for good. It does not run when a synced pattern that holds the block is edited or unpublished. The answer then stays in a shared cache until its time runs out.

### Competitions

| Where | What |
| --- | --- |
| `gaffr_competition` posts | One block, `gaffr/competition`, with `sport`, `rules`, `options`, `ties`, `zones`, `teams` and `tableUntil`. The type has a screen and no page. Its capabilities are all `edit_others_posts`, and its core REST routes are only for people who have it. |
| `_gaffr_competition_rounds` | Names of rounds that were renamed, keyed by number. |
| `gaffr_match` posts | One for each match, child of the competition. |
| `_gaffr_match_home`, `_gaffr_match_away` | IDs of the teams. They stay when a name changes. |
| `_gaffr_match_round`, `_gaffr_match_kickoff`, `_gaffr_match_asked`, `_gaffr_match_status`, `_gaffr_match_started`, `_gaffr_match_called`, `_gaffr_match_moved`, `_gaffr_match_counts`, `_gaffr_match_note` | Round, kickoff, the kickoff that its live blog asked for last, status, when it went live, when it was called off, when it got a new kickoff after that, whether the score of an abandoned match counts, and the note for readers. |
| `_gaffr_match_home_score`, `_gaffr_match_away_score` | The score. Other numbers of a sport end in their slug. |
| `_gaffr_match_liveblog`, `_gaffr_match_former`, `_gaffr_match_minute`, `_gaffr_match_origin`, `_gaffr_match_fed` | The live blog that feeds it, those that did before with the kickoff that each asked for, its minute, whether only a live blog has added the match, and whether the score is from it. |

**The table is never saved.** `gaffr_get_live_table()` in `includes/table.php` adds the results to the starting table each time. So a correction needs no undo, and there is one place with arithmetic: the editor gets its preview from there too.

**The date decides, not the round.** `gaffr_group_matches()` puts matches together that are played within some days. A match that was moved keeps the name of its round and belongs to the group of its date. Movement compares with the table before the first kickoff of the group.

**The live blog says which match it is about**, in `competition`, `homeTeam`, `awayTeam` and `kickoff`. `gaffr_sync_match()` finds or adds the match when the post is public, and writes the score after each entry. It then reads the revision of the live blog again, and starts over if somebody else has published in the meantime. No route lets an author write to a match.

**A match is added once.** `gaffr_with_matches_locked()` writes an option with the name of the competition for that moment, because only one request can.

**The starting table goes until a kickoff**, in `tableUntil`: that of the last match it has. Any later match counts, whatever its round is called.

**Typed scores** change in one SQL statement each: an addition, or a value that is only written while the one that was seen is still there.

**Answers.** `/gaffr/v1/competitions/<id>/updates` is stored and sent like `/updates` of a live blog, with a revision of its own. It is made as for somebody who is not signed in, so everyone shares one, also on pages for signed-in readers. It has the list of matches as HTML, and the table as data that the script puts into the rows of the page, because blocks can leave out columns. The route of a live blog adds the stored answers of the competitions in its post under `competitions`, so its pages do not ask twice, and a goal in another match does not make it old.

### Why not the Interactivity API

Entries arrive as HTML from the server, and the Interactivity API has no directive that inserts HTML. The script would have had to work around it for its main job, so it is a small module without dependencies instead.

### Patterns and tabs

`gaffr/live-match` and `gaffr/live-match-tabs` are in the category Soccer. In both, Live Scores and Standings have no competition of their own (`competition` is 0) and show that of the first live blog in the post.

The tabs are the Tabs block of WordPress with the class `gaffr-tabs`. Its style is a file of its own, `src/tabs/tabs.scss`, which `webpack.config.js` adds to the build and which loads with the Tabs block. WordPress has no place for a number in a tab, so the script puts a `.gaffr-tabs__count` into the button that has the place of the panel. It takes no space of its own: it sits in the padding, so no tab moves. The Tabs block must not have an anchor. WordPress 7.2 then has two controllers for the same tabs, and each arrow key counts twice.

All news of a page goes through `#gaffr-announcer`, an element at the end of the body, because nothing in a closed tab is read out. A goal in the live blog and the table that follows it make one message.

### Hooks

| Filter | Changes |
| --- | --- |
| `gaffr_kinds` | The kinds: arrays with a `label` and an `icon` (a name from `gaffr_get_icons()` or SVG markup), keyed by slug. With `optional` set, a kind is only offered once it is renamed or used. With `team`, entries can have a team and a player. With `points`, they have both, and each one adds that many to the score of its team: a goal has 1. With `key_event`, a new entry is marked as a key event, as those with points are. Start your slugs with the name of your plugin, and never remove Gaffr's own kinds. See [Add another sport](docs/add-another-sport.md). With `short`, scorers say how. With `sport`, it is only offered in blocks for that sport. With `period` set to `start` or `end`, scoreboards show its label in place of the minute. With `ends_match`, they also stop showing the match as live, until an entry with a later minute or a new period follows. |
| `gaffr_sports` | Sports besides soccer, with the columns of a table, the formations and field of a lineup, and which of Gaffr's own Types they offer. Soccer posts never use them. |
| `gaffr_followers` | Blocks of other plugins that follow a live blog, such as the results of a race. `includes/followers.php` finds the block in the post, passes the entries to the function of the plugin and renders the result, for the page and for open pages. See [Add another sport](docs/add-another-sport.md#let-a-block-of-yours-follow-the-live-blog). |
| `gaffr_liveblog_interval` | Seconds between requests. 5 or more. |
| `gaffr_updates_max_age` | How many seconds a shared cache may keep a response. 10 by default. |
| `gaffr_updates_stale_if_error` | How many seconds longer it may use one while the site fails. 60 by default. |
| `gaffr_liveblog_is_public` | Whether everyone may read a live blog. |
| `gaffr_competition_interval` | Seconds between requests for a competition. 15 or more, 60 by default. |
| `gaffr_competition_is_public` | Whether everyone may see a competition. |
| `gaffr_liveblog_schema` | The structured data. Return an empty array for none. |

| Action | Runs after |
| --- | --- |
| `gaffr_entry_saved` | An entry is published, edited or restored. |
| `gaffr_entry_deleted` | An entry is deleted. |
| `gaffr_liveblog_status_changed` | The status changes. |
| `gaffr_follower_saved` | Attributes of a block of another plugin that follows a live blog are published without saving the post. |
| `gaffr_score_saved` | Values are set by hand for scoreboards that follow a live blog. A goal runs `gaffr_entry_saved` instead. |
| `gaffr_updates_changed` | The responses to readers have changed. Gets the post ID and the start of their URLs. |
| `gaffr_match_saved` | A match of a competition is added or changed, by hand or by its live blog. |
| `gaffr_competition_changed` | The scores or the table of a competition have changed. Gets its ID and the start of its URL. |

```php
add_filter( 'gaffr_kinds', function ( $kinds ) {
	$kinds['matchday-penalty'] = array( 'label' => 'Penalty', 'icon' => 'goal' );
	return $kinds;
} );
```

### Removing the plugin

Deactivated, the blocks print nothing and the rest of the page is unchanged. Deleting the plugin keeps the entries and competitions, unless `GAFFR_REMOVE_DATA` is set to `true` in `wp-config.php`.

## The other blocks

They are saved with the post, except for what follows a live blog. What an editor can leave out has its own attribute, `true` by default. While one is `true`, the editor keeps a place for the part, and the page prints it only once it is filled in.

| Block | Attributes |
| --- | --- |
| Scoreboard | `showCompetition`, `showScorers`, `showVenue` |
| Lineup | `showBench` for the substitutes, `showCoach` |

Turning one off keeps what was entered.

A scoreboard never breaks the name of a team inside a word. When the names need more room than there is next to the score, each team gets a row of its own. That depends on the longest word and the length of the score, so short names stay side by side on a phone, and the status changes nothing. A long text before the match also gets a row.

In a lineup, `captain` is `true` on the player who wears the armband, in `players` or `bench`. If several have it, the page shows the first.

### Team names

Match stats, and a timeline with events typed by hand, show the names of the scoreboard in the post until they have their own. With scoreboards of different matches in the post they do not.

### Pasting a team sheet

Several lines pasted in a player of a lineup fill the players from there on, and then the substitutes. Each line has a name, with a shirt number before or after it if there is one. "(C)" marks the captain, and what comes after a line "Substitutes" goes there.

### Goals and goal difference

A row of Standings has `for` and `against`. `difference` is saved only when somebody typed one, because leagues correct tables. Without it `gaffr_get_goal_difference()` works it out on the page, and `getGoalDifference()` in the editor, where it shows in the empty cell. **Sort by points** uses it too. A sport that defines `goals` as a column has both numbers in one cell, and its own `difference`.

A table shows the columns that fit in the block, whatever the width of the screen. `gaffr_get_standings_room()` counts for each column how many there are up to it, from the highest priority, and `gaffr_get_standings_width()` works out how many `em` a block needs for that number, with the marks for movement, the crests and the last results that the table has. A word of up to 13 letters in a name then stays in one piece. `src/standings/room.js` does the same in the editor. The heading and the cells get the width as a class, `gaffr-standings__room--28`, and the stylesheet has a container query for each width. So columns that are off leave their room to the next ones, larger text counts as less room, and a heading always hides with its cells. They hide at a width of zero, because Chromium can crash when `display: none` in a container query takes a whole column out of a table.

The last results are a column of the table at every width, for screen readers too. Where there is no room for it, the stylesheet puts the cell under the name of the team: `gaffr-standings__table--form-40` says from which width there is.

The editor adds `has-all-columns` to a block that somebody clicks or types in, which shows every column and scrolls sideways.

### Form and Last updated

Both are off in a new table, which then has the same HTML as without them. Turning Form off keeps the results in the block, as with the other columns. `form` on a row has the last results in the letters W, D and L in every language, the newest at the end. The editor shows and takes those of the language of the site. The chips are those of the Form Guide: `gaffr_render_result()` and the mixin `result` in `src/shared/tokens.scss`.

`updated` is a Unix timestamp. `changeRows()` in `src/standings/updated.js` saves it with each change to the names, numbers or order, in the same update, also while `showUpdated` is off. So undo takes it back, and saving the post does not touch it. The line is a `figcaption` with the class of WordPress, `wp-element-caption`, and takes the caption style of the theme. The block is a `figure` then, named by the title of the table.

### Movement

Off in a new table, with the same HTML as without it. The movement is worked out: `changePlayed()` in `src/standings/movement.js` sees a round start when a team that had a `played` gets a higher one than any team had, by typing or pasting. A first number starts none, and neither does a table that has seen no round and still has a team without one, so a new table can be typed in any order. At the start of a round it gives each row its place from before in `was`. It is on the row, and not a list of names, so it survives renaming, moving and undo. It is saved with the change of the number, also while the column is off, because it shows nowhere and nobody could work it out later.

`was` has the places before the last two rounds, and `rounds` the highest `played` that belongs to each. When the highest number falls to one of those or below, that round is dropped: after a typing error the round before is back, and in a new season nothing is left. While someone types in a cell, the number that was there at the start counts, so the 1 of 18 is not a new season.

`gaffr_get_movements()` in PHP and `getMovements()` in the editor compare the order of the teams that have a `was`. Others have no mark and do not move anybody. The mark of a team that has not moved is the text color, partly see-through; `--gaffr-up`, `--gaffr-down` and `--gaffr-unchanged` change the colors. `movement` on a row, such as "+2", "-1" or "0", wins until the next round. A sign alone is a direction without a number.

### Pasting a table

Standings takes cells copied from a spreadsheet or a web page. The headings say what each column is, in the usual short forms and those of the site's language. Without headings it goes by the number of columns and whether the numbers add up. When it is not certain what a column has, nothing is pasted, and a notice says so. Goals for and against in one column, such as 36:18, become two. A goal difference that says something else than the goals do is kept. Positions and other columns are left out. In a table, the cells go in from the one with the cursor, and teams are added as needed. A locked table keeps its number of teams.

A Table block can be transformed into Standings when it is just as clear.

## Theming

The blocks take their text color, fonts and spacing from the theme, so they fit in without work, also in dark sections. A theme can change the rest:

- `theme.json` styles each block by name, such as `gaffr/scoreboard`.
- Custom properties style the parts inside the blocks, such as `--gaffr-accent`, `--gaffr-radius` and `--gaffr-font-numeric`.

```css
:root {
	--gaffr-accent: #0a6b3d;
	--gaffr-radius: 0;
}
```

For theme developers:

- [Using Gaffr in your theme](docs/theming.md), with a tutorial and what you can rely on between versions.
- [Recipes](docs/recipes.md): dark sections, shapes, kinds, zones, sticky headers and classic themes.
- [Reference](docs/reference.md): every custom property, theme.json key, class name, hook and attribute.
- [Compatibility](docs/compatibility.md): tested themes and browsers.

`docs/reference.md` is written from the source. After a change to a style, a `block.json`, a class name or a hook, run `npm run docs:reference` and commit the result. CI fails when they differ. A new property also needs a description in `bin/reference-notes.json`.

## Accessibility

Tested with axe-core on every demo page at 320 and 1280 pixels wide, in light and dark, and on all blocks in the editor. Tested by keyboard in the editor and for the live updates. Not tested with a screen reader.

- New entries and a changed score are announced with one polite message, such as "Lakemont Athletic 1, Port Ellery 2. 3 new updates", also when they are in a closed tab.
- Kinds, results and table zones have a label, letter or pattern as well as a color. A red card has a cross.
- Goals and cards in a lineup are read out with the player, such as "2 goals, yellow card". A new one there is not announced again.
- The pulsing dot and the highlight of new entries stop when a device asks for reduced motion.
- The standings are not sortable for readers. A table shows the columns that fit in its place, on one line for each team. On a phone those are the position, the team, P, GD and Pts, with the last results under the name. It leaves out W, D, L, F and A, and nothing brings them back for a reader.

## Releasing

Pushing `main` never releases anything. It only runs CI.

| Workflow | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | Pull requests, pushes to `main`, and every run of `release.yml` | Lints, builds, and runs the JavaScript, PHP and browser tests, the PHP tests on a single site and on multisite. Publishes nothing. |
| `release.yml` | Pushes to `release` and `alpha`, or by hand | Runs `ci.yml`, then publishes a GitHub release if it passes: stable from `release`, a pre-release from `alpha`. From `release`, it then deploys to WordPress.org and merges `release` into `main`. Run by hand on any other branch, it publishes nothing. |
| `release-wporg.yml` | Every successful run of `release.yml` on `release`, or by hand | Deploys the latest stable version to WordPress.org, unless it is there already. From `release.yml` only when the repository variable `WP_ORG_DEPLOY` is `true`, and by hand as a dry run by default. Never without the `WP_ORG_USERNAME` and `WP_ORG_PASSWORD` secrets. |

So the first release happens when someone creates the `release` branch and pushes it. Do not push all branches at once if a local `release` or `alpha` branch exists.

[semantic-release](https://semantic-release.gitbook.io/) picks the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag, writes it into the plugin files, creates or updates `CHANGELOG.md` and the changelog in `readme.txt`, tags the commit and attaches the zip to the release. Commits scoped `demo` do not ship with the plugin, so they release nothing and stay out of the changelog in `readme.txt`. Do not write `CHANGELOG.md` by hand.

If a release fails, re-run the workflow: the deploy and the merge into `main` run after every successful run on `release`. If the tag was pushed but the GitHub release is missing, the re-run does not create it, so create it by hand and attach the zip.

## License

GPL-2.0-or-later. See [LICENSE](LICENSE).
