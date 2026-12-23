export const ID = "live-ink";

/** Line widths on a map with 100 pixel squares. Other grid sizes scale from here. */
export const WIDTHS = [4, 10, 22];
export const COLORS = ["#ffffff", "#1b1b1b", "#e03131", "#ffd43b", "#37b24d", "#339af0"];

/** Each person's last tool, colour and width. An empty colour means "my player colour". */
const DEFAULTS = { tool: "pen", color: "", width: 1 };

/** May this person use the pen? Foundry's own drawing permission always counts too. */
export const mayDraw = (user) => user.hasPermission("DRAWING_CREATE") && (user.isGM || game.settings.get(ID, "playersDraw"));

export function registerSettings({ onPlayersDrawChange }) {
  game.settings.register(ID, "playersDraw", {
    name: "INK.PlayersDraw", scope: "world", config: true, type: Boolean, default: true, onChange: onPlayersDrawChange
  });
  game.settings.register(ID, "choices", { scope: "client", config: false, type: Object, default: DEFAULTS });
}

export function getChoices() {
  const saved = { ...DEFAULTS, ...game.settings.get(ID, "choices") };
  return {
    tool: saved.tool === "eraser" ? "eraser" : "pen",
    color: /^#[0-9a-f]{6}$/i.test(saved.color) ? saved.color : game.user.color.css,
    width: WIDTHS[saved.width] ? saved.width : DEFAULTS.width
  };
}

export const setChoice = (change) => game.settings.set(ID, "choices", { ...game.settings.get(ID, "choices"), ...change });

export const lineWidth = () => Math.max(1, Math.round((WIDTHS[getChoices().width] * canvas.dimensions.size) / 100));
