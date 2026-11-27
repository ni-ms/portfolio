import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { exclude: ['tests/e2e/**', '**/.agent-runs/**', '**/node_modules/**'] } });
