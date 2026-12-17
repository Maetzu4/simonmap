// ESLint flat config. Enforces the layer rule of ARQUITECTURA.md §4.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const layer = (name) => [`**/${name}`, `**/${name}/**`, `@/${name}`, `@/${name}/**`];

const msg = (from, to) => `Capa "${from}" no puede importar "${to}" (ARQUITECTURA.md §4).`;

const restrict = (from, targets, extra = []) => ({
  'no-restricted-imports': [
    'error',
    {
      patterns: [...targets.map((t) => ({ group: layer(t), message: msg(from, t) })), ...extra],
    },
  ],
});

const preactBan = {
  group: ['preact', 'preact/**', '@preact/**'],
  message: 'Esta capa no conoce Preact (REGLAS_DESARROLLO.md §1.4).',
};

const domGlobals = [
  'window',
  'document',
  'navigator',
  'location',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'self',
  'globalThis',
  'requestAnimationFrame',
  'setInterval',
  'setTimeout',
  'fetch',
  'performance',
  'process',
].map((name) => ({ name, message: `core/ es puro: prohibido usar "${name}" (REGLAS §1.2).` }));

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'dist-data/**',
      'dist-dev/**',
      'dist-pwa/**',
      'node_modules/**',
      'coverage/**',
      'public/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  // Named exports only, inside the project code.
  {
    files: ['src/**/*.{ts,tsx}', 'scripts/**/*.ts', 'tests/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Solo exportaciones con nombre (REGLAS §2).',
        },
      ],
    },
  },
  // Static imports of dev/ are banned everywhere (dynamic import() is allowed in app/). app/
  // may import dev/ TYPES only (`import type`): they are erased and load no code.
  {
    files: ['src/app/**/*.{ts,tsx}', 'src/pwa/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: layer('dev'), message: msg('app', 'dev'), allowTypeImports: true }] },
      ],
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: restrict('ui', ['app', 'dev', 'pwa']),
  },
  {
    files: ['src/engine/**/*.ts'],
    rules: restrict('engine', ['app', 'ui', 'dev', 'pwa', 'location'], [preactBan]),
  },
  {
    files: ['src/location/**/*.ts'],
    rules: restrict('location', ['app', 'ui', 'dev', 'pwa', 'engine'], [preactBan]),
  },
  {
    files: ['src/core/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      ...restrict(
        'core',
        ['app', 'ui', 'dev', 'pwa', 'engine', 'location', 'scripts'],
        [preactBan],
      ),
      'no-restricted-globals': ['error', ...domGlobals],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Usa el Clock inyectado (REGLAS §1.2).' },
        { object: 'Math', property: 'random', message: 'core/ es determinista (REGLAS §1.2).' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Solo exportaciones con nombre (REGLAS §2).',
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Usa el Clock inyectado (REGLAS §1.2).',
        },
      ],
    },
  },
);
