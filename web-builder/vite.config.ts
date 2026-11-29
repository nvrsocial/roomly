import { defineConfig, loadEnv } from 'vite';
import { aiTools } from './server/tools';

// The AI key is read from Roomly/.env (one level up) and injected by the proxy
// on the server side, so it never reaches the browser. No VITE_ prefix on purpose.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', '');
  const aiBase = (env.AI_BASE_URL || '').replace(/\/$/, '');
  if (!aiBase || !env.AI_API_KEY) {
    console.warn('[web-builder] AI_BASE_URL / AI_API_KEY not found in Roomly/.env — AI will not work');
  }

  const aiProxy = {
    target: aiBase || 'http://localhost',
    changeOrigin: true,
    rewrite: (p: string) => p.replace(/^\/ai/, ''),
    headers: { Authorization: `Bearer ${env.AI_API_KEY ?? ''}` },
  };

  return {
    plugins: [aiTools()], // /tools/search, /tools/read, /tools/screenshot for the AI pipeline
    server: {
      port: 5173,
      proxy: {
        '/api': 'http://localhost:8080', // future Spring sitebuilder endpoints
        '/ai': aiProxy,
      },
    },
    preview: { port: 5173, proxy: { '/ai': aiProxy } },
  };
});
