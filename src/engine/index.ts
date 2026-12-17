// engine/ public API (ARQUITECTURA.md §7). Imports only from core/ (§4).
export { createCanvasRenderer } from './renderer';
export type { Renderer, RendererEvent, TiltMode, UserMark } from './renderer-api';
export { LIGHT_PALETTE, DARK_PALETTE } from './layers/palette';
export type { Palette } from './layers/palette';
export type { RenderStats } from './loop';
export type { MapTool, ToolPointer, ToolView } from './tool';
export type { Projection } from './camera/projection';
export type { Insets } from './camera/ops';
