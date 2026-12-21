import next from 'eslint-config-next';

/**
 * Flat config. `next lint` is deprecated in Next 15 and removed in 16, so the
 * lint script calls the ESLint CLI directly against this file.
 */
const config = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'src/generated/**',
      'prisma/migrations/**',
    ],
  },
  ...next,
  {
    rules: {
      // The question bank and reference data use apostrophes and quotes in
      // ordinary prose; escaping them in every string would hurt readability
      // for no accessibility gain. JSX text is still checked.
      'react/no-unescaped-entities': ['error', { forbid: ['>', '}'] }],
    },
  },
];

export default config;
