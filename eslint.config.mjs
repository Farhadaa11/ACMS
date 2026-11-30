// ESLint 9 (flat config) برای Next.js 15. جایگزین `next lint` که در Next 16 حذف می‌شود.
// اجرا: npm run lint   (نیاز به: npm install  تا eslint و eslint-config-next نصب شوند)
import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'public/**', 'prisma/migrations/**', 'next-env.d.ts', '**/*.d.ts'] },
  ...compat.extends('next/core-web-vitals'),
  {
    rules: {
      // پایهٔ کد فعلی از این الگوها زیاد دارد؛ ابتدا فقط هشدار تا خطاهای واقعی گم نشوند.
      'react/no-unescaped-entities': 'warn',
      '@next/next/no-img-element': 'warn',
    },
  },
];

export default config;
