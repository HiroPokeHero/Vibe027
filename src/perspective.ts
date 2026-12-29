// 2.5D Perspective Side-Scrolling Projection (奥行きありの横スクロール投影)

export interface ScreenCoord {
  x: number;
  y: number;
  scale: number;
}

export interface WorldCoord {
  x: number;
  y: number;
}

/**
 * 2.5D Perspective Projection:
 * - World X: Length of pitch (Horizontal, left-to-right attack direction)
 * - World Y: Width of pitch (Depth, -width/2 is far/up, +width/2 is near/down)
 * - World Z: Height above grass (Up into the air)
 */
export function worldToScreenSide(
  wx: number,
  wy: number,
  wz: number,
  camX: number,
  canvasW: number,
  canvasH: number,
  pitchWidth: number
): ScreenCoord {
  // Pitch vertical band in screen coordinates
  const pitchTopY = canvasH * 0.32;      // Far touchline (screen top)
  const pitchBottomY = canvasH * 0.88;   // Near touchline (screen bottom)
  const pitchHeightScreen = pitchBottomY - pitchTopY;

  // Normalized depth factor t from 0 (far top) to 1 (near bottom)
  const halfW = pitchWidth / 2;
  const t = Math.max(0, Math.min(1, (wy + halfW) / pitchWidth));

  // Depth scaling: objects in far background are 0.76 scale, near objects are 1.20 scale
  const scale = 0.76 + t * 0.44;

  // Base ground position
  const groundY = pitchTopY + t * pitchHeightScreen;
  const screenY = groundY - wz * scale;

  // Horizontal position with perspective camera
  const relX = wx - camX;
  const screenX = canvasW / 2 + relX * scale;

  return {
    x: screenX,
    y: screenY,
    scale,
  };
}

/**
 * Screen to World (at ground level z = 0)
 */
export function screenToWorldSide(
  sx: number,
  sy: number,
  camX: number,
  canvasW: number,
  canvasH: number,
  pitchWidth: number
): WorldCoord {
  const pitchTopY = canvasH * 0.32;
  const pitchBottomY = canvasH * 0.88;
  const pitchHeightScreen = pitchBottomY - pitchTopY;

  const t = Math.max(0, Math.min(1, (sy - pitchTopY) / pitchHeightScreen));
  const halfW = pitchWidth / 2;
  const wy = (t - 0.5) * pitchWidth;

  const scale = 0.76 + t * 0.44;
  const relX = (sx - canvasW / 2) / scale;
  const wx = camX + relX;

  return {
    x: wx,
    y: wy,
  };
}

/**
 * Depth sort key: players at higher Y (nearer to viewer) are rendered last (on top)
 */
export function getDepthSortKey(y: number, z: number = 0): number {
  return y * 100 + z;
}
