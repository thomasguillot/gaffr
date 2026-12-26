# Compatibility

Gaffr needs WordPress 7.2 and PHP 8.3. It works in any block theme, and in classic themes that use the block editor.

## Themes

Tested in December 2026 with every block: live, paused, ended and empty, at content, wide and full width, and inside a dark group, two colored groups and a Cover. Screens were 320 to 1440 pixels wide. The live page was also tested right to left, in print and with forced colors. "Styles" is the number of style variations, color sets and font sets that were tested on top.

| Theme | Version | Styles | Good to know |
| --- | --- | --- | --- |
| Ipsum | 1.0 | 12 | Nothing. |
| Twenty Twenty-Five | 1.5 | 23 | Text in the Morning style has little contrast to begin with. In that style, the bars of the away team in match stats have a contrast of 2.8 to 1. |
| Twenty Twenty-Four | 1.6 | 7 | Team names use Cardo, the theme's heading font. |
| Twenty Twenty-Three | 1.7 | 10 | The Pitch style has a link color with a contrast of about 3 to 1, also in live blog entries. |
| Twenty Twenty-One (classic) | 2.9 | 0 | Nothing. |
| Extendable | 2.2.3 | 88 | In the Thimphu style, all text has a contrast of 3.2 to 1, also in the blocks. |
| Ollie | 1.6.6 | 12 | Nothing. |
| Base Layr | 1.0.0 | 28 | Nothing. |
| Plastc | 1.0.0 | 1 | Nothing. |
| Gunnr | 1.0.0 | 17 | Has its own style for Gaffr. That style is made for Gunnr's sections. In a group with another background, some of its colors have too little contrast. |

In Ipsum, Twenty Twenty-Three, Twenty Twenty-Four, Ollie, Plastc and Gunnr, links in a group with its own colors keep the link color of the page, and can be hard to see. Set a link color on the group. Links inside Gaffr's blocks use the text color of the group.

## Browsers

Tested in Chromium. The live page was also tested in Firefox and WebKit, at 390 and 1280 pixels, in the seven themes from the WordPress.org directory. Forced colors and print were tested in Chromium only.

| Feature | Without it |
| --- | --- |
| Scroll-driven animations | The position and team in a narrow league table scroll along with the numbers, instead of staying in view. The same happens right to left, and with reduced motion. |
| Relative colors | The "new updates" button and the match shown for a result have no background. |
