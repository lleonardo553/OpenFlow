import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const cssPath = path.join(distDir, 'assets', 'openflow.css');
const jsPath = path.join(distDir, 'assets', 'openflow.js');

if (!fs.existsSync(jsPath)) {
  console.error('Missing built JS bundle at:', jsPath);
  process.exit(1);
}

const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
// Escape </script> inside JS bundle so inline script tag never closes early
const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script/gi, '<\\/script');

const standaloneHtml = `<!doctype html>
<html lang="pt-BR" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>OpenFlow v1.0 — Editor de Vídeo Profissional para PC</title>
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%2300e5ff'/%3E%3Cstop offset='100%25' stop-color='%236366f1'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='64' height='64' rx='16' fill='%230b0c10'/%3E%3Cpath d='M16 20 L48 32 L16 44 Z' fill='url(%23g)'/%3E%3Crect x='14' y='48' width='36' height='4' rx='2' fill='%2300e5ff' opacity='0.8'/%3E%3C/svg%3E" />
    <style>${css}</style>
  </head>
  <body style="margin:0;background-color:#0b0c10;color:#f4f4f5;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;" class="bg-[#0b0c10] text-zinc-100 antialiased selection:bg-cyan-500/30 selection:text-cyan-200 overflow-hidden">
    <div id="root">
      <div style="height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:#0b0c10;color:#e4e4e7;">
        <div style="width:42px;height:42px;border-radius:12px;background:linear-gradient(135deg,#00e5ff,#6366f1);display:flex;align-items:center;justify-content:center;font-weight:900;color:#0b0c10;">OF</div>
        <div style="font-size:15px;font-weight:700;">Iniciando OpenFlow v1.0...</div>
      </div>
    </div>
    <script>${js}</script>
  </body>
</html>
`;

fs.writeFileSync(path.join(rootDir, 'index.html'), standaloneHtml, 'utf8');
fs.writeFileSync(path.join(distDir, 'index.html'), standaloneHtml, 'utf8');
// Remove dist/dev.html so dist only exposes index.html
const distDevHtml = path.join(distDir, 'dev.html');
if (fs.existsSync(distDevHtml)) {
  fs.unlinkSync(distDevHtml);
}

const kb = (Buffer.byteLength(standaloneHtml, 'utf8') / 1024).toFixed(1);
console.log(`✓ Standalone zero-install index.html generated (${kb} KB)`);
