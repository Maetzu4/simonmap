// Map colours. The UI reads them from CSS custom properties (light/dark) and passes them in;
// the engine only stores strings, assigned to the context without per-frame work.

export interface Palette {
  background: string;
  ground: string;
  groundLine: string;
  building: string;
  buildingLine: string;
  floor: string;
  outline: string;
  room: string;
  corridor: string;
  stairwell: string;
  restroom: string;
  green: string;
  terrace: string;
  /** Exterior walkway graph (paths inside the sites). */
  street: string;
  /** Urban basemap (layer 1): carriageway, sidewalks, site grounds and outline, plazas. */
  road: string;
  roadLine: string;
  sidewalk: string;
  site: string;
  siteLine: string;
  plaza: string;
  /** Visible walls of the inactive prisms. */
  wall: string;
  /** Crossing paint and the ramp warnings (unverified / missing). */
  crossing: string;
  warn: string;
  danger: string;
  signal: string;
  /** Pulse of the assistance point (assist legs). */
  assist: string;
  /** User position dot and halo (D-39); grey when the fix is old. */
  user: string;
  userStale: string;
  route: string;
  routeActive: string;
  routeCasing: string;
  highlight: string;
  node: string;
  label: string;
  labelHalo: string;
  labelMuted: string;
  /** Vertical connectors by kind and links (pasarelas). */
  elevator: string;
  stairs: string;
  ramp: string;
  link: string;
}

export const LIGHT_PALETTE: Palette = {
  background: '#f4f1ec',
  ground: '#e9e4dc',
  groundLine: '#cfc7bb',
  building: '#dcd6cd',
  buildingLine: '#a49c90',
  floor: '#fbfaf7',
  outline: '#2b2b2b',
  room: '#ffffff',
  corridor: '#efebe4',
  stairwell: '#d9d2e6',
  restroom: '#d6e6ef',
  green: '#cfe5c8',
  terrace: '#efe3c9',
  street: '#c9c1b4',
  road: '#8f8a84',
  roadLine: '#77716a',
  sidewalk: '#d8d2c8',
  site: '#ece7df',
  siteLine: '#9b9183',
  plaza: '#e3ddd3',
  wall: '#c4bdb2',
  crossing: '#ffffff',
  warn: '#f2b705',
  danger: '#d9480f',
  signal: '#1e1e1e',
  assist: '#2563c9',
  user: '#1a73e8',
  userStale: '#8a8a8a',
  route: '#5d5d5d',
  routeActive: '#c8001f',
  routeCasing: '#ffffff',
  highlight: '#ffd9de',
  node: '#6b6b6b',
  label: '#151515',
  labelHalo: '#ffffff',
  labelMuted: '#5b5b5b',
  elevator: '#2563c9',
  stairs: '#c76a12',
  ramp: '#23804f',
  link: '#b9ad9c',
};

export const DARK_PALETTE: Palette = {
  background: '#0e0e0e',
  ground: '#181818',
  groundLine: '#2c2c2c',
  building: '#262626',
  buildingLine: '#4a4a4a',
  floor: '#1d1d1d',
  outline: '#d8d8d8',
  room: '#242424',
  corridor: '#1a1a1a',
  stairwell: '#2c2737',
  restroom: '#1f2c33',
  green: '#1f2e1d',
  terrace: '#33291a',
  street: '#3a3a3a',
  road: '#2b2b2b',
  roadLine: '#3d3d3d',
  sidewalk: '#202020',
  site: '#151515',
  siteLine: '#5a5a5a',
  plaza: '#1c1c1c',
  wall: '#1f1f1f',
  crossing: '#d9d9d9',
  warn: '#f5c542',
  danger: '#ff7a45',
  signal: '#000000',
  assist: '#5b93f0',
  user: '#4c9bff',
  userStale: '#777777',
  route: '#a8a8a8',
  routeActive: '#ff4d5e',
  routeCasing: '#0e0e0e',
  highlight: '#4a1b22',
  node: '#9a9a9a',
  label: '#f2f2f2',
  labelHalo: '#0e0e0e',
  labelMuted: '#a8a8a8',
  elevator: '#5b93f0',
  stairs: '#f0a050',
  ramp: '#4fc185',
  link: '#5a5246',
};
