import {createHash} from 'node:crypto';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import react from '@vitejs/plugin-react';
import {defineConfig, type Plugin} from 'vitest/config';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {version: string};
const BUILD = `v${pkg.version.split('.')[0]}`;

/** Puts the release number into the page and writes sw.js with the exact list of files of this build. */
function pwa(): Plugin {
    return {
        name: 'sclad-pwa',
        transformIndexHtml: html => html.replaceAll('%BUILD%', BUILD),
        generateBundle: {
            order: 'post',
            handler(_, bundle) {
                const built = Object.keys(bundle).filter(f => /\.(js|css)$/.test(f)).map(f => `/${f}`);
                const statics = ['icons', 'flags'].flatMap(d => readdirSync(resolve('public', d)).map(f => `/${d}/${f}`));
                const files = ['/', '/index.html', ...built, '/manifest.webmanifest', '/theme-init.js', ...statics];
                const worker = readFileSync('src/sw.template.js', 'utf8');
                const hash = createHash('sha256').update(files.join() + worker).digest('hex').slice(0, 8);
                this.emitFile({
                    type: 'asset', fileName: 'sw.js',
                    source: worker.replace('__VERSION__', `${BUILD}-${hash}`).replace("'__FILES__'", files.map(f => `'${f}'`).join(', '))
                });
            }
        }
    };
}

// The build goes straight into the Spring Boot project next door: one address, one release, no CORS.
const backend = resolve('../ashdod-bonded/src/main/resources/static');
const api = process.env.API_URL ?? 'http://localhost:8082';

export default defineConfig({
    plugins: [react(), pwa()],
    build: {outDir: process.env.OUT_DIR ?? (existsSync(resolve('../ashdod-bonded/pom.xml')) ? backend : 'dist'), emptyOutDir: true},
    server: {port: 5174, strictPort: true, proxy: {'/api': api}},
    test: {environment: 'jsdom', setupFiles: 'src/test-setup.ts', restoreMocks: true}
});
