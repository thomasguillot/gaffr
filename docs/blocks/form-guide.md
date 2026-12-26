# Form Guide

A team's last results in one line: win, draw or loss.

<!-- site: BlockExample block="form-guide" -->

## Add it

![A form guide in the editor, with one win selected and fields for the opponent and the score](../images/form-guide-new.png)

1. Add the **Form Guide** block and type the team.
2. Click the square and choose **W**, **D** or **L** in the toolbar.
3. Type the opponent and the score in the fields below it, if you want them.
4. Choose **+** for the next result.

Put the latest match last, or first, and do the same in every form guide on your site. Five is the usual number.

After a match, add the new result and delete the oldest one. The block does not do that for you, and it does not follow a live blog.

## On small screens, and with a screen reader

The results wrap to a second line when they have to. Each has a letter as well as a color, and screen readers hear the word, the opponent and the score.

## See it in Gunnr

Gunnr is a theme made to go with Gaffr. The block does not need it. [See it on a match day page in Gunnr](https://gunnr.space.fast/match-day/#form-guide).

## Style it

Colors, type, spacing and borders are in the block's **Styles** settings. For a whole theme, use `gaffr/form-guide` in `theme.json`. [Gaffr in your theme](../theming.md) shows how, and the [style reference](../reference.md) has every property, class name and [attribute](../reference.md#form-guide) of the block.
