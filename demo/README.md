# Demo site

A match day in a made-up soccer league, the Seaboard League. Use it to check the blocks and to retake screenshots after a change. The clubs, players and grounds are invented, and the drawings were made for this demo.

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

[`blueprint-local.json`](blueprint-local.json) does what `../blueprint.json` does, but uses your checkout in place of the released plugin and GitHub. From the repository root, with the plugin built, run:

```sh
npx @wp-playground/cli@latest server --blueprint=demo/blueprint-local.json --mount=.:/wordpress/wp-content/plugins/gaffr
```

`../blueprint.json` works once the plugin has a GitHub release and `demo/` is on `main`.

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
