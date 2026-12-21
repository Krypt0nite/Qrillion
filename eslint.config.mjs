import next from 'eslint-config-next';
import react from 'eslint-plugin-react';

/**
 * Flat config. `next lint` is deprecated in Next 15 and removed in 16, so the
 * lint script calls the ESLint CLI directly against this file.
 */
const config = [
  {
    ignores: [
      '.next/**',
      '.open-next/**',
      '.wrangler/**',
      'node_modules/**',
      'src/generated/**',
      'prisma/migrations/**',
    ],
  },
  ...next,
  {
    // The plugin has to be declared in the same object as the rule. Spreading
    // eslint-config-next scopes its own plugin registration to its own config
    // objects, so a bare `react/...` rule out here cannot resolve it.
    plugins: { react },
    rules: {
      // The question bank and reference data use apostrophes and quotes in
      // ordinary prose; escaping them in every string would hurt readability
      // for no accessibility gain. JSX text is still checked.
      'react/no-unescaped-entities': ['error', { forbid: ['>', '}'] }],
    },
  },
];

export default config;
