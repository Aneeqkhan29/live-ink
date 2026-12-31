# Live Ink

![The GM and a player drawing on the same map](assets/demo.gif)

Live Ink lets the GM and players draw live on the map. As soon as someone starts a line, everyone sees it, and it stays on the map.

I made it because drawing in normal Foundry means switching tools, there is no eraser, and nobody else sees a line while you are drawing it. Here you just press B, and you can draw and erase while staying on the token tools.

The GM and players can use it to plan during a fight, mark a route or make a quick sketch.

![Rectangle, ellipse, arrow, highlighter and text on a map](assets/page/shapes.webp)

## Install

In Foundry, open Add-on Modules and click Install Module.

Paste this manifest URL: https://github.com/NovaScriptsVTT/live-ink/releases/latest/download/module.json

Click Install, then enable Live Ink in your world.

## How to use it

Press B, or click the pen button in the token tools or the drawing tools. A small strip opens at the bottom of the screen.

![The strip and some lines on a map](assets/map.png)

| To do this | Do this |
| --- | --- |
| Draw | Drag with the left mouse button |
| Line, arrow, rectangle, ellipse | Choose the tool and drag from one end to the other. Hold Shift for level lines, squares and circles. |
| Write | Choose the A, click on the map, type and press Enter. Escape cancels. |
| Draw lines that fade | Click the wand. Lines disappear after 3 seconds. The GM can change the time in the module settings. |
| Highlight | Click the highlighter. Lines become see-through. |
| Make a dot | Click once |
| Erase | Choose the eraser and drag over a line. The whole line goes. |
| Undo | Ctrl+Z |
| Clear | Click the bin |
| Open an empty map to draw on (GM) | Click the board. The first click makes the map, later clicks open the same one. |
| Move the strip | Drag the dots on its left side. Double-click them to put it back. |
| Move the map | Drag with the right mouse button, as usual |
| Put the pen away | Press B or Escape |

The first colour is your player colour. The rainbow circle lets you pick any other. Your last tool, colour and width are remembered.

![A player's fading arrow, on the GM's screen and on the player's own](assets/page/fade.webp)

You can change the B key under Configure Controls.

## Who can draw and erase

- Players can erase and clear only their own lines. The GM can erase and clear everyone's.
- The eraser and the bin only touch lines made with Live Ink. Other drawings and locked lines are left alone.
- Ctrl+Z brings erased and cleared lines back.
- To keep the pen for the GM, turn off Allow players to draw in the module settings. This does not change Foundry's own drawing tools.
- To leave lines on the map, players need Foundry's drawing permission. By default that means Trusted Player or higher.
- Players without it can still draw lines that fade. They need the permission to ping the map, which every player has by default.
- Players cannot draw while the game is paused.

## Good to know

Finished lines are normal Foundry drawings, so you can also move, edit or delete them with the drawing tools. They sit under the tokens. Fading lines are never saved.

## Compatibility

Live Ink needs Foundry VTT v14. It has been tested on v14.371 with D&D 5e 6.1.2, as GM and as a player. Other systems and touch screens have not been tested yet.

If something breaks on your setup, please [open an issue](https://github.com/NovaScriptsVTT/live-ink/issues) and include your Foundry and system versions.

## For module makers

Add-ons can bring their own tools and line styles through `game.modules.get("live-ink").api`. See scripts/main.js for what it offers.

## Community and support

[Join the Discord](https://discord.gg/hVHTsyXhCC)

[Support me on Patreon](https://www.patreon.com/cw/novascripts)

## Credits

The tokens in the pictures are by Forgotten Adventures and come with the D&D 5e system. They are not part of this module.

## License

MIT
