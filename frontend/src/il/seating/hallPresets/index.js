import { buildBasicoLayout, BASICO_HALL } from "./basico.js";
import { buildGaiaLayout, GAIA_HALL } from "./gaia.js";
import { buildShaloshLayout, SHALOSH_HALL } from "./shalosh.js";

/**
 * Hall simulations in inventory.
 * Matched when event.venueName equals the preset name (after normalization).
 */
const HALL_PRESETS = [
  {
    ...SHALOSH_HALL,
    /** Accepted venueName values after normalizeVenueName */
    matchNames: ["שלוש", "אולם שלוש"],
    buildLayout: buildShaloshLayout
  },
  {
    ...GAIA_HALL,
    matchNames: ["גאיה", "אולם גאיה", "gaia", "hall gaia"],
    buildLayout: buildGaiaLayout
  },
  {
    ...BASICO_HALL,
    matchNames: ["באסיקו", "אולם באסיקו", "basico", "hall basico"],
    buildLayout: buildBasicoLayout
  }
];

export function normalizeVenueName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/^אולם\s+/, "");
}

export function resolveHallPresetByVenueName(venueName) {
  const raw = String(venueName || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  const normalized = normalizeVenueName(venueName);
  if (!raw && !normalized) return null;

  return (
    HALL_PRESETS.find((preset) => {
      const candidates = [
        preset.name,
        ...(Array.isArray(preset.matchNames) ? preset.matchNames : [])
      ].map((name) => String(name || "").trim().toLowerCase().replace(/\s+/g, " "));
      const strippedCandidates = candidates.map((name) => name.replace(/^אולם\s+/, ""));
      return (
        candidates.includes(raw) ||
        strippedCandidates.includes(normalized) ||
        strippedCandidates.includes(raw)
      );
    }) || null
  );
}

/** Older saved layout ids → current preset id (forces sketch refresh). */
const HALL_PRESET_ID_ALIASES = {
  gaia: "gaia-v3",
  "gaia-v2": "gaia-v3"
};

export function resolveHallPresetById(presetId) {
  const raw = String(presetId || "").trim();
  if (!raw) return null;
  const id = HALL_PRESET_ID_ALIASES[raw] || raw;
  return HALL_PRESETS.find((preset) => preset.id === id) || null;
}

/** Presets available for admin hall-sketch switching in the seating UI. */
export function listHallPresets() {
  return HALL_PRESETS.map((preset) => ({
    id: preset.id,
    name: preset.name,
    backgroundImageUrl: preset.backgroundImageUrl,
    canvasWidth: preset.canvasWidth,
    canvasHeight: preset.canvasHeight,
    buildLayout: preset.buildLayout
  }));
}

export {
  BASICO_HALL,
  buildBasicoLayout,
  GAIA_HALL,
  buildGaiaLayout,
  SHALOSH_HALL,
  buildShaloshLayout
};
