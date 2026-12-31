// An empty board to draw on, for when there is no map.
import { ID } from "./settings.js";

/** Go to the board, or make it first. It is an ordinary Scene, so the GM can change or delete it. */
export async function openBoard() {
  let board = game.scenes.find((scene) => scene.getFlag(ID, "board"));
  board ??= await foundry.documents.Scene.implementation.create({
    name: game.i18n.localize("DOCUMENT.Drawings"),
    width: 4000,
    height: 3000,
    padding: 0,
    backgroundColor: "#e9e6dc",
    grid: { type: CONST.GRID_TYPES.SQUARE, size: 100, color: "#7d7a70", alpha: 0.35 },
    tokenVision: false,
    fog: { mode: 0 },
    environment: { globalLight: { enabled: true } },
    flags: { [ID]: { board: true } }
  });
  await board.view();
}
