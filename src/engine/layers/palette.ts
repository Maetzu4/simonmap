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
  street: string;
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
