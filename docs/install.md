# Install Gaffr

Put the plugin on your site and find its blocks in the editor.

This page is for site owners. It takes a few minutes, and there is nothing to set up afterward.

## Try it with the demo first

You can [open a demo match in your browser](https://playground.wordpress.net/?blueprint-url=https://raw.githubusercontent.com/thomasguillot/gaffr/main/blueprint.json) without installing anything. It is a soccer magazine with the theme Gunnr and a shop. Gaffr works with any block theme, and needs neither. Nothing you do there is kept.

## What you need

- WordPress 7.2 or later.
- PHP 8.3 or later. Your host can tell you which version you have. In WordPress it is under **Tools**, **Site Health**, **Info**, **Server**.
- A theme that uses the block editor. Any block theme works. Not sure? If your dashboard has **Appearance**, **Editor**, yours is a block theme. Many older themes work too. [Theme compatibility](compatibility.md) lists the ones that were tested.

## Install the plugin

1. Download `gaffr.zip` from the [latest release](https://github.com/thomasguillot/gaffr/releases/latest).
2. In WordPress, go to **Plugins**, **Add Plugin** and choose **Upload Plugin**.
3. Pick the zip file, choose **Install Now**, then **Activate Plugin**.

There is no settings page. Everything is in the blocks.

## Find the blocks

Open a post, choose the **+** button and search for one of these:

| Block | What it does |
| --- | --- |
| [Live Blog](blocks/live-blog.md) | Entries that appear on open pages as you publish them, without a reload |
| [Scoreboard](blocks/scoreboard.md) | The score, the minute and the scorers. It counts them from a live blog, or shows what you type |
| [Match Timeline](blocks/timeline.md) | The key moments of a match, minute by minute, on the side of the team they belong to |
| [Match Stats](blocks/match-stats.md) | Two teams compared in numbers, with a bar for each |
| [Lineup](blocks/lineup.md) | A team in its formation, with the substitutes, the captain, and who scored, got a card or came on |
| [Form Guide](blocks/form-guide.md) | A team's last results in one line: win, draw or loss |
| [Player Card](blocks/player-card.md) | A player with a photo, a number and a few figures |
| [Standings](blocks/standings.md) | A league table with zones for promotion and relegation |
| [Live Scores](blocks/live-scores.md) | The scores of all matches of a round, up to date while they are played |

## Update the plugin

Gaffr is downloaded from GitHub for now, so WordPress does not tell you about new versions. To update, download the new `gaffr.zip`, upload it the same way and choose **Replace current with uploaded**. Your posts, entries and settings stay.

## Next

- [Your first live blog](first-live-blog.md)
- [Cover a match live](cover/live.md)
- [Write a match report](cover/report.md)
