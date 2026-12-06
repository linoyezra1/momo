/**
 * Interactive Gaia ("גאיה") hall simulation.
 * Background: /venue-halls/gaia.jpg (875×683).
 * Drop zones sit over the drawn tables so guests can be dragged onto them.
 */

const hallAssetBase = String(import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

export const GAIA_HALL = {
  id: "gaia-v3",
  name: "גאיה",
  backgroundImageUrl: `${hallAssetBase}venue-halls/gaia.jpg`,
  canvasWidth: 875,
  canvasHeight: 683
};

function table({ label, shape, capacity, x, y, width, height }) {
  return {
    tableId: `gaia_tbl_${label}`,
    label: String(label),
    name: "",
    shape,
    capacity,
    x,
    y,
    width,
    height
  };
}

/** Pixel positions calibrated to the updated Gaia sketch (875×683). */
export function buildGaiaLayout() {
  const sq = 72;
  return {
    backgroundImageUrl: GAIA_HALL.backgroundImageUrl,
    canvasWidth: GAIA_HALL.canvasWidth,
    canvasHeight: GAIA_HALL.canvasHeight,
    hallPresetId: GAIA_HALL.id,
    venueElements: [],
    tables: [
      // Near dance floor / DJ
      table({ label: 8, shape: "head", capacity: 24, x: 70, y: 195, width: 220, height: 68 }),
      table({ label: 17, shape: "head", capacity: 24, x: 520, y: 195, width: 220, height: 68 }),

      // Left cluster
      table({ label: 6, shape: "rect", capacity: 12, x: 85, y: 300, width: sq, height: sq }),
      table({ label: 7, shape: "rect", capacity: 12, x: 200, y: 300, width: sq, height: sq }),
      table({ label: 3, shape: "rect", capacity: 12, x: 60, y: 400, width: sq, height: sq }),
      table({ label: 4, shape: "rect", capacity: 12, x: 170, y: 400, width: sq, height: sq }),
      table({ label: 5, shape: "rect", capacity: 12, x: 280, y: 400, width: sq, height: sq }),
      table({ label: 1, shape: "rect", capacity: 12, x: 110, y: 500, width: sq, height: sq }),
      table({ label: 2, shape: "rect", capacity: 12, x: 240, y: 500, width: sq, height: sq }),
      table({ label: 18, shape: "rect", capacity: 12, x: 170, y: 585, width: sq, height: sq }),

      // Right cluster
      table({ label: 15, shape: "rect", capacity: 12, x: 520, y: 300, width: sq, height: sq }),
      table({ label: 16, shape: "rect", capacity: 12, x: 640, y: 300, width: sq, height: sq }),
      table({ label: 12, shape: "rect", capacity: 12, x: 490, y: 400, width: sq, height: sq }),
      table({ label: 13, shape: "rect", capacity: 12, x: 600, y: 400, width: sq, height: sq }),
      table({ label: 14, shape: "rect", capacity: 12, x: 710, y: 400, width: sq, height: sq }),
      table({ label: 9, shape: "rect", capacity: 12, x: 490, y: 510, width: sq, height: sq }),
      table({ label: 10, shape: "rect", capacity: 12, x: 600, y: 510, width: sq, height: sq }),
      table({ label: 11, shape: "rect", capacity: 12, x: 710, y: 510, width: sq, height: sq })
    ]
  };
}
