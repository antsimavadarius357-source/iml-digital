import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Plugin d'intégration CSS critique : supprime la requête CSS bloquante sur le chemin critique */
function inlineCssPlugin(): Plugin {
  return {
    name: 'inline-critical-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset') return;

      let html = typeof htmlAsset.source === 'string'
        ? htmlAsset.source
        : new TextDecoder().decode(htmlAsset.source);

      const cssFilesToRemove: string[] = [];

      for (const [fileName, asset] of Object.entries(bundle)) {
        if (asset.type === 'asset' && fileName.endsWith('.css')) {
          const cssContent = typeof asset.source === 'string'
            ? asset.source
            : new TextDecoder().decode(asset.source);

          const escapedPath = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkRegex = new RegExp(
            `<link\\s+[^>]*rel=["']stylesheet["'][^>]*href=["']/?${escapedPath}["'][^>]*>`,
            'i'
          );
          const altLinkRegex = new RegExp(
            `<link\\s+[^>]*href=["']/?${escapedPath}["'][^>]*rel=["']stylesheet["'][^>]*>`,
            'i'
          );

          if (linkRegex.test(html) || altLinkRegex.test(html)) {
            html = html
              .replace(linkRegex, `<style>${cssContent}</style>`)
              .replace(altLinkRegex, `<style>${cssContent}</style>`);
            cssFilesToRemove.push(fileName);
          }
        }
      }

      for (const fileName of cssFilesToRemove) {
        delete bundle[fileName];
      }

      htmlAsset.source = html;
    },
  };
}

// Le proxy connecte directement l'interface à la base de données unique en ligne (Render) pour éviter toute désynchronisation entre onglets locaux et Vercel.
export default defineConfig({
  plugins: [react(), tailwindcss(), inlineCssPlugin()],
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) {
              return 'vendor-react';
            }
            if (id.includes('@tanstack/react-query')) {
              return 'vendor-query';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('html2canvas') || id.includes('dompurify')) {
              return 'vendor-export';
            }
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'https://iml-digital.onrender.com',
        changeOrigin: true,
        secure: true,
      },
    },
  },
});
