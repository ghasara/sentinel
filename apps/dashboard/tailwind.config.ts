import type { Config } from 'tailwindcss';

/**
 * Phase 0 Tailwind config. In Phase 4, replace this with a shared config
 * from @sentinel/ui that reads tokens from docs/brand.md §8.
 */
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {},
  },
  plugins: [],
};

export default config;
