=== Gaffr ===
Contributors: thomasguillot
Tags: live blog, sports, scoreboard, block, league table
Requires at least: 7.2
Tested up to: 7.2
Requires PHP: 8.3
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

A live blog and match blocks for soccer (football).

== Description ==

Add the Live Blog block to a post and start typing. Each entry goes live the moment you publish it, without saving the post again. Readers who have the page open get new entries by themselves.

= Live Blog =

* **Everything in one block.** Write, edit and delete entries where you write the rest of the post. There is no separate screen.
* **Open pages stay up to date.** They check for changes every 60 seconds, or every 30 or 120. Edits and deletions reach them too.
* **It does not interrupt reading.** Someone who has scrolled into the feed gets a "3 new updates" button instead of a page that jumps.
* **Key events.** Mark an entry as a key event to highlight it and list it at the top, or in a timeline.
* **Works without JavaScript.** Entries are part of the page, with LiveBlogPosting structured data for search engines.
* **Works behind a page cache.** A cached page catches up as soon as it opens.
* **Yours to keep.** When the event is over, convert the live blog to ordinary blocks.

= Eight more blocks =

* **Scoreboard**: teams, crests, score, status, competition, venue and scorers. Next to a live blog it keeps itself up to date: publish a goal, and the score, scorers and minute follow on open pages too.
* **Match Timeline**: events by minute, entered by hand or read from a live blog's key events.
* **Match Stats**: two teams compared with paired bars.
* **Lineup**: a formation on the pitch, with the captain, goals, cards, substitutes and the coach. Next to a live blog they follow the entries. Paste a team sheet to fill it. A plain list on small screens.
* **Form Guide**: a row of W, D and L chips.
* **Player Card**: a photo, a position and a few numbers.
* **Standings**: a league table with zones for promotion and relegation. Goal difference is worked out. Turn on the last five results, a mark for teams that went up or down, and a line that says when the table last changed. Paste one from a spreadsheet, or transform a Table block.
* **Live Scores**: all matches of a round, with links to their live blogs.

= A match page in one step =

Two patterns put it all in a post: one page to scroll, or a scoreboard with tabs for the live blog, stats, lineups, table and scores. A tab says how much is new in it, and all tabs are printed.

= A table that follows every match =

Make a competition with the teams and the table of your league. A goal in a live blog then changes the scores and the table on every page that shows them, while readers watch. Matches without a live blog get their score typed in one place. Postponed and abandoned matches, corrections and points taken away are part of it. Head-to-head results are not worked out, but you can set the order by hand.

You type the data in yourself: the plugin does not fetch scores, and makes no requests to any outside service.

Gaffr is made for soccer, football to most of the world. The live blog also works for other events, from an election night to an awards show: leave out the minute, or type any text in it.

The blocks take their colors and fonts from your theme.

= Source code =

The JavaScript and CSS are built with `@wordpress/scripts`. The source and build steps are on [GitHub](https://github.com/thomasguillot/gaffr).

== Installation ==

1. In WP Admin, go to Plugins > Add Plugin, search for "Gaffr", install it, and activate it.
2. Edit a post and add the Live Blog block.
3. Publish the post, then set the live blog to Live.
4. Write an entry and choose Publish Entry.

== Documentation ==

How to set up the plugin and use it, step by step and with pictures: https://gaffr.space.fast

For AI assistants, a list of all the documentation pages: https://gaffr.space.fast/llms.txt

== Frequently Asked Questions ==

= Do I need to save the post after each entry? =

No. Entries are saved on their own, and so is the score of a scoreboard that follows the live blog. You only save the post when you add the block, or change its settings.

= How do I change the score during a match? =

Publish an entry of the type Goal and choose the team. A scoreboard in the same post counts it, lists the scorer and shows the minute, and a timeline puts it on the right side. Edit or delete the entry to correct them. For an own goal, choose the team that gets the goal and add "(og)" after the player.

You can also type a value into the scoreboard. It then stays until you choose Use Live Blog.

= How do goals, cards and substitutions get into a lineup? =

Choose the team and the player in the entry: the player field suggests the names in the lineup. The player then gets the goal, card or minute, also on open pages. If a lineup is taken for the wrong team, change its side in the toolbar.

Without a live blog, select a player and choose Goals, cards, and substitutions in the toolbar.

= Can several people post at once? =

The live blog can: each editor shows the entries of the others within 10 seconds, and if two people edit the same entry, the second one is asked which version to keep. But WordPress lets only one person at a time have a post open. A second one has to take over, which locks out the first. You can use several windows or devices with your own account, or take turns. The README on GitHub has a snippet for a site that wants several people in the same post, and says what to look out for.

= Who can see entries on a draft? =

Nobody but the people who can edit it. The same goes for private posts. On a password-protected post, entries show once the password is entered, but new ones need a reload.

= Does the league table update by itself? =

It can. Add a competition, choose it in the settings of your live blogs and of the Standings block, and the table follows the goals. The scores of matches without a live blog have to be typed: the plugin does not fetch any. A table that you type in the block stays as it is.

= Can I add photos? =

Yes, one image per entry, from the Media Library. Embeds are not supported.

= I use a page cache. Anything to set up? =

Not usually. If your cache stores REST API responses, make sure it respects their Cache-Control header, or leave /wp-json/gaffr/ out of it.

= What happens if I deactivate the plugin? =

The blocks stop showing, and the rest of the page stays as it is. Nothing is deleted, so they come back if you activate the plugin again. To keep a live blog without the plugin, convert it first: select the block, open its Options menu in the toolbar, choose Convert to blocks, then save the post.

= Is anything removed when I delete the plugin? =

No. Entries and competitions are kept unless you add `define( 'GAFFR_REMOVE_DATA', true );` to wp-config.php before you delete it.

== Changelog ==

= 1.0.0 =

* First version.
* Live Blog: entries appear on open pages without a reload, with minutes, types, images and key events. It works for any event.
* Scoreboard, Match Timeline and Lineup follow the live blog in the same post: a goal, card or substitution is typed once.
* Match Stats, Form Guide, Player Card and Standings, and every block also works by hand.
* Competitions, with Live Scores and a table that follow all matches of a round.
* Two patterns for a match page, one of them with tabs.
* The blocks take their colors and type from any block theme.
* Other plugins can add a sport, and blocks that follow the live blog.
