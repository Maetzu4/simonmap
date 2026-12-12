// Steps module public API: route → legs → Spanish instructions (ARQUITECTURA.md §8.4).
export { buildItinerary, destinationLabel } from './build';
export { segmentRoute, classifyArc } from './segment';
export type { Segment, SegmentKind } from './segment';
export { classifyTurn, turnAngle, headingOf, BREAK_TURN_DEG, STRAIGHT_DEG } from './geometry';
export { tpl } from './templates.es';
export type { Itinerary, Leg, LegKind, Turn } from './types';
