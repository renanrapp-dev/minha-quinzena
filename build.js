const fs = require('fs');
const p = f => fs.readFileSync(__dirname + '/' + f, 'utf8');
const font = fs.readFileSync(__dirname + '/node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2').toString('base64');
let out = p('src/index.tpl.html')
  .replace('__FONT__', () => font)
  .replace('/*CSS*/', () => p('src/style.css'))
  .replace('/*CORE*/', () => p('src/core.js'))
  .replace('/*APP*/', () => p('src/app.js'));
fs.mkdirSync(__dirname + '/dist', { recursive: true });
fs.writeFileSync(__dirname + '/dist/Diarias.html', out);
console.log('ok', (out.length / 1024).toFixed(0) + ' KB');
