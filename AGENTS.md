# Instructions for contributors and their tools

Read this before you change Gaffr, also when a coding agent does the work. [Contribute](docs/CONTRIBUTING.md) is the short version for people, and the [README](README.md) explains how the plugin works inside.

## What it is

Gaffr is a WordPress plugin with a live blog and match blocks for soccer. Entries go live without saving the post, and the other blocks of the match follow them. A competition ties the matches of a league together.

| Word on the screen | In code | What it is |
| --- | --- | --- |
| Live Blog | `gaffr/liveblog` | The block. A live blog belongs to its post |
| Entry | `gaffr_entry` | One update of a live blog. Never post or update in docs |
| Type | kind, `gaffr_kinds` | What an entry is about: Goal, Red card, Kickoff |
| Lineup, Substitutes | `gaffr/lineup`, `bench` | The team, and who waits |
| Standings | `gaffr/standings` | The table of a league, typed or from a competition |
| Competition | `gaffr_competition` | The teams, the starting table, the rules and the matches of a league |
| Match | `gaffr_match` | One match of a competition, with or without a live blog |
| Live Scores | `gaffr/live-scores` | The matches of a round, with their scores |
| Matchday, Round | `round` | The matches that are played together. Round in the settings, Matchday in the name that readers see in soccer |
| Starting table | `tableUntil`, `tableBefore` | The table that somebody has typed or pasted. Later results are added to it |
| Follows the live blog | `source`, `liveblogId` | A block that takes its content from the entries |

- Say type to people who write, and kind only in pages for developers, where it is explained first.
- Say Kickoff, Halftime, Full time and Substitutes. Say field in running text. A label stays as it is on the screen, such as Pitch.
- Say soccer, and once per description also football, for people who search for that.
- Gaffr works with any block theme. Never write that it needs one.

## Where things live

| Path | What it holds |
| --- | --- |
| `gaffr.php`, `includes/` | The plugin in PHP. `includes/blocks/` has a file for each block |
| `src/<block>/` | The editor and the styles of a block. `src/shared/` is for all: look there first for a control, such as the settings in the sidebar |
| `src/tabs/` | The style of the class `gaffr-tabs`, which `webpack.config.js` adds to the build |
| `docs/` | The documentation, which the website shows, and its pictures in `docs/images/` |
| `demo/` | The demo for development. [Its README](demo/README.md) says how it differs from the public one |
| `tests/` | JavaScript, PHP and browser tests |
| `readme.txt` | For WordPress.org. It ships with the plugin |

**Written by a command, never by hand:**

| File | Command |
| --- | --- |
| `build/`, not in Git | `npm run build` |
| `docs/reference.md` | `npm run docs:reference`, from the source and `bin/reference-notes.json` |

The zip holds only what `FILES` in `bin/build-archive.js` lists. A new file that the plugin needs goes into a folder of that list.

## Install, build and check

Needs Node 22.22 or later (CI has the version in `.nvmrc`), PHP 8.3 or later with Composer, and zip. Keep the checkout in a folder called `gaffr`.

```sh
npm ci && composer install
npm run build
npx playwright install chromium   # for the browser tests
```

| Command | What it does |
| --- | --- |
| `npm start` | Builds again whenever you save a file |
| `npm test` | The JavaScript tests |
| `npm run lint` | JavaScript, styles and PHP. `lint:js`, `lint:css` and `lint:php` run one. Warnings are errors in PHP, and not in JavaScript |
| `npm run format` | Corrects the layout of JavaScript. `composer lint:fix` does the same for PHP, and ends with an error when it has corrected something |
| `npm run docs:check` | Fails when `docs/reference.md` is not what the source says |
| `npm run release:archive` | `release/gaffr.zip`. Build first |

These need WordPress. The jobs `phpunit` and `e2e` in [ci.yml](.github/workflows/ci.yml) have every step to make a site and its database:

```sh
WP_TESTS_DIR=/path/to/wordpress-develop/tests/phpunit npm run test:php    # two minutes. Tests what is in build/

SITE_URL=http://localhost:8888 WP_CLI="wp --path=/path/to/site" npm run test:e2e
```

Use a throwaway site and an empty database. The tests delete what is in them.

- `tests/php/pasted-table-test.php` works through every order in which people paste a table, add a match, type its score and move it. A change to what a table counts goes there first.
- `tests/e2e/competition.mjs` has two editors and several readers of one round, and `tests/e2e/tabs.mjs` a match page in tabs. Run one alone with `node tests/e2e/tabs.mjs` and the same variables.
- The browser tests have a clock of their own. Wait until something is there, never for a number of seconds.

A site to look at, with the demo match and your checkout. It needs Node only:

```sh
npx @wp-playground/cli@latest server --port=9484 --blueprint=demo/blueprint-local.json --mount=.:/wordpress/wp-content/plugins/gaffr
```

The start says "WordPress latest", but the blueprint picks 7.2. The site signs you in as `admin`. When you are signed out, go to `/wp-admin/`: the password is `password`. On a site of your own, `wp user update admin --user_pass=password` sets one.

### Look at a change

- **Themes and widths.** Ipsum and Twenty Twenty-Five, in a light and in a dark group, at 320, 390 and 1280 pixels. Add the second theme under **Appearance**, **Themes**, and put the block into two Group blocks with a background.
- **A classic theme.** Add Twenty Twenty-One in the same way. Such a theme styles every button and table of a page, so some mistakes show only there.
- **Right to left.** Set **Site Language** to العربية under **Settings**, **General**. The texts of Gaffr stay in English, and the page turns around.
- **Large text.** Set the text size of the browser to 200 percent, at 390 pixels.

### Before you open a pull request

```sh
npm run lint
npm run docs:check
npm test
npm run build
npm run release:archive
export WP_TESTS_DIR=/path/to/wordpress-develop/tests/phpunit
npm run test:php
WP_MULTISITE=1 npm run test:php
SITE_URL=http://localhost:8888 WP_CLI="wp --path=/path/to/site" npm run test:e2e
```

CI runs all of them again. When you cannot run one, say so in the pull request.

## Rules for a change

- **Versions.** WordPress 7.2 and PHP 8.3 are the lowest.
- **Any theme.** Styles take their colors and typefaces from the theme, through the `--gaffr-*` properties. [Look at a change](#look-at-a-change) in block themes and in a classic one.
- **Other sports.** Posts about soccer never change because of an extension. Everything that an extension adds comes through a filter.
- **Front-end scripts** are small modules without a library. A page without JavaScript shows everything that was there when it was made.
- **Load.** Thousands of readers ask at once. A response to readers can be cached, and is the same for everybody.
- **The table.** The table of a competition is worked out from the starting table and the results, and is never saved. Only a cache holds it for a while.
- **Abandoned matches.** One counts only when an editor says so, with **Count the score in the table**. The replay is a match of its own: the live blog of the replay never takes the abandoned one.
- **Tabs.** A number for what is new stands after the name of a tab, never in a badge. A tab with nothing to show yet says so in a sentence.
- **Small screens.** The league table stays simple. Columns that do not fit are left out, and there is no button for more.
- **Who may write.** A live blog: who can edit its post. A competition and its matches: who can edit the posts of others, as editors can. Who can only edit a post links its live blog to a match, and the entries then change the match. Readers see a competition once it is published.
- **Security.** Every route that writes checks that this person may edit what it writes to. Clean what comes in, and escape what goes out, also inside HTML of a REST response.
- **Accessibility.** WCAG 2.2 AA. Everything works with the keyboard and shows its focus. New entries are announced, and nothing moves for people who ask for less motion. No fact depends on a color alone.
- **Text.** Every text can be translated, with the text domain `gaffr`. Say in a comment for translators what a placeholder stands for.
- **Names.** Functions, options and hooks start with `gaffr_`.
- **Comments.** Only where a line needs a reason that the code does not show.

These names are saved in posts, or other plugins and themes use them. Add new ones, and never rename or remove an old one:

- block names, attributes and what an attribute means when it is missing. A changed default changes every post that was saved without it
- the types of posts, `gaffr_entry`, `gaffr_competition` and `gaffr_match`, and the meta keys, `_gaffr_*`
- in the settings of a competition: the keys of `teams`, `zones`, `rules` and `options`, `ties` with the values `sport` and `hand`, `tableUntil` and `tableBefore`
- the statuses of a match: `scheduled`, `live`, `half-time`, `full-time`, `postponed`, `abandoned`
- the patterns `gaffr/live-match` and `gaffr/live-match-tabs`, and the anchors of their tabs: `live`, `stats`, `lineups`, `table` and `scores`. A link can end in one, and Gaffr Rugby has the same
- the slugs of kinds, icons and sports
- filters, actions and their parameters
- classes, `--gaffr-*` properties and keys for `theme.json` in [the reference](docs/reference.md)

[The contract](docs/theming.md#the-contract) says what is public. When `save()` of a block changes, add the old one to `deprecated`.

## What changes together

In one pull request:

| When you change | Also change |
| --- | --- |
| What people see or do | Its page in `docs/`, and the pictures it makes untrue. Also `readme.txt` and the description in `block.json`, when they say something that is no longer true |
| Something that `llms.txt` says: the lowest versions of WordPress and PHP, the version of WordPress it is tested up to, or the title or first sentence of a page in `docs/` | Say in the pull request that `llms.txt` changes. The website makes the file when it is built after the release, from `gaffr.php`, `readme.txt` and the pages, so never edit it. Its other facts are in [the repository of the website](https://github.com/thomasguillot/gaffr-site), and change there in a pull request of their own: the tagline in `family.json`, and what else is needed, the license and the group and order of the pages in `site.config.mjs` |
| An attribute, a hook, a class or a property | The description in `bin/reference-notes.json`, then `npm run docs:reference` |
| Which match a live blog gets | The table in [Data and removal](docs/develop/data.md#which-match-a-live-blog-gets), and `RULES` in `tests/php/match-owner-test.php` |
| What a table counts | `tests/php/pasted-table-test.php`, and [the page about a matchday](docs/cover/competition.md) |
| A new block | A page in `docs/blocks/`, a line in `docs/README.md`, the list in `readme.txt`, and the demo |
| How something works inside | The [README](README.md) |
| A REST route or what is stored | [REST API](docs/develop/rest-api.md) or [Data and removal](docs/develop/data.md), and `uninstall.php` |
| What works in which theme | [Theme compatibility](docs/compatibility.md) |
| Something for the keyboard, a screen reader or contrast | The accessibility part of the [README](README.md#accessibility). Claim nothing that you did not test |
| A filter that extensions use | [Add another sport](docs/add-another-sport.md), and try the [extensions](https://github.com/thomasguillot/gaffr-extensions) with your branch |
| The steps in `blueprint.json` | The same steps in `demo/home/blueprint-shop.json` of [Gunnr](https://github.com/thomasguillot/gunnr), which opens the same magazine with a shop |
| A tool or a command | `README.md`, and this file |

- Every fact has one home. Link to it instead of writing it again.
- Docs say how things are now, not what changed.
- Docs are in US English, in short and plain sentences, with labels exactly as they are on the screen. No em dashes and no praise.
- The website is https://gaffr.space.fast. It shows `docs/` of the latest release, with pictures of its own. It has [a repository of its own](https://github.com/thomasguillot/gaffr-site), with the scripts that take its pictures. It follows after a release, so the docs of your change go live with your change.
- The website also writes every page as Markdown, and [llms.txt](https://gaffr.space.fast/llms.txt) to find them, for programs that read the docs. Its build makes them from the pages and the settings of the website, so there is nothing to write by hand.

## Pictures

### Rules for every picture

These are the same for Gunnr, Gaffr and its extensions, Base Layr, Plastc and Simple Logo Gallery.

- Show the product as it is on your branch, in WordPress 7.2, in US English.
- Use light mode and the default style, unless the page is about another one.
- One size for all: a window of 1280 x 900, and 390 x 844 for a phone, both at density 2. When something is higher than the window, make the window higher, never wider. When something is small, crop closer.
- PNG for the editor and WP Admin. JPEG, quality 86, for public pages with photos or drawings, and PNG for the others.
- Many pictures are older than these two rules. When you retake one, use the size and format above, whatever it had.
- Take public pages signed out. Take the editor and WP Admin signed in, without the admin bar.
- When the admin bar has to show, the user is James Smith, with a plain blue dot (`#003da5`) as avatar. Only the listing on WordPress.org shows it, because those pictures are of a whole window.
- When an author shows, it is one of the demo. Never your own name or face.
- Show no address of a local site. Use `https://example.com` for a link that somebody types, and a name under `yourgroovydomain.com` for the address of the site.
- Use only names from the demo. A new one is made up, and you have searched the web for it first.
- Crop to what the step is about. Leave 24 pixels around a block with its toolbar and menus. Take a window, a panel or a part of a public page to its own edges. Pixels are those of the page, before the density.
- Cut no word, button or field at an edge. A page may run on at the bottom.
- Point something out with WordPress itself: select the block, open the menu or hover over the choice. Draw no arrow, circle, number or highlight, and blur nothing.
- Leave out the browser window, the cursor, notices, welcome guides, plugin offers and the messages at the bottom of the editor. A message shows only when the page is about it.
- Add no border, shadow, background or rounded corner. The website adds its own frame.
- Do not scale a picture after you took it.
- Wait for typefaces and images, and ask for reduced motion.
- Retake only the pictures that your change makes untrue.
- The page has to make sense without the picture. A picture shows no fact that the text leaves out.

Alternative text:

- Say in one sentence what the picture shows, with labels as they are on the screen.
- Do not start with "Screenshot of" or "Image of". The name of a pattern or block alone is not enough: say what is in it.
- When you retake a picture, read its alternative text again.
- US English, no double quotes inside it.

### Pictures of Gaffr

- **Files:** the website is the source of every picture. `docs/images/` has copies, which GitHub shows in the docs. A maintainer puts new copies there after a release.
- **A picture that changes:** do not commit it here. It goes into the pull request for the website.
- **A new picture:** copy it from the website to `docs/images/` and commit it with its page, or GitHub shows a gap until the release. The copy from the website replaces it.
- **Site:** a new post in the editor, or a page of the demo.
- **Theme:** Ipsum, which the demo in `demo/` has. Twenty Twenty-Five where the page is about themes. Never Gunnr or another theme with styles for Gaffr, because a picture shows what everybody gets.
- **Clubs:** those of the Seaboard League: Port Ellery, Lakemont Athletic, Fort Adeline, Bell River, Quarry Town, Three Pines, Saltmarsh, Ashgrove. The demo has them too. Some older pictures show another league, or players that are not in the lists below.
- **Match:** Lakemont Athletic v Port Ellery, matchday 18, at Mill Reach, Lakemont.
- **Tabs:** Saltmarsh v Quarry Town in the demo, which has a match page in tabs.
- **People:** only players from the lists below, and those of the demo.

A lineup takes a list that is pasted into its first player. Port Ellery, 4-3-3:

```text
1 Wexley
2 Osterman (C)
5 Quelm
6 Dembinski
3 Lorvey
8 Ahldane
4 Castorley
7 Morvy
10 Venn
11 Ito-Reyes
9 Brandvold
Substitutes
13 Adlisk
19 Hartmoss
```

Lakemont Athletic, 4-4-2:

```text
1 Strudwen
2 Abvell
4 Kerrowby (C)
5 Molina-Tate
3 Whitsorrow
7 Fenwold
8 Galmorrow
6 Osei-Hart
11 Prindow
9 Harvold
10 Delacorn
```

A table takes these, copied from this page, with the headings:

| Team | P | W | D | L | F | A | Pts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Port Ellery | 17 | 11 | 4 | 2 | 36 | 18 | 37 |
| Lakemont Athletic | 17 | 10 | 4 | 3 | 30 | 15 | 34 |
| Fort Adeline | 17 | 10 | 2 | 5 | 31 | 20 | 32 |
| Bell River | 17 | 7 | 5 | 5 | 24 | 18 | 26 |

| Stat | Lakemont Athletic | Port Ellery |
| --- | --- | --- |
| Possession | 55% | 45% |
| Shots | 9 | 11 |
| On target | 4 | 6 |

| Shows | Window | Crop |
| --- | --- | --- |
| A block in the editor | 1280 x 900, settings closed | The block with its toolbar and menus, 24 pixels around, at least 800 pixels wide with the block in the middle |
| What readers see | 1280 x 900 | The block, 24 pixels around |
| A phone beside a wide screen | 390 x 844, and 1280 x 900 | The block in both, side by side, on the background of the theme |

File names: `<block>-new.png` for a block as it comes out of the inserter or with its first content, `<block>-<subject>.png` for the rest, such as `live-blog-goal.png`. A picture that is on two pages has one file.

A page can have a place for a picture that nobody has taken yet. It is a comment that only the website reads, `<!-- site: Shot name="competition-1" alt="..." -->`. Put the picture in its place once there is one.

In the docs a picture is plain Markdown. The text in brackets is the alternative text:

```md
![A player card in the editor, with buttons for a photo, the name Cal Osterman, his number, position and team, and three figures](../images/player-card-new.png)
```

### Take a picture

The scripts are in [the repository of the website](https://github.com/thomasguillot/gaffr-site). They start a throwaway WordPress with your change, take the picture and stop it. Needs Node 22.23 or later, and no account.

Commit your change first, because the scripts read a commit and not your files. Then, in the folder of this repository:

```sh
git clone https://github.com/thomasguillot/gaffr-site.git ../gaffr-site
cd ../gaffr-site
npm ci
npx playwright-core install chromium
GAFFR_FROM=../gaffr GAFFR_REF=my-branch npm run sources
npm run pictures -- player-card-new
git restore generated
npm run build
```

- Put the name of your branch in place of `my-branch`. After another commit, run it again from `npm run sources`.
- `npm run pictures` takes the start of one name or several. Without a name it takes all of them.
- The picture is in `images/`, such as `images/player-card-new.png`.
- The script says which pictures it could not take, for example because a button has another name now. Correct that in `scripts/pictures.mjs`.
- A new picture gets an entry in `scripts/pictures.mjs`. Copy the one of a picture that is like it.
- When the script still has another size or format than the rules above, change it for your picture.
- `git restore generated` takes back the note of your branch. Without it the build fails.
- The last line of the build has to say 0 problems.
- npm 12 refuses packages from GitHub. Use `npm ci --allow-git=root` there.
- The sites use port 9474. Set `PORT` for another one.
- A picture of a moment, such as an entry that somebody else has changed, is made by its script too. None is taken by hand.

### Check a picture

1. Look at it at full size, and at 700 pixels wide, which is how wide a page shows it. The labels that the step names can be read.
2. Compare every label with the text of the page and with the alternative text.
3. Go through the rules above, from the first to the last.
4. Compare the size: `file images/player-card-new.png` says how many pixels it has. The width of the window times the density is the most it can be.
5. Put it beside its neighbors on the same page of the website. Same style, same site, same people.

### Two pull requests

1. **Here:** the code and the docs. Say which pictures change.
2. **On [the website](https://github.com/thomasguillot/gaffr-site):** the picture. Link to the first pull request in its text. Commit `images/`, and `scripts/` when you changed it, and nothing in `generated/`.

They go in this order:

1. The first one is merged.
2. A maintainer releases a version with it.
3. The second one is merged, and a maintainer raises the version in `site.config.mjs` there and writes `generated/` again.
4. A maintainer publishes the website. Nobody else does, and merging does not publish it.

Keep the second one a draft until the release. Merged earlier, the website would show something that nobody can install.

After that, a maintainer copies the pictures into this repository. In the folder of the website:

```sh
for picture in ../gaffr/docs/images/*.png; do cp "images/$(basename "$picture")" "$picture"; done
```

Commit them as `docs: take the pictures of the website`.

### Pictures for WordPress.org

There are none yet. When there are, they go into `.wordpress-org/`: `icon-256x256.png`, `banner-1544x500.png` and `screenshot-1.png` and up, in the order of the list in `readme.txt`. The rules above hold, with James Smith in the admin bar.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `fix: keep the menu button round in the editor`. The version and the changelog come from them.

| Type | Releases |
| --- | --- |
| `fix:`, `perf:` | A patch |
| `feat:` | A minor version |
| `feat!:` | A major version |
| `docs:`, `test:`, `refactor:`, `style:`, `build:`, `ci:`, `chore:` | Nothing |
| Any type with the scope `demo` | Nothing |

- The subject has at most 72 characters, starts with a small letter and has no period at the end.
- The subject of a `fix` or `feat` is a line in the public changelog. Write it for the people who use the plugin: what they notice, not what you did.
- A commit has a subject line only, without a body or trailers.
- One change in one commit, with its tests and docs.
- Open an issue first for a new block, setting or filter, for a changed default, or for anything that changes how saved posts look. A fix or better docs needs none.
- [Run the checks](#before-you-open-a-pull-request), then open the pull request against `main` and fill in [its template](.github/PULL_REQUEST_TEMPLATE.md), also when you open it from the command line. The branch can have any name.
- When people can see the change, attach a picture from before and one from after to the pull request. The one from before is in `images/` on the website, or comes from the same script with `main` as the branch.

[Releasing](README.md#releasing) is for the maintainers.

## Do not

- Raise a version, or write one into a file. The release does it.
- Edit `CHANGELOG.md`, or the changelog in `readme.txt`. The release writes both.
- Push to `release` or `alpha`, or create a tag. Each publishes a version.
- Edit a generated file by hand.
- Commit `build/`.
- Name or hint at a real club, league, player, brand, company, band or person, in code, tests, demo, docs or pictures.
- Raise the lowest version of WordPress or PHP. Open an issue instead.
- Commit secrets, addresses of your own sites or folders of your tools.
