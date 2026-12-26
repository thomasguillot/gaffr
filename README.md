# Gaffr

Sports and live-coverage blocks for WordPress, built around a live blog.

Add the Live Blog block to a post and publish entries from it. Each one goes live at once, without saving the post, and pages that readers have open update by themselves. Seven more blocks cover the rest of a match page: scoreboard, timeline, stats, lineup, form guide, player card and standings.

Works with any block theme. Needs WordPress 7.2 and PHP 7.4.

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
| `src/liveblog/view.js` | The only front-end script: keeps open pages up to date, with `followers.js`. |
| `src/shared/` | Style tokens and editor controls shared by the blocks. |
| `tests/` | Unit, PHP and browser tests. |
| `demo/` | Demo content. Not shipped. See [demo/README.md](demo/README.md). |
| `bin/` | Release scripts. |

`build/` is not committed. `npm run release:archive` puts the plugin zip in `release/`, from a fixed list of paths.

### PHP tests

They need the [WordPress test library](https://make.wordpress.org/core/handbook/testing/automated-testing/phpunit/). Point `WP_TESTS_DIR` at it, then run `npm run test:php`.

### Browser test

Runs the live flow with a reader and an editor side by side, on a throwaway site with the plugin active. It creates its own posts and users and deletes them afterward.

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

A live blog is identified by its post **and** its ID. Two blocks in a post have different IDs, and the same block pasted into another post has a different parent, so neither shares entries by accident. Duplicating a block in the editor gives the copy a new ID.

Entries are posts because that brings dates, authors, caching, import and export with it, and saving one never touches the post around the block. An entry keeps the attachment ID of its image, so after an import into a site that already has content, an entry can show another image until its own is set again.

The status and its times are in the parent's `_gaffr_liveblog_<id>` meta, any renamed kinds in `_gaffr_liveblog_labels_<id>`, and the score for scoreboards that follow the live blog in `_gaffr_liveblog_score_<id>`, so they also change without saving the post. Order, length and other display settings are block attributes, saved with the post.

A deleted entry goes to the trash. That is how open pages learn that it is gone, and how the editor can undo. WordPress empties the trash after 30 days. Deleting the post for good deletes its entries.

A live blog in a synced pattern has separate entries on each page that shows the pattern.

### Scoreboards and timelines that follow

A scoreboard can follow a live blog in the same post. Its score, status and scorers are then kept with the live blog, and **Update Score** in the block publishes them at once, without saving the post. A timeline can show the live blog's key events. Open pages refresh both from the live blog's own requests, so they make none of their own, and both stop when the live blog ends.

### Routes

All under `gaffr/v1/liveblogs/<post>/<liveblog>`.

| Route | Method | Who | What |
| --- | --- | --- | --- |
| `/updates` | GET | Everyone | What changed since a cursor. |
| `/` | GET, PUT | Editors of the post | Read everything, or only the key events with `pinned`; change the status, the kind labels or the score. |
| `/entries` | POST | Editors of the post | Publish an entry. |
| `/entries/<id>` | PUT, DELETE | Editors of the post | Edit, pin or delete an entry. |
| `/entries/<id>/restore` | POST | Editors of the post | Undo a deletion. |

"Editors of the post" means anyone with the `edit_post` capability for it, checked with the usual REST cookie and nonce or an application password.

`/updates` answers with a 404 unless the post is published, has no password and contains the block, itself or in a synced pattern. Errors are sent with `Cache-Control: no-store`. It takes `since`, `time` (`label` or `clock`), `kinds` (0 or 1) and `timeline` (0 or 1, when a timeline on the page follows the live blog), and returns:

```json
{
	"status": "live",
	"statusLabel": "Live",
	"cursor": 1798237118,
	"updated": 1798237058,
	"entries": [ { "id": 42, "date": 1798237058, "version": "0c1f5e2a9b", "html": "<li …>" } ],
	"deleted": [ 41 ],
	"ids": [ 38, 39, 42 ],
	"time": 1798237120,
	"labels": { "goal": "Goal", "…": "…" },
	"keyEvents": "<li …>",
	"state": "live",
	"score": { "home": "2", "away": "1", "status": "67&#8242;", "state": "live", "homeScorers": "<li>…</li>", "awayScorers": "" },
	"timeline": "<li …>"
}
```

`entries` and `deleted` hold what changed. `ids` lists every entry there is. The page removes any it has that is not listed, which covers entries deleted for good, and asks for everything once if one is missing. `state` is that of the scoreboards that follow: `scheduled`, `live` or `ended`. `score` is null until one is saved. `timeline` is only there when asked for.

The page ignores a response with a `time` before its own: that is an older answer from a cache.

The cursor is the time of the last change. A request also repeats the 10 seconds before it, so that an entry saved in the same second, or by a slow request, is not missed. The page skips any entry whose `version` it already has.

A `PUT` with an outdated `version` gets a 409 with the current entry.

### Caching

- The first request goes out as soon as the page opens, with the cursor that was printed in the page. A page from a cache therefore catches up at once. A page printed after the live blog ended makes no requests.
- After that a page asks at the interval set in the block, while the status is Live or Paused and the tab is visible. Before the start it asks every 5 minutes, so that a waiting reader sees coverage begin.
- Requests carry no cookies or nonce, and readers on the same version of the page ask for the same URL, so a CDN can answer most of them. Responses are sent with `Cache-Control: public, max-age=15, s-maxage=15`.
- The URL also has a `t` parameter that changes once per interval. A cache that ignores `max-age` can hold an answer for one interval at most.
- A cache that drops the query string would break updates. Exclude `/wp-json/gaffr/` from it.
- After an error the wait doubles, up to 15 minutes. After a 404 the page stops asking.
- Changing the status clears the post's cache with `clean_post_cache()`, which page cache plugins listen to. So does any change to the entries, score or kind labels after the live blog ended. Before that, publishing an entry does not: on a busy page it would empty the cache every minute. Use `gaffr_entry_saved` to do so anyway.

### Why not the Interactivity API

Entries arrive as HTML from the server, and the Interactivity API has no directive that inserts HTML. The script would have had to work around it for its main job, so it is a small module without dependencies instead.

### Hooks

| Filter | Changes |
| --- | --- |
| `gaffr_kinds` | The kinds: arrays with a `label` and an `icon` (a name from `gaffr_get_icons()` or SVG markup), keyed by slug. With `optional` set, a kind is only offered once it is renamed or used. |
| `gaffr_liveblog_interval` | Seconds between requests. 5 or more. |
| `gaffr_updates_max_age` | How long a response may be cached. |
| `gaffr_liveblog_is_public` | Whether everyone may read a live blog. |
| `gaffr_liveblog_schema` | The structured data. Return an empty array for none. |

| Action | Runs after |
| --- | --- |
| `gaffr_entry_saved` | An entry is published, edited or restored. |
| `gaffr_entry_deleted` | An entry is deleted. |
| `gaffr_liveblog_status_changed` | The status changes. |
| `gaffr_score_saved` | The score for scoreboards that follow a live blog is saved. |

```php
add_filter( 'gaffr_kinds', function ( $kinds ) {
	$kinds['penalty'] = array( 'label' => 'Penalty', 'icon' => 'goal' );
	return $kinds;
} );
```

### Removing the plugin

Deactivated, the blocks print nothing and the rest of the page is unchanged. Deleting the plugin keeps the entries, unless `GAFFR_REMOVE_DATA` is set to `true` in `wp-config.php`.

## Theming

Blocks can be styled in `theme.json` by name, such as `gaffr/scoreboard`. They all support text, background, gradient and link colors, typography, margin, padding, border, shadow, and wide and full alignment.

The events of a timeline (`gaffr/timeline-event`), the stats of a match (`gaffr/match-stat`) and a player (`gaffr/player-stat`), and the results in a form guide (`gaffr/form-result`) are child blocks. They inherit the styles of the block around them, which also supports block spacing.

For everything inside a block, set custom properties. The plugin reads these and never sets them, so they can go on `:root`, on a block or on anything in between. Each block's wrapper picks up the values it inherits; one set deeper inside has no effect.

```css
:root {
	--gaffr-accent: var(--wp--preset--color--accent-1);
	--gaffr-font-numeric: var(--wp--preset--font-family--archivo-condensed);
	--gaffr-radius: 0;
}
```

### Variables for every block

| Variable | Default | Used for |
| --- | --- | --- |
| `--gaffr-accent` | Preset `accent`, `accent-1`, `primary`, then the text color | Home bars and the edge of pinned entries. Also the star of pinned entries and the player number, but only when set: their default is the text color. |
| `--gaffr-ink` | The text color | Text. |
| `--gaffr-muted` | Text color at 88% | Secondary text. |
| `--gaffr-surface` | Text color at 5% | Panels, chips, the pitch, highlighted rows. |
| `--gaffr-line` | Text color at 18% | Rules and borders. |
| `--gaffr-live` | `#e0203a` | The dot next to a live status. |
| `--gaffr-positive`, `--gaffr-on-positive` | `#17733e`, white | Wins and zone 1. |
| `--gaffr-negative`, `--gaffr-on-negative` | `#b8252f`, white | Losses and zone 3. |
| `--gaffr-home`, `--gaffr-away` | The accent; text color at 55% | The two sides in match stats. |
| `--gaffr-radius` | `6px` | Corners. |
| `--gaffr-gap` | `1rem` | Space between the parts of the live blog. |
| `--gaffr-font-display` | Preset `heading`, then inherited | Team names and titles. |
| `--gaffr-font-numeric` | Inherited | Scores, minutes, numbers and tables. |
| `--gaffr-font-size-small` | `0.875em` | Secondary text. |

The defaults are made from the text color, so they follow a dark section or a dark style variation without extra work. `--gaffr-live`, `--gaffr-positive` and `--gaffr-negative` are the same in both.

### Variables for some blocks

| Variable | Default | Block |
| --- | --- | --- |
| `--gaffr-yellow-card`, `--gaffr-red-card` | `#f5c400`, negative | Icons of the two card kinds, in the live blog and the timeline. |
| `--gaffr-chip-background`, `--gaffr-chip-border`, `--gaffr-chip-color`, `--gaffr-chip-radius` | Surface, line, inherited, radius | Kind chips. The radius also applies to the form guide. |
| `--gaffr-button-background`, `--gaffr-button-color`, `--gaffr-button-radius` | Presets `contrast` and `base`, radius | The "new updates" button and form guide details. The radius also applies to "Load more". |
| `--gaffr-sticky-offset` | Admin bar height plus `1rem` | How far from the top the "new updates" button sticks. Raise it under a sticky header. |
| `--gaffr-bar-radius` | `99px` | Match stats. |
| `--gaffr-pitch`, `--gaffr-pitch-line` | Surface, line | Lineup. |
| `--gaffr-player-background`, `--gaffr-player-color`, `--gaffr-number-radius` | None, inherited, `50%` | Lineup numbers. |
| `--gaffr-base` | Preset `base` | Standings on narrow screens. The position and team columns stay in view, on `--gaffr-surface` over this solid color. Set it when the block sits on another background; a background color set on the block itself is picked up. |
| `--gaffr-zone-1` to `--gaffr-zone-4` | Positive and negative mixed with the text color for zones 1 and 3, the accent, the text color | Standings. |

The plugin itself sets `--gaffr-share` (match stats) and `--gaffr-x` and `--gaffr-y` (lineup) inline. Leave those alone.

### Class names

| Block | Wrapper and states | Parts, each prefixed with the block's name |
| --- | --- | --- |
| Live Blog | `.wp-block-gaffr-liveblog` with `.is-not-started`, `.is-live`, `.is-paused` or `.is-ended` | `.gaffr-liveblog__header`, `__status`, `__dot`, `__status-label`, `__updated`, `__key-events`, `__key-events-title`, `__key-events-list`, `__key-event`, `__new`, `__empty`, `__feed`, `__entry`, `__meta`, `__minute`, `__pin`, `__content`, `__text`, `__image`, `__more` |
| Scoreboard | `.wp-block-gaffr-scoreboard` with `.is-scheduled`, `.is-live` or `.is-ended` | `.gaffr-scoreboard__competition`, `__board`, `__side` (`--home`, `--away`), `__crest`, `__name`, `__middle`, `__sentence`, `__score`, `__digits`, `__separator`, `__versus`, `__status`, `__status-text`, `__live`, `__dot`, `__details`, `__scorers` (`--home`, `--away`), `__venue` |
| Match Timeline | `.wp-block-gaffr-timeline` with `.has-sides` or `.has-no-sides` | `.gaffr-timeline__sides`, `__side`, `__events`, `__event` (`--home`, `--away`, `--none`), `__minute`, `__body`, `__team`, `__text` |
| Match Stats | `.wp-block-gaffr-match-stats` | `.gaffr-match-stats__sides`, `__side` (`--home`, `--away`), `__rows`, `__row`, `__values`, `__value`, `__label`, `__bar` (home is `::before`, away is `::after`) |
| Lineup | `.wp-block-gaffr-lineup` with `.has-pitch-soccer`, `.has-pitch-plain` or `.has-pitch-none` | `.gaffr-lineup__header`, `__team`, `__formation`, `__pitch`, `__markings`, `__players`, `__player`, `__number`, `__name`, `__note`, `__bench`, `__bench-title`, `__substitutes`, `__substitute`, `__coach`, `__coach-label` |
| Form Guide | `.wp-block-gaffr-form-guide` | `.gaffr-form-guide__team`, `__results`, `__result`, `__chip` (`--win`, `--draw`, `--loss`), `__detail` |
| Player Card | `.wp-block-gaffr-player-card` | `.gaffr-player-card__photo`, `__body`, `__heading`, `__number`, `__name`, `__position`, `__stats`, `__stat` |
| Standings | `.wp-block-gaffr-standings` | `.gaffr-standings__scroll`, `__table`, `__caption`, `__caption-text`, `__position`, `__team`, `__team-inner`, `__crest`, `__row` (`--zone-1` to `--zone-4`, `.is-highlighted`), one per column (`__played`, `__won`, `__drawn`, `__lost`, `__goals`, `__difference`, `__points`), `__legend`, `__zone` (`--1` to `--4`) |

A live blog entry also has `.gaffr-liveblog__entry--<kind>`, `.is-pinned`, `.is-new` for the four seconds after it arrives, and `.is-beyond` while it waits behind "Load more".

Kinds are chips, in the live blog and the timeline: `.gaffr-chip`, `.gaffr-chip--<kind>` and `.gaffr-chip__label`, with an `svg.gaffr-icon` that also has `.gaffr-icon--<icon>`. The kinds are `update`, `goal`, `yellow-card`, `red-card`, `card`, `substitution`, `kick-off`, `half-time` and `full-time`.

Every wrapper is an inline-size container, so the lineup, timeline and player card respond to the width of the block, not the screen.

## Accessibility

Tested with axe-core on every demo page at 320 and 1280 pixels wide, in light and dark, and on all blocks in the editor. Tested by keyboard in the editor and for the live updates. Not tested with a screen reader.

- New entries and a changed score are announced with one polite message, such as "Tarrow Bay 2, Lantern Falls 1. 3 new updates".
- Kinds, results and table zones have a label, letter or pattern as well as a color.
- The pulsing dot and the highlight of new entries stop when a device asks for reduced motion.
- The standings are not sortable for readers. On narrow screens the numbers scroll sideways, also with the keyboard, while the position and team stay in view. In blocks narrower than 320 pixels the crests are left out, to make room for the numbers.

## Releasing

Pushing `main` never releases anything. It only runs CI.

| Workflow | Runs on | Does |
| --- | --- | --- |
| `ci.yml` | Pull requests, pushes to `main`, and every run of `release.yml` | Lints, builds, and runs the JavaScript and PHP tests, the latter on a single site and on multisite. Publishes nothing. |
| `release.yml` | Pushes to `release` and `alpha`, or by hand | Runs `ci.yml`, then publishes a GitHub release if it passes: stable from `release`, a pre-release from `alpha`. From `release`, it then deploys to WordPress.org and merges `release` into `main`. Run by hand on any other branch, it publishes nothing. |
| `release-wporg.yml` | Every successful run of `release.yml` on `release`, or by hand | Deploys the latest stable version to WordPress.org, unless it is there already. From `release.yml` only when the repository variable `WP_ORG_DEPLOY` is `true`, and by hand as a dry run by default. Never without the `WP_ORG_USERNAME` and `WP_ORG_PASSWORD` secrets. |

So the first release happens when someone creates the `release` branch and pushes it. Do not push all branches at once if a local `release` or `alpha` branch exists.

[semantic-release](https://semantic-release.gitbook.io/) picks the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag, writes it into the plugin files, creates or updates `CHANGELOG.md` and the changelog in `readme.txt`, tags the commit and attaches the zip to the release. Commits scoped `demo` do not ship with the plugin, so they release nothing and stay out of the changelog in `readme.txt`. Do not write `CHANGELOG.md` by hand.

If a release fails, re-run the workflow: the deploy and the merge into `main` run after every successful run on `release`. If the tag was pushed but the GitHub release is missing, the re-run does not create it, so create it by hand and attach the zip.

## License

GPL-2.0-or-later. See [LICENSE](LICENSE).
