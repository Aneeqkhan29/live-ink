// The small strip of tools above the hotbar.
import { currentTool, myTools } from "./pen.js";
import { COLORS, getChoices, ID, maySave, setChoice, WIDTHS } from "./settings.js";

let strip = null;

/** Add-ons put functions in here. Each gets {makeButton, makeIcon, divider, update} and gives back elements for the strip. */
export const extras = [];

export function showStrip({ onClear, onClose, onBoard }) {
  strip?.remove();
  strip = document.createElement("div");
  strip.id = "live-ink-strip";
  strip.className = "themed theme-dark";

  const handle = document.createElement("div");
  handle.append(makeIcon("fa-grip-vertical"));
  handle.classList.add("handle");
  label(handle, "CONTROLS.CommonMove");
  handle.addEventListener("pointerdown", moveStrip);
  handle.addEventListener("dblclick", () => game.settings.set(ID, "stripPosition", {}).then(placeStrip));

  const tools = myTools().map(([id, { icon, regular, label: name, saves }]) => {
    const choice = saves ? { tool: id, fade: false } : { tool: id };
    const button = makeButton(name, () => setChoice(choice), makeIcon(icon, regular));
    button.dataset.tool = id;
    return button;
  });

  // How the line looks: does it fade, and can you see through it?
  const fade = makeButton("SCENE.Transition.Types.fade", () => {
    const on = !getChoices().fade;
    return setChoice(on && ["text", "eraser"].includes(currentTool()) ? { fade: on, tool: "pen" } : { fade: on });
  }, makeIcon("fa-wand-magic-sparkles"));
  fade.dataset.toggle = "fade";
  fade.disabled = !maySave(game.user);
  const marker = makeButton("DRAWING.FIELDS.strokeAlpha.label", () => setChoice({ marker: !getChoices().marker }), makeIcon("fa-highlighter"));
  marker.dataset.toggle = "marker";

  const withPen = (change) => (currentTool() === "eraser" ? { ...change, tool: "pen" } : change);
  const colors = ["", ...COLORS].map((color) => {
    const button = makeButton("DRAWING.FIELDS.strokeColor.label", () => setChoice(withPen({ color })));
    button.classList.add("color");
    button.dataset.color = color || game.user.color.css;
    button.style.setProperty("--ink", button.dataset.color);
    return button;
  });

  const custom = document.createElement("input");
  custom.type = "color";
  label(custom, "DRAWING.FIELDS.strokeColor.label");
  custom.addEventListener("change", () => update(setChoice(withPen({ color: custom.value }))));

  const widths = WIDTHS.map((size, width) => {
    const button = makeButton("DRAWING.FIELDS.strokeWidth.label", () => setChoice(withPen({ width })));
    button.classList.add("width");
    button.dataset.width = width;
    button.style.setProperty("--size", `${4 + size * 0.6}px`);
    return button;
  });

  const more = extras.flatMap((make) => make({ makeButton, makeIcon, divider, update }));
  const board = game.user.isGM ? [makeButton("SIDEBAR.ACTIONS.CREATE.Scene", onBoard, makeIcon("fa-chalkboard"))] : [];
  const clear = maySave(game.user) ? [makeButton("CONTROLS.DrawingClear", onClear, makeIcon("fa-trash"))] : [];
  if (clear[0]) clear[0].dataset.action = "clear";
  const close = makeButton("APPLICATION.ACTIONS.Close", onClose, makeIcon("fa-xmark"));

  strip.append(handle, ...tools, divider(), fade, marker, divider(), ...colors, custom, divider(), ...widths, divider(), ...more, ...board, ...clear, close);
  document.body.append(strip);
  placeStrip();
  markChosen();
}

export function hideStrip() {
  strip?.remove();
  strip = null;
}

/* Moving the strip. The place is kept as a part of the window, so it still fits when the window changes. */

function moveStrip(event) {
  event.preventDefault();
  const box = strip.getBoundingClientRect();
  const [offsetX, offsetY] = [event.clientX - box.left - box.width / 2, event.clientY - box.top];
  const spot = (e) => ({ x: (e.clientX - offsetX) / innerWidth, y: (e.clientY - offsetY) / innerHeight });
  const move = (e) => placeStrip(spot(e));
  const drop = (e) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointercancel", drop);
    window.removeEventListener("pointerup", drop);
    if (Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) > 3) game.settings.set(ID, "stripPosition", spot(e));
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointercancel", drop);
  window.addEventListener("pointerup", drop);
}

export function placeStrip(spot = game.settings.get(ID, "stripPosition")) {
  if (!strip) return;
  const placed = Number.isFinite(spot?.x) && Number.isFinite(spot?.y);
  const { width, height } = strip.getBoundingClientRect();
  strip.style.left = placed ? `${Math.clamp(spot.x * innerWidth, width / 2 + 4, Math.max(innerWidth - width / 2 - 4, width / 2 + 4))}px` : "";
  strip.style.top = placed ? `${Math.clamp(spot.y * innerHeight, 4, Math.max(innerHeight - height - 4, 4))}px` : "";
  const hotbar = document.getElementById("hotbar")?.getBoundingClientRect(); // It can have one row or two
  strip.style.bottom = placed ? "auto" : hotbar?.height ? `${innerHeight - hotbar.top + 10}px` : "";
}

async function update(saving) {
  await saving;
  markChosen();
}

export function markChosen() {
  if (!strip) return;
  const choices = getChoices();
  const { color, width } = choices;
  const tool = currentTool();
  const custom = strip.querySelector("input[type=color]");
  custom.value = color;
  let known = false;
  for (const button of strip.querySelectorAll("button")) {
    const { tool: t, color: c, width: w, toggle } = button.dataset;
    let chosen = t === tool || (w !== undefined && Number(w) === width) || (toggle !== undefined && Boolean(choices[toggle]));
    if (c && !known && c.toLowerCase() === color.toLowerCase()) chosen = known = true;
    if (t || c || w || toggle) button.setAttribute("aria-pressed", chosen);
  }
  custom.classList.toggle("chosen", !known);
}

function label(element, key) {
  element.dataset.tooltip = "";
  element.ariaLabel = game.i18n.localize(key);
}

function makeButton(key, onClick, icon) {
  const button = document.createElement("button");
  button.type = "button";
  label(button, key);
  if (icon) button.append(icon);
  button.addEventListener("click", () => update(onClick(button)));
  return button;
}

function makeIcon(name, regular = false) {
  const icon = document.createElement("i");
  icon.className = `${regular ? "fa-regular" : "fa-solid"} ${name}`;
  icon.inert = true;
  return icon;
}

function divider() {
  const line = document.createElement("span");
  line.className = "divider";
  return line;
}
