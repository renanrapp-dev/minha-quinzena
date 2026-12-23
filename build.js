/* Monta o index.html publicado a partir das fontes da raiz do repositório.
   Uso: node build.js   (ou npm run build) */
const fs = require('fs');
const path = require('path');
const p = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const font = p('font.b64').trim();
const out = p('index.tpl.html')
  .replace('__FONT__', () => font)
  .replace('/*CSS*/', () => p('style.css'))
  .replace('/*CORE*/', () => p('core.js'))
  .replace('/*APP*/', () => p('app.js'));
fs.writeFileSync(path.join(__dirname, 'index.html'), out);
console.log('index.html gerado:', (Buffer.byteLength(out) / 1024).toFixed(0) + ' KB');
