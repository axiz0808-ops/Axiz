// Genera js/config.js a partir de .env o de variables de entorno (Netlify/Vercel).
// Uso: node scripts/generar-config.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const env = { ...process.env };
if (existsSync('.env')) {
  for (const l of readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !l.trim().startsWith('#')) env[m[1]] = env[m[1]] ?? m[2];
  }
}
const need = ['SUPABASE_URL', 'SUPABASE_KEY'];
const falta = need.filter(k => !env[k]);
if (falta.length) { console.error('Faltan variables: ' + falta.join(', ')); process.exit(1); }
if (/service_role/i.test(env.SUPABASE_KEY)) { console.error('Esa parece una clave service_role. No la uses en el navegador.'); process.exit(1); }

const out = `// Archivo generado por scripts/generar-config.mjs
export const CONFIG = {
  SUPABASE_URL: ${JSON.stringify(env.SUPABASE_URL)},
  SUPABASE_KEY: ${JSON.stringify(env.SUPABASE_KEY)},
  BUCKET: ${JSON.stringify(env.SUPABASE_BUCKET || 'productos')},
  WHATSAPP: ${JSON.stringify((env.WHATSAPP || '584120106247').replace(/\D/g, ''))}
};
`;
writeFileSync('js/config.js', out);
console.log('js/config.js generado.');
