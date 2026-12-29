# Scoreboard

The score, the minute and the scorers. It counts them from a live blog, or shows what you type.

<!-- site: BlockExample block="scoreboard" -->

## Add it

![A new scoreboard, with places for the competition, two crests, the teams, the score, the status, the scorers and the venue](../images/scoreboard-new.png)

Add the **Scoreboard** block and type the two teams. Everything else is optional, and what you leave empty does not show on the page. To add a crest, choose the picture above a team.

If the live blog in the post belongs to a [competition](../cover/competition.md), the names come from there, and so do crests and the line above them until you set your own.

## Type a result

1. Click a number and type the score.
2. Type **Full time**, or anything else, under it, in **Minute or result**.
3. Type the scorers under the teams, one per line.

**Change status** in the toolbar says whether the match is **Not started**, **Live** or **Ended**. A new scoreboard is at Ended. Save the post when you are done.

Before there is a score, readers see a **v** between the teams. You can change it to a time, such as 3:00 PM, with **Text before kickoff** in the settings.

## Let it follow a live blog

With a [Live Blog](live-blog.md) in the same post, the scoreboard follows it from the start. There is nothing to switch on.

- **The score** is counted from the entries of the type Goal that have a team.
- **The scorers** come from the player in those entries, with the minute, and with (og) or (pen) if you typed it.
- **The minute** is that of the latest entry, for about four minutes. After that the scoreboard says **Live** until the next entry with a minute, because the minute is no clock. Kickoff, Halftime and Full time show their name.

When an editor calls the match off in its [competition](../cover/competition.md), the scoreboard says **Abandoned** or **Postponed** and no longer shows the match as live.

Correct or delete an entry, and the scoreboard corrects itself, also on open pages. [Cover a match live](../cover/live.md) shows the whole day.

### Type something else for now

Click a field and type, such as Injury break in place of the minute.

![A scoreboard with a typed status, and a notice: Readers do not see your changes yet, with an Update Score button](../images/scoreboard-typed.png)

Choose **Update Score**, and readers have it at their next check. The field has a mark and no longer follows the live blog. The others still do. To go back, choose **Use Live Blog** in the toolbar, or empty the field and choose **Update Score**.

### Follow another one, or none

**Change source** in the toolbar lists the live blogs in the post, and **Entered manually**.

## Settings

**Show competition**, **Show scorers** and **Show venue** hide a part without losing what you typed.

## On small screens, and with a screen reader

The teams stay beside the score. Screen readers hear one sentence, such as "Lakemont Athletic 1, Port Ellery 2", and hear it again when the score changes.

## See it in Gunnr

Gunnr is a theme made to go with Gaffr. The block does not need it. [See it on a match day page in Gunnr](https://gunnr.space.fast/match-day/#scoreboard).

## Style it

Colors, type, spacing and borders are in the block's **Styles** settings. For a whole theme, use `gaffr/scoreboard` in `theme.json`. [Gaffr in your theme](../theming.md) shows how, and the [style reference](../reference.md) has every property, class name and [attribute](../reference.md#scoreboard) of the block.
