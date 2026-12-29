// Isometric Projection Utilities and Renderers for 7s Rugby

export const ISO_COS = 0.866025; // cos(30 deg)
export const ISO_SIN = 0.5;      // sin(30 deg)

export interface ScreenCoord {
  x: number;
  y: number;
}

export interface WorldCoord {
  x: number;
  y: number;
}

/**
 * Converts 3D pitch coordinate (x: width, y: length, z: height) to 2D screen coordinate.
 * Isometric projection:
 * Screen X = (worldX - worldY) * ISO_COS * zoom + canvasWidth / 2 - cameraIsoX
 * Screen Y = (worldX + worldY) * ISO_SIN * zoom - (worldZ * zoom) + canvasHeight / 2 - cameraIsoY
 */
export function worldToScreen(
  wx: number,
  wy: number,
  wz: number,
  camX: number,
  camY: number,
  canvasW: number,
  canvasH: number,
  zoom: number = 0.75
): ScreenCoord {
  // Center camera in world coordinates
  const relX = wx - camX;
  const relY = wy - camY;

  const isoX = (relX - relY) * ISO_COS * zoom;
  const isoY = (relX + relY) * ISO_SIN * zoom - wz * zoom;

  return {
    x: canvasW / 2 + isoX,
    y: canvasH / 2 + isoY,
  };
}

/**
 * Inverse conversion: from screen (x, y) at ground level (z = 0) to world (x, y)
 */
export function screenToWorld(
  sx: number,
  sy: number,
  camX: number,
  camY: number,
  canvasW: number,
  canvasH: number,
  zoom: number = 0.75
): WorldCoord {
  const isoX = (sx - canvasW / 2) / zoom;
  const isoY = (sy - canvasH / 2) / zoom;

  // From:
  // isoX = (relX - relY) * ISO_COS
  // isoY = (relX + relY) * ISO_SIN
  // relX - relY = isoX / ISO_COS
  // relX + relY = isoY / ISO_SIN
  const diff = isoX / ISO_COS;
  const sum = isoY / ISO_SIN;

  const relX = (sum + diff) / 2;
  const relY = (sum - diff) / 2;

  return {
    x: camX + relX,
    y: camY + relY,
  };
}

/**
 * Calculate isometric depth for Z-sorting entities (players, ball, posts)
 * Larger value = closer to viewer / drawn on top.
 */
export function getIsometricDepth(x: number, y: number, z: number = 0): number {
  return (x + y) * ISO_SIN - z * 0.1;
}
