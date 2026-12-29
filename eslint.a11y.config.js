import jsxA11y from 'eslint-plugin-jsx-a11y';
import base from './eslint.config.js';

/**
 * Config used only by scripts/check-ui-lint-ratchet.mjs: re-enables the
 * jsx-a11y rules that eslint.config.js keeps off because of existing
 * violations, so the ratchet script can count them against the baseline.
 */
export default [
  ...base,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'jsx-a11y': jsxA11y },
    rules: {
      ...jsxA11y.flatConfigs.recommended.rules,
      // Keep the approved focusable-<p> exception from eslint.config.js
      // (Footer disclaimer, UI-SHELL-01).
      'jsx-a11y/no-noninteractive-tabindex': [
        'error',
        { tags: ['p'], roles: ['tabpanel'], allowExpressionValues: true },
      ],
      // Keep the approved depth-3 label text scan from eslint.config.js
      // (nested wrapping labels).
      'jsx-a11y/label-has-associated-control': ['error', { depth: 3 }],
    },
  },
];
