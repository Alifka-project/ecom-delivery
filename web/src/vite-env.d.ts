/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Absolute API origin, e.g. https://api.example.com — leave empty to use the same origin (dev proxy). */
  readonly VITE_API_URL?: string;
  /** Optional raster tile URL template for maps, e.g. https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=YOUR_KEY */
  readonly VITE_MAP_TILE_URL?: string;
  /** Attribution HTML required by your tile provider. */
  readonly VITE_MAP_ATTRIBUTION?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
