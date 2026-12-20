import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules', 'dist'] },
  {
    files: ['**/*.ts'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { globals: globals.node },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // stdio MCP: stdout dành riêng cho JSON-RPC -> chỉ cho console.error.
      'no-console': ['error', { allow: ['error'] }],
    },
  },
  {
    // CLI chạy agent là process riêng (không phải MCP server) -> được in báo cáo ra stdout.
    files: ['src/run.ts'],
    rules: { 'no-console': 'off' },
  },
);