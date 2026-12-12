import fs from 'node:fs';
import path from 'node:path';

const fontRoot = path.resolve('public/assets/fonts');
const iconRoot = path.resolve('public/assets/icons');

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}
const relative = (root, files) => files.map((file) => path.relative(root, file).split(path.sep).join('/'));
const iconFiles = walk(iconRoot).filter((file) => file.toLowerCase().endsWith('.svg'));
const iconTargets = [
  ['search', 'значок поиска'], ['pin', 'значок карты'], ['phone', 'значок телефона'],
  ['compare', 'значок сравнения'], ['heart', 'значок избранного'], ['settings', 'значок настроек'],
  ['user', 'значок профиля'], ['cart', 'значок корзины'], ['menu', 'значок меню'],
  ['close', 'значок закрытия'], ['external', 'значок перехода'], ['trash', 'значок удаления'],
  ['battery', 'значок аккумулятора'], ['voltage', 'значок напряжения'],
  ['sort-alphabet', 'значок сортировки по алфавиту'], ['sort-popular', 'значок сортировки по популярности'],
];
const normalize = (value) => path.basename(value).toLocaleLowerCase('ru').replace(/\s+/g, ' ');
const missing = [];
for (const [target, candidate] of iconTargets) {
  const match = iconFiles.find((file) => normalize(file).includes(candidate));
  if (!match) { missing.push(target); continue; }
  fs.copyFileSync(match, path.join(iconRoot, target + '.svg'));
}

const fontFiles = walk(fontRoot).filter((file) => /\.(woff2?|ttf|otf)$/i.test(file));
const fontCssFiles = walk(fontRoot).filter((file) => /\.css$/i.test(file));
const sourceCss = fontCssFiles.find((file) => /@font-face/i.test(fs.readFileSync(file, 'utf8')));
let css = '';
if (sourceCss) {
  css = fs.readFileSync(sourceCss, 'utf8').replace(/url\((['"]?)([^)'"]+)\1\)/g, (_match, _quote, source) => {
    if (/^(data:|https?:|\/)/i.test(source)) return 'url(' + source + ')';
    const resolved = path.resolve(path.dirname(sourceCss), source.split('?')[0]);
    const publicPath = '/assets/fonts/' + path.relative(fontRoot, resolved).split(path.sep).map(encodeURIComponent).join('/');
    return 'url("' + publicPath + '")';
  });
} else {
  const weights = [['regular',400],['book',400],['medium',500],['bold',700],['extrabold',800],['black',900]];
  const faces = [];
  for (const [label, weight] of weights) {
    const file = fontFiles.find((candidate) => {
      const base = path.basename(candidate).toLowerCase().replace(/[ _-]/g, '');
      return base.includes('mabry') && base.includes(label);
    });
    if (!file) continue;
    const publicPath = '/assets/fonts/' + path.relative(fontRoot, file).split(path.sep).map(encodeURIComponent).join('/');
    const format = file.toLowerCase().endsWith('.woff2') ? 'woff2' : file.toLowerCase().endsWith('.woff') ? 'woff' : 'truetype';
    faces.push("@font-face{font-family:'Mabry Pro';font-style:normal;font-weight:" + weight + ";font-display:swap;src:url('" + publicPath + "') format('" + format + "')}");
  }
  css = faces.join('\n');
}
fs.writeFileSync(path.join(fontRoot, 'stylesheet.css'), css + '\n');
fs.writeFileSync(path.resolve('public/assets/asset-debug.json'), JSON.stringify({
  icons: relative(iconRoot, iconFiles), missingIcons: missing,
  fonts: relative(fontRoot, fontFiles), stylesheets: relative(fontRoot, fontCssFiles),
  selectedStylesheet: sourceCss ? path.relative(fontRoot, sourceCss) : null,
}, null, 2));
console.log('Asset preparation complete; missing icons: ' + missing.join(', '));
