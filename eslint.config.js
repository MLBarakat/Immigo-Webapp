import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import tseslint from 'typescript-eslint';

/**
 * Rules with existing violations are disabled here and tracked by
 * scripts/check-ui-lint-ratchet.mjs (plan §18.3 N-09). The ratchet may only
 * fall; a raise needs an owner-approved C3 note in
 * tests/governance/ui-lint-baseline.json.
 */
const RATCHETED_A11Y_RULES = {
  'jsx-a11y/interactive-supports-focus': 'error',
  // Footer disclaimer: the focusable <p> is intentional (owner-approved
  // 2026-12-29; UI-SHELL-01) so keyboard users can start the marquee to read
  // the clipped text. Only <p> is exempt; every other element still fails.
  'jsx-a11y/no-noninteractive-tabindex': [
    'error',
    { tags: ['p'], roles: ['tabpanel'], allowExpressionValues: true },
  ],
  // Both wrapping labels (Help & Support diagnostics checkbox, Right Panel
  // learning-mode radio cards) expose their text one wrapper level deeper than
  // the default depth of 2; owner-approved 2026-12-29 (option 1).
  'jsx-a11y/label-has-associated-control': ['error', { depth: 3 }],
  'jsx-a11y/no-static-element-interactions': 'off',
};

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', 'tests', 'src/**/__tests__', 'public/**/*.mjs'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      'jsx-a11y': jsxA11y,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      ...RATCHETED_A11Y_RULES,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true, allowExportNames: ['useTranscription'] },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          'vars': 'all',
          'args': 'after-used',
          'ignoreRestSiblings': false,
          'argsIgnorePattern': '^_',
          'varsIgnorePattern': '^_'
        }
      ]
    },
  }
);
