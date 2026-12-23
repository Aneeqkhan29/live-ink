import { canDraw, cancel, clearLines, isActive, setActive, start } from "./pen.js";
import { clearPreviews, keyOf, listen, removePreview } from "./previews.js";
import { ID, registerSettings } from "./settings.js";
import { hideStrip, showStrip } from "./strip.js";

const TOOL = "liveInk";

Hooks.once("init", () => {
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
    name: "COMMON.Close",
    uneditable: [{ key: "Escape" }],
    onDown: () => isActive() && (setActive(false), true),
    ...first
  });
  game.keybindings.register(ID, "undo", {
    name: "KEYBINDINGS.Undo",
    uneditable: [{ key: "KeyZ", modifiers: [KeyboardManager.MODIFIER_KEYS.CONTROL] }],
    onDown: () => {
      if (!isActive() || !canvas.ready) return false;
      canvas.drawings.undoHistory();
      return true;
    },
    ...first
  });
});

Hooks.once("ready", () => {
  listen();
  start((active) => {
    if (active) showStrip({ onClear: clearLines, onClose: () => setActive(false) });
    else hideStrip();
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

function markTool(active) {
  for (const { tools } of Object.values(ui.controls.controls)) if (tools[TOOL]) tools[TOOL].active = active;
  ui.controls.render();
}

Hooks.on("refreshDrawing", (drawing, flags) => {
  const { document, shape } = drawing;
  const stroke = document.getFlag(ID, "stroke");
  if (!stroke) return;
  removePreview(keyOf(document.author?.id, stroke)); // The saved Drawing is on screen now
  if (flags?.refreshShape && document.shape.type === "p") roundEnds(shape, document);
});

/** Foundry draws lines with flat ends. Pen lines get round ones. */
function roundEnds(graphics, { shape: { points }, strokeWidth, strokeColor, strokeAlpha, fillType }) {
  if (fillType || strokeAlpha < 1) return;
  for (const i of [0, points.length - 2]) {
    graphics.beginFill(strokeColor, 1).drawCircle(points[i], points[i + 1], strokeWidth / 2).endFill();
  }
}

Hooks.on("canvasTearDown", () => {
  cancel();
  clearPreviews();
});

Hooks.on("userConnected", (user, connected) => {
  if (!connected) clearPreviews(`${user.id}.`);
});
