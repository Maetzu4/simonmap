// The layer rule of ARQUITECTURA.md §4 is a lint error, not a suggestion (REGLAS §1.1).
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../helpers/bundle';

const eslint = new ESLint({ cwd: ROOT });

async function ruleIds(file: string, code: string): Promise<string[]> {
  const [res] = await eslint.lintText(code, { filePath: `${ROOT}/${file}` });
  return (res?.messages ?? []).map((m) => m.ruleId ?? 'fatal');
}

describe('lint de capas', () => {
  it('core/ no puede importar capas superiores ni Preact', async () => {
    const ids = await ruleIds(
      'src/core/x.ts',
      "import { a } from '../engine/camera';\nimport { h } from 'preact';\nexport const z = [a, h];\n",
    );
    expect(ids.filter((r) => r === 'no-restricted-imports')).toHaveLength(2);
  });

  it('core/ no puede usar DOM, Date.now ni Math.random', async () => {
    const ids = await ruleIds(
      'src/core/x.ts',
      'export const a = document.title;\nexport const b = Date.now();\nexport const c = Math.random();\nexport const d = new Date();\n',
    );
    expect(ids).toContain('no-restricted-globals');
    expect(ids.filter((r) => r === 'no-restricted-properties')).toHaveLength(2);
    expect(ids).toContain('no-restricted-syntax');
  });

  it('engine/ no conoce Preact ni ui/', async () => {
    const ids = await ruleIds(
      'src/engine/x.ts',
      "import { h } from 'preact';\nimport { s } from '../ui/strings.es';\nexport const z = [h, s];\n",
    );
    expect(ids.filter((r) => r === 'no-restricted-imports')).toHaveLength(2);
  });

  it('ui/ no importa dev/ de forma estática', async () => {
    const ids = await ruleIds(
      'src/ui/x.ts',
      "import { d } from '../dev/tool';\nexport const z = d;\n",
    );
    expect(ids).toContain('no-restricted-imports');
  });

  it('app/ puede cargar dev/ solo con import() dinámico', async () => {
    const ok = await ruleIds('src/app/x.ts', "export const load = () => import('../dev/index');\n");
    expect(ok).not.toContain('no-restricted-imports');
    const bad = await ruleIds(
      'src/app/x.ts',
      "import { d } from '../dev/index';\nexport const z = d;\n",
    );
    expect(bad).toContain('no-restricted-imports');
    const types = await ruleIds(
      'src/app/x.ts',
      "import type * as Dev from '../dev/index';\nexport type D = typeof Dev;\n",
    );
    expect(types).not.toContain('no-restricted-imports');
  });

  it('sin export default', async () => {
    const ids = await ruleIds('src/ui/x.ts', 'export default 1;\n');
    expect(ids).toContain('no-restricted-syntax');
  });
});
