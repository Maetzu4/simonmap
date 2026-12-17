// JSON Schema 2020-12 validation with Ajv (E001).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020Module from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv';
import type { IssueList } from './issues';

export type SchemaName =
  'config' | 'campus' | 'exterior' | 'site' | 'building' | 'floor' | 'patch' | 'basemap';

const schemaDir = fileURLToPath(new URL('../../schemas/', import.meta.url));

// Ajv ships CommonJS; under ESM the class may come wrapped in `default`.
type AjvCtor = typeof Ajv2020Module;
const Ajv2020 = ((Ajv2020Module as unknown as { default?: AjvCtor }).default ??
  Ajv2020Module) as AjvCtor;

let cache: Map<SchemaName, ValidateFunction> | null = null;

function compileAll(): Map<SchemaName, ValidateFunction> {
  const ajv = new Ajv2020({ allErrors: true, strict: true, multipleOfPrecision: 6 });
  for (const f of readdirSync(schemaDir).filter((x) => x.endsWith('.schema.json'))) {
    ajv.addSchema(JSON.parse(readFileSync(join(schemaDir, f), 'utf8')) as object);
  }
  const map = new Map<SchemaName, ValidateFunction>();
  const names: SchemaName[] = [
    'config',
    'campus',
    'exterior',
    'site',
    'building',
    'floor',
    'patch',
    'basemap',
  ];
  for (const n of names) {
    const v = ajv.getSchema(`https://wayfinder.unisimon/schemas/${n}.schema.json`);
    if (!v) throw new Error(`Esquema ${n} no encontrado`);
    map.set(n, v);
  }
  return map;
}

export function checkSchema(
  name: SchemaName,
  json: unknown,
  file: string,
  issues: IssueList,
): boolean {
  cache ??= compileAll();
  const validate = cache.get(name) as ValidateFunction;
  if (validate(json)) return true;
  for (const err of validate.errors ?? []) {
    const at = err.instancePath || '(raíz)';
    issues.add('E001', file, `${at}: ${err.message ?? 'inválido'}`);
  }
  return false;
}
