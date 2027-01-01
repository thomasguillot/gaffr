# Demo sites

Gaffr has a public demo and a small one for development. Both are a match day in a made-up soccer league, the Seaboard League. The clubs, players and grounds are invented, and the drawings were made for these demos.

| | Public demo | Development demo |
| --- | --- | --- |
| Blueprint | [`../blueprint.json`](../blueprint.json) | [`blueprint-local.json`](blueprint-local.json) |
| For | People who want to see Gaffr at work on a whole site | Checking the blocks and retaking screenshots after a change |
| Theme | Gunnr, from `main` of [its repository](https://github.com/thomasguillot/gunnr) | Ipsum |
| Plugins | The latest release of Gaffr, and Simple Local Avatars | Your checkout of Gaffr |
| Content | The soccer magazine of Gunnr. Its seeds are in `demo/` there | `seed.php`, in this folder |
| Opens | The live match | The live match |

The public demo shows one way to use Gaffr. The plugin works with any block theme.

- The demo of Gunnr opens the same magazine on its front page, and adds a shop. Here it is left out, because it doubles the time of the start. A change to the content goes into the repository of Gunnr, and a change to the steps into both blueprints.
- The crests are in both repositories. The copies there have a thin light outline.

The rest of this page is about the development demo.

Nothing here ships: `bin/build-archive.js` copies only a fixed list of plugin files into the release.

## Seed a site

Use a throwaway site. The seed activates Gaffr and the Ipsum theme, deactivates every other plugin, changes the site title, permalinks and front page, drafts other navigation menus and trashes the sample post and page.

The site needs WordPress 7.2 or later (for Ipsum) and the plugin in `wp-content/plugins/gaffr`, active, with `npm run build` already run.

In a Docker environment, replace `<container>` with the container name:

```bash
docker exec <container> sh -c "cd /var/www/html && wp plugin activate gaffr --allow-root && wp eval-file wp-content/plugins/gaffr/demo/seed.php --allow-root"
```

It is safe to run again. Pages and posts are matched by slug and updated, and the live blog goes back to its 21 entries, with times counted back from now.

## Watch it update

Open `/lakemont-athletic-port-ellery-live/`, then publish an entry every 20 seconds, 10 times:

```bash
docker exec <container> sh -c "cd /var/www/html && wp eval-file wp-content/plugins/gaffr/demo/simulate.php 20 10 --allow-root"
```

The open page shows them at its next check, within 60 seconds. The scoreboard, the timeline and the lineups follow by themselves: the third entry is a yellow card, the fifth a substitution and the seventh a goal, which also changes the live scores and the table on the home page. Run the seed again to clear them.

## Try it locally in Playground

[`blueprint-local.json`](blueprint-local.json) opens the development demo with your checkout of the plugin. From the repository root, with the plugin built, run:

```sh
npx @wp-playground/cli@latest server --blueprint=demo/blueprint-local.json --mount=.:/wordpress/wp-content/plugins/gaffr
```

## What it contains

| Page | URL | Shows |
| --- | --- | --- |
| Home | `/` | Tonight's scoreboard, the live scores of the matchday and the table that follows them. |
| Live match | `/lakemont-athletic-port-ellery-live/` | A live blog with 21 entries, a scoreboard, live scores, the table, a timeline read from the live blog, stats and two lineups with goals and cards from the live blog. |
| Live match in tabs | `/saltmarsh-quarry-town-live/` | The pattern Live Match with Tabs, for another match of the same round. |
| Report | `/port-ellery-fort-adeline-report/` | A finished match, with a timeline typed by hand. |
| Table | `/table/` | The table of the league and two form guides. |
| Competition | Competitions in the menu of WordPress | The league: the table before matchday 18, two matches from their live blogs, a finished one that is typed, and a postponed one. |
| Player | `/player/` | A player card. |
| Matches | `/news/` | The posts. |
