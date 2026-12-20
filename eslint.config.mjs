import next from 'eslint-config-next/core-web-vitals'
import typescript from 'eslint-config-next/typescript'
const config = [...next, ...typescript, { ignores: ['dist/**','.next/**','next-env.d.ts','test-results/**','playwright-report/**'] }]
export default config
