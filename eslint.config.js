import js from '@eslint/js'
import globals from 'globals'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// El tema vive en los tokens de `@theme` (src/index.css). Una clase de paleta cruda
// como `bg-slate-50` o `text-green-500` no vira en modo oscuro y, en varios casos,
// ni siquiera cumplia contraste AA en claro. Esta regla impide que vuelvan.
//
// Roles disponibles: surface · surface-sunken · surface-raised · surface-hover ·
// text · text-muted · text-subtle · border · border-strong · brand · brand-strong ·
// brand-soft · brand-text · brand-green · on-brand · on-state · critical · warning ·
// ok · info (y sus `-soft`) · scrim · focus · toggle-thumb.
//
// Si un color debe ser identico en ambos temas a proposito (p. ej. el visor de la
// camara), desactivar la regla en esa linea con un comentario que explique por que.
const RAW_PALETTE =
  '(?:^|[^\\w-])' +
  '(?:bg|text|border|ring|divide|from|via|to|fill|stroke|outline|accent|caret|placeholder|shadow|decoration)-' +
  '(?:white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)' +
  '(?:-(?:50|100|200|300|400|500|600|700|800|900|950))?' +
  '(?:\\/\\d{1,3})?' +
  '(?![\\w-])'

const RAW_PALETTE_MESSAGE =
  'Clase de paleta cruda de Tailwind: no vira en modo oscuro. Usa un token semantico de @theme (surface / text / border / brand / critical / warning / ok / info / scrim / focus).'

const noRawPalette = [
  'error',
  {
    selector: `Literal[value=/${RAW_PALETTE}/]`,
    message: RAW_PALETTE_MESSAGE,
  },
  {
    selector: `TemplateElement[value.raw=/${RAW_PALETTE}/]`,
    message: RAW_PALETTE_MESSAGE,
  },
]

export default defineConfig([
  globalIgnores(['dist', 'coverage']),
  {
    files: ['server/**/*.js', 'shared/**/*.js'],
    extends: [
      js.configs.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      jsxA11y.flatConfigs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      'no-restricted-syntax': noRawPalette,
    },
  },
])
