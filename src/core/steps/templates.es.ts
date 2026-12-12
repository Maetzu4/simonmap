// Spanish instruction templates (REGLAS_DESARROLLO.md §2). Every user-facing sentence of a leg
// is built here; nothing else in core/ concatenates Spanish text.
import type { CrossingKind } from '../dataset/source-types';
import type { Turn } from './types';

const meters = (m: number): string => `${Math.max(1, Math.round(m))} m`;

/** "el Piso 3" / "la Azotea". */
export const floorWithArticle = (label: string): string =>
  /^piso\b/i.test(label) ? `el ${label}` : `la ${label}`;

/** "al Piso 3" / "a la Azotea". */
export const toFloor = (label: string): string =>
  /^piso\b/i.test(label) ? `al ${label}` : `a la ${label}`;

/** "el Bloque A" / "el Coliseo". */
export const buildingWithArticle = (name: string): string => `el ${name}`;

const TURN_VERB: Record<Turn, string> = {
  left: 'Gira a la izquierda y camina',
  right: 'Gira a la derecha y camina',
  straight: 'Sigue derecho',
  back: 'Da la vuelta y camina',
};

export const tpl = {
  walk(distanceM: number, turn: Turn | undefined, target: string | null, outdoor: boolean): string {
    const verb = turn ? TURN_VERB[turn] : 'Camina';
    const where = outdoor ? ' por el exterior' : '';
    const end = target ? ` hasta ${target}` : '';
    return `${verb} ${meters(distanceM)}${where}${end}.`;
  },
  steps(count: number, direction: 'up' | 'down' | 'level', zone: string | null): string {
    const verb = direction === 'up' ? 'Sube' : direction === 'down' ? 'Baja' : 'Pasa';
    const noun = count === 1 ? 'escalón' : 'escalones';
    return `${verb} ${count} ${noun}${zone ? ` hacia «${zone}»` : ''}.`;
  },
  elevator(name: string, up: boolean, floorLabel: string): string {
    return `Toma ${buildingWithArticle(name)} y ${up ? 'sube' : 'baja'} ${toFloor(floorLabel)}.`;
  },
  stairs(name: string, up: boolean, floorLabel: string, floors: number): string {
    const count = floors > 1 ? ` (${floors} pisos)` : '';
    return `${up ? 'Sube' : 'Baja'} por la ${name} hasta ${floorWithArticle(floorLabel)}${count}.`;
  },
  ramp(name: string, up: boolean, floorLabel: string): string {
    return `${up ? 'Sube' : 'Baja'} por la rampa (${name}) hasta ${floorWithArticle(floorLabel)}.`;
  },
  link(kind: 'bridge' | 'walkway', buildingName: string, distanceM: number): string {
    const what = kind === 'bridge' ? 'la pasarela' : 'el pasillo cubierto';
    return `Atraviesa ${what} hacia ${buildingWithArticle(buildingName)} (${meters(distanceM)}).`;
  },
  exit(buildingName: string, door: string | null): string {
    return `Sal de${buildingWithArticle(buildingName).slice(1)}${door ? ` (${door})` : ''}.`;
  },
  enter(buildingName: string, door: string | null): string {
    return `Entra a${buildingWithArticle(buildingName).slice(1)}${door ? ` (${door})` : ''}.`;
  },
  cross(kind: CrossingKind | undefined, distanceM: number): string {
    if (kind === 'signalized')
      return `Cruza la calle por el cruce con semáforo (${meters(distanceM)}). Espera la luz verde.`;
    if (kind === 'zebra')
      return `Cruza por el paso de cebra (${meters(distanceM)}) con precaución.`;
    return `Cruza la calle con precaución: no hay semáforo (${meters(distanceM)}).`;
  },
  arrive(destination: string): string {
    return `Llegaste a tu destino: ${destination}.`;
  },
  assistAtSupport(support: string, destination: string): string {
    return `Llegaste a ${support}. Solicita apoyo al personal con equipo de movilidad para llegar a ${destination}.`;
  },
  assistNearest(support: string, destination: string): string {
    return `No hay una ruta accesible hasta ${destination}. Este es el punto accesible más cercano (${support}): solicita apoyo al personal.`;
  },
  assistOrigin(label: string): string {
    return `Tu punto de partida no tiene una salida accesible. Solicita apoyo al personal con equipo de movilidad para llegar a ${label}; la ruta continúa desde allí.`;
  },
  assistTitle: 'Requiere asistencia',
  originAssistTitle: 'Origen sin salida accesible',
  noticePeakElevator: 'A esta hora el ascensor suele estar ocupado.',
  noticeCurbRampUnverified: 'Rampa de andén no verificada.',
  noticeNoSignal: 'Cruce sin semáforo.',
} as const;
