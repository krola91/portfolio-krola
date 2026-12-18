import { bayerPixel } from "./dither.ts";
export type GlobeOrientation = { longitude: number; latitude: number; };
export type GlobeMask = { width: number; height: number; data: Uint8Array; };
const radians = Math.PI / 180;
export const DEFAULT_ORIENTATION: GlobeOrientation = { longitude: -24, latitude: 22 };
export function projectGeo(latitude: number, longitude: number, orientation: GlobeOrientation) {
  const lat = latitude * radians; const lon = (longitude - orientation.longitude) * radians; const tilt = orientation.latitude * radians;
  const x = Math.cos(lat) * Math.sin(lon);
  const y = Math.sin(lat) * Math.cos(tilt) - Math.cos(lat) * Math.cos(lon) * Math.sin(tilt);
  const depth = Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(lon) * Math.cos(tilt);
  return { x, y: -y, depth, visible: depth > 0.06 };
}
export const markerHit = (point: ReturnType<typeof projectGeo>, x: number, y: number, tolerance = 0.06) => point.visible && Math.hypot(point.x - x, point.y - y) <= tolerance;
/** Lit land runs electric blue → signal cyan → lime as illumination rises. */
const LAND_STOPS: [number, number, number][] = [[38, 78, 255], [0, 178, 255], [193, 250, 11]];
function landColor(illumination: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, illumination)) * (LAND_STOPS.length - 1); const index = Math.min(LAND_STOPS.length - 2, Math.floor(t)); const f = t - index;
  const [from, to] = [LAND_STOPS[index], LAND_STOPS[index + 1]];
  return [Math.round(from[0] + (to[0] - from[0]) * f), Math.round(from[1] + (to[1] - from[1]) * f), Math.round(from[2] + (to[2] - from[2]) * f)];
}
export function globePixels(size: number, mask: GlobeMask, orientation: GlobeOrientation): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(size * size * 4); const radius = size * 0.455; const center = size / 2;
  const tilt = orientation.latitude * radians; const cosTilt = Math.cos(tilt); const sinTilt = Math.sin(tilt);
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const x = (px - center) / radius; const y = (center - py) / radius; const squared = x * x + y * y; const offset = (py * size + px) * 4;
    // Outside the disk stays transparent so the panel's glow shows around the globe.
    pixels[offset] = 3; pixels[offset + 1] = 7; pixels[offset + 2] = 6; pixels[offset + 3] = squared > 1 ? 0 : 255;
    if (squared > 1) continue;
    // Ocean: deep navy with a blue atmospheric rim toward the limb.
    const rim = Math.max(0, (squared - 0.72) / 0.28) ** 2;
    pixels[offset] = 4 + Math.round(10 * rim); pixels[offset + 1] = 11 + Math.round(48 * rim); pixels[offset + 2] = 22 + Math.round(110 * rim);
    const z = Math.sqrt(1 - squared); const latitude = Math.asin(y * cosTilt + z * sinTilt) / radians;
    const longitude = ((Math.atan2(x, z * cosTilt - y * sinTilt) / radians + orientation.longitude + 540) % 360) - 180;
    const mx = Math.min(mask.width - 1, Math.max(0, Math.floor((longitude + 180) / 360 * mask.width)));
    const my = Math.min(mask.height - 1, Math.max(0, Math.floor((90 - latitude) / 180 * mask.height)));
    const index = my * mask.width + mx; const land = (mask.data[index >> 3] >> (index & 7)) & 1;
    const illumination = Math.max(0, -x * 0.4 + y * 0.34 + z * 0.82);
    const luminance = land ? 0.14 + illumination * 0.69 : 0;
    if (land && bayerPixel(luminance, px, py)) { const [r, g, b] = landColor(illumination); pixels[offset] = r; pixels[offset + 1] = g; pixels[offset + 2] = b; }
    else if (land) { pixels[offset] = 6; pixels[offset + 1] = 26; pixels[offset + 2] = 34; }
  }
  return pixels;
}
