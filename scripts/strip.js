// The small strip of tools above the hotbar.
import { COLORS, getChoices, setChoice, WIDTHS } from "./settings.js";

let strip = null;

export function showStrip({ onClear, onClose }) {
  strip?.remove();
  strip = document.createElement("div");
  strip.id = "live-ink-strip";
  strip.className = "themed theme-dark";

  const tools = [["pen", "fa-pen", "INK.Pen"], ["eraser", "fa-eraser", "INK.Eraser"]].map(([tool, icon, label]) => {
    const button = makeButton(label, () => setChoice({ tool }));
    button.dataset.tool = tool;
    button.append(makeIcon(icon));
    return button;
  });

  const colors = ["", ...COLORS].map((color) => {
    const button = makeButton("DRAWING.FIELDS.strokeColor.label", () => setChoice({ color, tool: "pen" }));
    button.classList.add("color");
    button.dataset.color = color || game.user.color.css;
    button.style.setProperty("--ink", button.dataset.color);
    return button;
  });

  const custom = document.createElement("input");
  custom.type = "color";
  label(custom, "DRAWING.FIELDS.strokeColor.label");
  custom.addEventListener("change", () => update(setChoice({ color: custom.value, tool: "pen" })));

  const widths = WIDTHS.map((size, width) => {
    const button = makeButton("DRAWING.FIELDS.strokeWidth.label", () => setChoice({ width, tool: "pen" }));
    button.classList.add("width");
    button.dataset.width = width;
    button.style.setProperty("--size", `${4 + size * 0.6}px`);
    return button;
  });

  const clear = makeButton("CONTROLS.DrawingClear", onClear);
  clear.dataset.action = "clear";
  clear.append(makeIcon("fa-trash"));

  const close = makeButton("COMMON.Close", onClose);
  close.append(makeIcon("fa-xmark"));

  strip.append(...tools, divider(), ...colors, custom, divider(), ...widths, divider(), clear, close);
  document.body.append(strip);
  markChosen();
}

export function hideStrip() {
  strip?.remove();
  strip = null;
}

async function update(saving) {
  await saving;
  markChosen();
}

function markChosen() {
  if (!strip) return;
  const { tool, color, width } = getChoices();
  const custom = strip.querySelector("input");
  custom.value = color;
  let known = false;
  for (const button of strip.querySelectorAll("button")) {
    const { tool: t, color: c, width: w } = button.dataset;
    let chosen = t === tool || (w !== undefined && Number(w) === width);
    if (c && !known && c.toLowerCase() === color.toLowerCase()) chosen = known = true;
    if (t || c || w) button.setAttribute("aria-pressed", chosen);
  }
  custom.classList.toggle("chosen", !known);
}

function label(element, key) {
  element.dataset.tooltip = "";
  element.ariaLabel = game.i18n.localize(key);
}

function makeButton(key, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  label(button, key);
  button.addEventListener("click", () => update(onClick()));
  return button;
}

function makeIcon(name) {
  const icon = document.createElement("i");
  icon.className = `fa-solid ${name}`;
  icon.inert = true;
  return icon;
}

function divider() {
  const line = document.createElement("span");
  line.className = "divider";
  return line;
}
