// No formatting rules: formatting is Prettier's job.
import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // The Hugo site (themes/, layouts/), files served as they are (static/)
  // and build output (dist/, public/, .astro/) are not ours to lint.
  globalIgnores([
    'dist/',
    '.astro/',
    'node_modules/',
    'themes/',
    'layouts/',
    'static/',
    'public/',
    'content/',
    'archetypes/',
    'docs/',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    // Build scripts, integrations, tests, and this config run on Node.
    files: ['**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
);
