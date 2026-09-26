import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Os testes cobrem lógica pura (URLs, parsers, cálculos), não componentes.
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
