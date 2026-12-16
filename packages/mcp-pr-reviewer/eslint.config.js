import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules', 'dist', 'test/fixtures'] },
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
    rules: {
      // stdio: stdout dành riêng cho JSON-RPC -> cấm console.log/info, chỉ cho console.error.
      'no-console': ['error', { allow: ['error'] }],
    },
  },
);