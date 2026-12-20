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
      // Express nhận diện error middleware qua đúng 4 tham số -> cho phép tham số bắt đầu bằng "_".
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // Rubric Slide 44: zero `any`.
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
);