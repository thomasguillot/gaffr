# Instructions for contributors and their tools

Read this before you change Gaffr, also when a coding agent does the work. [Contribute](docs/CONTRIBUTING.md) is the short version for people, and the [README](README.md) explains how the plugin works inside.

## What it is

Gaffr is a WordPress plugin with a live blog and match blocks for soccer. Entries go live without saving the post, and the other blocks of the match follow them.

| Word on the screen | In code | What it is |
| --- | --- | --- |
| Live Blog | `gaffr/liveblog` | The block. A live blog belongs to its post |
| Entry | `gaffr_entry` | One update of a live blog. Never post or update in docs |
| Type | kind, `gaffr_kinds` | What an entry is about: Goal, Red card, Kickoff |
| Lineup, Substitutes | `gaffr/lineup`, `bench` | The team, and who waits |
| Standings | `gaffr/standings` | The table of a league |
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
| `docs/` | The documentation, which the website shows, and its pictures in `docs/images/` |
| `demo/` | A demo site. See [its README](demo/README.md) |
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
WP_TESTS_DIR=/path/to/wordpress-develop/tests/phpunit npm run test:php    # one minute. Tests what is in build/

npx playwright install chromium
SITE_URL=http://localhost:8888 WP_CLI="wp --path=/path/to/site" npm run test:e2e
```

Use a throwaway site and an empty database. The tests delete what is in them.

A site to look at, with the demo match and your checkout. It needs Node only:

```sh
npx @wp-playground/cli@latest server --port=9484 --blueprint=demo/blueprint-local.json --mount=.:/wordpress/wp-content/plugins/gaffr
```

The start says "WordPress latest", but the blueprint picks 7.2.

## Rules for a change

- **Versions.** WordPress 7.2 and PHP 8.3 are the lowest.
- **Any theme.** Styles take their colors and typefaces from the theme, through the `--gaffr-*` properties. Look at a change in Ipsum and in Twenty Twenty-Five, in a light and in a dark group, at 320, 390 and 1280 pixels. On the site above, add the second theme under Appearance, Themes, and put the block into two Group blocks with a background.
- **Other sports.** Posts about soccer never change because of an extension. Everything that an extension adds comes through a filter.
- **Front-end scripts** are small modules without a library. A page without JavaScript shows everything that was there when it was made.
- **Load.** Thousands of readers ask at once. A response to readers can be cached, and is the same for everybody.
- **Security.** Every route that writes checks that this person may edit what it writes to. Clean what comes in, and escape what goes out, also inside HTML of a REST response.
- **Accessibility.** WCAG 2.2 AA. Everything works with the keyboard and shows its focus. New entries are announced, and nothing moves for people who ask for less motion. No fact depends on a color alone.
- **Text.** Every text can be translated, with the text domain `gaffr`. Say in a comment for translators what a placeholder stands for.
- **Names.** Functions, options and hooks start with `gaffr_`.
- **Comments.** Only where a line needs a reason that the code does not show.

These names are saved in posts, or other plugins and themes use them. Add new ones, and never rename or remove an old one:

- block names, attributes and what an attribute means when it is missing. A changed default changes every post that was saved without it
- the types of posts and the meta keys, `_gaffr_*`
- the slugs of kinds, icons and sports
- filters, actions and their parameters
- classes, `--gaffr-*` properties and keys for `theme.json` in [the reference](docs/reference.md)

[The contract](docs/theming.md#the-contract) says what is public. When `save()` of a block changes, add the old one to `deprecated`.

## What changes together

In one pull request:

| When you change | Also change |
| --- | --- |
| What people see or do | Its page in `docs/`, and the pictures it makes untrue. Also `readme.txt` and the description in `block.json`, when they say something that is no longer true |
| An attribute, a hook, a class or a property | The description in `bin/reference-notes.json`, then `npm run docs:reference` |
| A new block | A page in `docs/blocks/`, a line in `docs/README.md`, the list in `readme.txt`, and the demo |
| How something works inside | The [README](README.md) |
| A REST route or what is stored | [REST API](docs/develop/rest-api.md) or [Data and removal](docs/develop/data.md), and `uninstall.php` |
| What works in which theme | [Theme compatibility](docs/compatibility.md) |
| Something for the keyboard, a screen reader or contrast | The accessibility part of the [README](README.md#accessibility). Claim nothing that you did not test |
| A filter that extensions use | [Add another sport](docs/add-another-sport.md), and try the [extensions](https://github.com/thomasguillot/gaffr-extensions) with your branch |
| The steps in `blueprint.json` | The same steps in `demo/blueprint-local.json` |
| A tool or a command | `README.md`, and this file |

- Every fact has one home. Link to it instead of writing it again.
- Docs say how things are now, not what changed.
- Docs are in US English, in short and plain sentences, with labels exactly as they are on the screen. No em dashes and no praise.
- The website is https://gaffr.space.fast. It shows `docs/` of the latest release, with pictures of its own. It is a repository of its own, which the maintainers keep, together with the scripts that take its pictures. It follows after a release, so the docs of your change go live with your change.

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
- **A picture that changes:** attach it to the pull request, and do not commit it.
- **A new picture:** commit it to `docs/images/` with its page, or GitHub shows a gap until the release. The copy from the website replaces it.
- **Site:** a new post in the editor, or a page of the demo.
- **Theme:** Ipsum, which the demo has. Twenty Twenty-Five where the page is about themes. Never Gunnr or another theme with styles for Gaffr, because a picture shows what everybody gets.
- **Clubs:** those of the Seaboard League: Port Ellery, Lakemont Athletic, Fort Adeline, Bell River, Quarry Town, Three Pines, Saltmarsh, Ashgrove. When the demo or an older picture shows another league, do not use it in a new one.
- **Match:** Lakemont Athletic v Port Ellery, matchday 18, at Mill Reach, Lakemont.
- **People:** only players from the lists below.

A lineup takes a list that is pasted into its first player. Port Ellery, 4-3-3:

```text
1 Wexley
2 Osterman (C)
5 Quill
6 Dembinski
3 Lowe
8 Ahlgren
4 Castellan
7 Marsh
10 Venn
11 Ito-Reyes
9 Brandvold
Substitutes
13 Adair
19 Hartigan
```

Lakemont Athletic, 4-4-2:

```text
1 Stroud
2 Abney
4 Kerrigan (C)
5 Molina-Tate
3 Whitlock
7 Fenn
8 Garrity
6 Osei-Hart
11 Pryor
9 Harker
10 Delacroix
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

In the docs a picture is plain Markdown. The text in brackets is the alternative text:

```md
![A player card in the editor, with buttons for a photo, the name Cal Osterman, his number, position and team, and three figures](../images/player-card-new.png)
```

### Take one picture

Start the demo, and leave it running:

```sh
npx playwright install chromium    # once
npx @wp-playground/cli@latest server --port=9484 --blueprint=demo/blueprint-local.json --mount=.:/wordpress/wp-content/plugins/gaffr
```

Then run this in a second terminal, in the root of the repository. The values at the top are for `player-card-new.png`. Change them for yours. When it fails on a site that has just started, run it again:

```sh
node --input-type=module - <<'JS'
import { chromium } from 'playwright';

const site = 'http://127.0.0.1:9484';
const path = '/wp-admin/post-new.php';
const file = 'release/player-card-new.png';
const [ width, height, scale ] = [ 1280, 900, 2 ];
const show = [ '.wp-block-gaffr-player-card', '.block-editor-block-contextual-toolbar' ]; // What to crop to. Empty for the whole window.
const [ edge, least ] = [ 24, 800 ]; // Room around it, and the least width of the crop.
const insert = '<!-- wp:gaffr/player-card {"name":"Cal Osterman","number":"2","position":"Right back","team":"Port Ellery"} /-->'; // Editor: blocks to add.
const select = 'gaffr/player-card'; // Editor: the block to select: its name, and after a space a word it holds.
const click = []; // Editor: buttons to press, in order.
const sidebar = false; // Editor: whether the settings are open.
const css = ''; // What must not show.

const admin = path.startsWith( '/wp-admin/' );
const browser = await chromium.launch();
const context = await browser.newContext( { viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: 'reduce' } );
if ( ! admin ) {
	await context.addCookies( [ { name: 'playground_auto_login_already_happened', value: '1', url: site } ] );
}
const page = await context.newPage();
await page.goto( site + path );
await page.waitForLoadState( 'networkidle' );
await page.addStyleTag( { content: '#wpadminbar,.notice,.components-snackbar-list{display:none!important}html,html.wp-toolbar{margin-top:0!important;padding-top:0!important}.interface-interface-skeleton,.edit-site-layout{top:0!important}' + css } );
if ( await page.evaluate( () => !! window.wp?.data?.select( 'core/block-editor' ) ) ) {
	await page.waitForTimeout( 3000 );
	await page.evaluate( ( [ text, name, isOpen ] ) => {
		const { dispatch, select: read } = window.wp.data;
		for ( const guide of [ 'welcomeGuide', 'welcomeGuideStyles', 'welcomeGuidePage', 'welcomeGuideTemplate' ] ) {
			dispatch( 'core/preferences' ).set( 'core/edit-post', guide, false );
			dispatch( 'core/preferences' ).set( 'core/edit-site', guide, false );
		}
		dispatch( 'core/interface' )[ isOpen ? 'enableComplementaryArea' : 'disableComplementaryArea' ]( 'core', 'edit-post/block' );
		if ( text ) {
			dispatch( 'core/block-editor' ).insertBlocks( window.wp.blocks.parse( text ) );
		}
		const blocks = read( 'core/block-editor' );
		const [ type, word = '' ] = name.split( ' ' );
		const id = type && blocks.getClientIdsWithDescendants().find( ( item ) => blocks.getBlockName( item ) === type && JSON.stringify( blocks.getBlockAttributes( item ) ).includes( word ) );
		dispatch( 'core/block-editor' )[ id ? 'selectBlock' : 'clearSelectedBlock' ]( id );
	}, [ insert, select, sidebar ] );
	await page.waitForTimeout( 3000 );
	await page.mouse.move( 100, 300 );
	await page.mouse.move( width / 2, height - 2 );
	for ( const name of click ) {
		await page.getByRole( 'button', { name, exact: true } ).or( page.getByRole( 'menuitem', { name, exact: true } ) ).first().click();
		await page.waitForTimeout( 1000 );
	}
}
await page.evaluate( async () => {
	for ( let y = 0; y < document.body.scrollHeight; y += 500 ) {
		window.scrollTo( 0, y );
		await new Promise( ( done ) => setTimeout( done, 100 ) );
	}
	window.scrollTo( 0, 0 );
	await document.fonts.ready;
	await Promise.all( [ ...document.images ].map( ( image ) => {
		image.loading = 'eager';
		return image.decode().catch( () => {} );
	} ) );
} );
const canvas = page.frame( 'editor-canvas' ) ?? page.mainFrame();
await canvas.addStyleTag( { content: '.editor-visual-editor__post-title-wrapper{visibility:' + ( show.length ? 'hidden' : 'visible' ) + '}' + css } );
await page.waitForTimeout( 1000 );
const boxes = [];
for ( const selector of show ) {
	const part = canvas.locator( selector ).first();
	boxes.push( await ( ( await part.count() ) ? part : page.locator( selector ).first() ).boundingBox() );
}
let clip;
if ( boxes.length ) {
	const y = Math.max( 0, Math.min( ...boxes.map( ( box ) => box.y ) ) - edge );
	let left = Math.min( ...boxes.map( ( box ) => box.x ) ) - edge;
	let right = Math.max( ...boxes.map( ( box ) => box.x + box.width ) ) + edge;
	const more = Math.max( 0, least - right + left ) / 2;
	[ left, right ] = [ Math.max( 0, left - more ), Math.min( width, right + more ) ];
	clip = { x: left, y, width: right - left, height: Math.max( ...boxes.map( ( box ) => box.y + box.height ) ) + edge - y };
}
await page.screenshot( { path: file, ...( file.endsWith( '.jpg' ) && { type: 'jpeg', quality: 86 } ), ...( clip && { clip, fullPage: ! admin } ) } );
await browser.close();
JS
```

Run `npm run build` first, because the site shows what is in `build/`.

By hand: only what needs two people or a moment that passes, such as an entry that somebody else has changed. Open the site in a browser window of 1280 x 900 at density 2, follow the rules above, and say in the pull request how you got there.

### Check a picture

1. Look at it at full size, and at 700 pixels wide, which is how wide a page shows it. The labels that the step names can be read.
2. Compare every label with the text of the page and with the alternative text.
3. Go through the rules above, from the first to the last.
4. Compare the size: `file release/player-card-new.png` says how many pixels it has. The width of the window times the density is the most it can be.
5. Put it beside its neighbors on the same page of the website. Same style, same site, same people.

### For maintainers

The scripts for the pictures are in the repository of the website. After the release, raise the version there first. For a branch that is not released, fetch it from a checkout. Then name one picture or several, by the start of their names:

```sh
GAFFR_FROM=/path/to/gaffr GAFFR_REF=my-branch npm run sources -- gaffr
npm run pictures -- player-card-new
npm run build    # fails on a picture that is missing
```

The script says which pictures it could not take. It does not see an ugly crop, so check each one as above.

After a release, copy the pictures into this repository, so that both show the same. In the folder of the website:

```sh
for picture in /path/to/gaffr/docs/images/*.png; do cp "images/$(basename "$picture")" "$picture"; done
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
| `feat!:`, or `BREAKING CHANGE:` in the footer | A major version |
| `docs:`, `test:`, `refactor:`, `style:`, `build:`, `ci:`, `chore:` | Nothing |
| Any type with the scope `demo` | Nothing |

- The subject has at most 72 characters, starts with a small letter and has no period at the end.
- The subject of a `fix` or `feat` is a line in the public changelog. Write it for the people who use the plugin: what they notice, not what you did.
- One change in one commit, with its tests and docs.
- Open the pull request against `main`. Say what changes for people, and list what you did not test. The branch can have any name.
- When people can see the change, attach a picture from before and one from after to the pull request. Take the first on `main` with the same values. These are for the review, so do not commit them.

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
