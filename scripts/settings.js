export const ID = "live-ink";

/** Line widths on a map with 100 pixel squares. Other grid sizes scale from here. */
export const WIDTHS = [4, 10, 22];
export const TEXT_SIZES = [24, 40, 72];
export const COLORS = ["#ffffff", "#1b1b1b", "#e03131", "#ffd43b", "#37b24d", "#339af0"];
export const MARKER_ALPHA = 0.4;

/** Each person's last choices. An empty colour means "my player colour". */
const DEFAULTS = { tool: "pen", color: "", width: 1, fade: false, marker: false, style: "" };

/** Lines that stay on the map need Foundry's own drawing permission. */
export const maySave = (user) => user.hasPermission("DRAWING_CREATE") && allowed(user);

/** Lines that fade away save nothing, so everyone who may ping the map may draw them. */
export const mayDraw = (user) => maySave(user) || (user.hasPermission("PING_CANVAS") && allowed(user));

const allowed = (user) => user.isGM || game.settings.get(ID, "playersDraw");

export function registerSettings({ onPlayersDrawChange }) {
  game.settings.register(ID, "playersDraw", {
    name: "INK.PlayersDraw", scope: "world", config: true, type: Boolean, default: true, onChange: onPlayersDrawChange
  });
  game.settings.register(ID, "fadeAfter", {
    name: "PLAYLIST.FIELDS.fade.label", scope: "world", config: true, default: 3,
    type: new foundry.data.fields.NumberField({ required: true, nullable: false, integer: true, min: 1, max: 30, step: 1, initial: 3 })
  });
  game.settings.register(ID, "choices", { scope: "client", config: false, type: Object, default: DEFAULTS });
  game.settings.register(ID, "stripPosition", { scope: "client", config: false, type: Object, default: {} });
}

export function getChoices() {
  const saved = { ...DEFAULTS, ...game.settings.get(ID, "choices") };
  return {
    tool: String(saved.tool),
    color: /^#[0-9a-f]{6}$/i.test(saved.color) ? saved.color : game.user.color.css,
    width: WIDTHS[saved.width] ? saved.width : DEFAULTS.width,
    fade: Boolean(saved.fade) || !maySave(game.user),
    marker: Boolean(saved.marker),
    style: String(saved.style)
  };
}

export const setChoice = (change) => game.settings.set(ID, "choices", { ...game.settings.get(ID, "choices"), ...change });

const scaled = (sizes) => Math.max(1, Math.round((sizes[getChoices().width] * canvas.dimensions.size) / 100));
export const lineWidth = () => scaled(WIDTHS);
export const textSize = () => Math.clamp(scaled(TEXT_SIZES), 8, 256);
