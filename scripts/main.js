import { openBoard } from "./board.js";
import { arrowHead, simplify } from "./geometry.js";
import { baseData, clearLines, getOutput, intoLine, isTouched, joinLastTwo, lineData, setOutput, sources, undo } from "./lines.js";
import { flatten, outlineOf, paintLine, styles } from "./paint.js";
import { canDraw, cancel, isActive, pointer, setActive, start } from "./pen.js";
import { clearPreviews, keyOf, listen, removePreview } from "./previews.js";
import { getChoices, ID, lineWidth, maySave, registerSettings, setChoice, textSize } from "./settings.js";
import { extras, hideStrip, markChosen, placeStrip, showStrip } from "./strip.js";
import { Stroke, textData, tools } from "./tools.js";

const TOOL = "liveInk";

Hooks.once("init", () => {
  // What an add-on needs to bring its own tools
  game.modules.get(ID).api = {
    tools, styles, sources, extras, pointer, Stroke, getChoices, setChoice, maySave, lineWidth, textSize, getOutput, setOutput,
    paintLine, flatten, outlineOf, simplify, arrowHead, baseData, lineData, textData, isTouched, intoLine, joinLastTwo,
    markChosen, setActive, redrawStrip
  };
  registerSettings({
    onPlayersDrawChange: () => {
      if (!canDraw()) setActive(false);
      ui.controls.render({ reset: true });
    }
  });
  const { KeyboardManager } = foundry.helpers.interaction;
  const first = { precedence: CONST.KEYBINDING_PRECEDENCE.PRIORITY };
  game.keybindings.register(ID, "pen", {
    name: "INK.Pen",
    editable: [{ key: "KeyB" }],
    onDown: () => {
      if (!canDraw() || !canvas.ready) return false;
      setActive(!isActive());
      return true;
    }
  });
  // These two only act while the pen is on. Otherwise Foundry handles the key as usual.
  game.keybindings.register(ID, "leave", {
    name: "APPLICATION.ACTIONS.Close",
    uneditable: [{ key: "Escape" }],
    onDown: () => isActive() && (setActive(false), true),
    ...first
  });
  game.keybindings.register(ID, "undo", {
    name: "KEYBINDINGS.Undo",
    uneditable: [{ key: "KeyZ", modifiers: [KeyboardManager.MODIFIER_KEYS.CONTROL] }],
    onDown: () => {
      if (!isActive() || !canvas.ready) return false;
      undo();
      return true;
    },
    ...first
  });
});

Hooks.once("ready", () => {
  listen();
  start((active) => {
    redrawStrip();
    markTool(active);
  });
  // Choosing another map tool puts the pen away
  document.addEventListener("click", (event) => {
    const button = event.target.closest?.("#scene-controls button");
    if (button && button.dataset.tool !== TOOL) setActive(false);
  }, { capture: true });
});

Hooks.on("getSceneControlButtons", (controls) => {
  if (!canDraw()) return;
  for (const { tools } of [controls.tokens, controls.drawings]) {
    tools[TOOL] = {
      name: TOOL,
      title: "INK.Pen",
      icon: "fa-solid fa-pen-nib",
      order: Object.keys(tools).length + 1,
      toggle: true,
      active: isActive(),
      onChange: (_event, active) => setActive(active)
    };
  }
});

function redrawStrip() {
  if (isActive()) showStrip({ onClear: clearLines, onClose: () => setActive(false), onBoard: openBoard });
  else hideStrip();
}

window.addEventListener("resize", () => placeStrip());

function markTool(active) {
  for (const { tools } of Object.values(ui.controls.controls)) if (tools[TOOL]) tools[TOOL].active = active;
  ui.controls.render();
}

Hooks.on("refreshDrawing", (drawing, flags) => {
  const { document, shape } = drawing;
  const stroke = document.getFlag(ID, "stroke");
  if (!stroke) return;
  removePreview(keyOf(document.author?.id, stroke)); // The saved Drawing is on screen now
  if (flags?.refreshShape) repaint(shape, document);
});

/** Foundry draws open lines with flat ends and in one style. Lines made here get round ends and their own style. */
function repaint(graphics, document) {
  const { shape, strokeWidth, strokeColor, strokeAlpha, bezierFactor, fillType, text } = document;
  const style = document.getFlag(ID, "style") ?? "";
  if (text || fillType || !(shape.type === "p" || styles.has(style))) return;
  graphics.clear();
  const points = shape.type === "p" ? shape.points : outlineOf(document);
  paintLine(graphics, points, { width: strokeWidth, color: strokeColor, alpha: strokeAlpha, smooth: bezierFactor > 0, style });
}

Hooks.on("canvasTearDown", () => {
  cancel();
  clearPreviews();
});

Hooks.on("userConnected", (user, connected) => {
  if (!connected) clearPreviews(`${user.id}.`);
});
