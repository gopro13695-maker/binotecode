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

const iconFiles = walk(iconRoot).filter((file) => file.toLowerCase().endsWith('.svg'));
const iconTargets = [
  ['search', ['значок поиска']],
  ['pin', ['значок карты']],
  ['phone', ['значок телефона']],
  ['compare', ['значок сравнения']],
  ['heart', ['значок избранного']],
  ['settings', ['значок настроек']],
  ['user', ['значок профиля']],
  ['cart', ['значок корзины']],
  ['menu', ['значок меню']],
  ['close', ['значок закрытия']],
  ['external', ['значок перехода']],
  ['trash', ['значок удаления']],
  ['battery', ['значок аккумулятора']],
  ['voltage', ['значок напряжения']],
  ['sort-alphabet', ['значок сортировки по алфавиту']],
  ['sort-popular', ['значок сортировки по популярности']],
];

const normalize = (value) => path.basename(value).toLocaleLowerCase('ru').replace(/\\s+/g, ' ');
const missing = [];
for (const [target, candidates] of iconTargets) {
  const match = iconFiles.find((file) => candidates.some((candidate) => normalize(file).includes(candidate)));
  if (!match) {
    missing.push(target);
    continue;
  }
  fs.copyFileSync(match, path.join(iconRoot, target + '.svg'));
}
if (missing.length) {
  throw new Error('Missing original Figma SVG icons: ' + missing.join(', ') +
    '. Archive contains: ' + iconFiles.map((file) => path.relative(iconRoot, file)).join(', '));
}

const fontFiles = walk(fontRoot).filter((file) => /\\.(woff2?|ttf|otf)$/i.test(file));
const fontCssFiles = walk(fontRoot).filter((file) => /\\.css$/i.test(file));
const mabryCss = fontCssFiles.find((file) => /mabry/i.test(fs.readFileSync(file, 'utf8')) && /@font-face/i.test(fs.readFileSync(file, 'utf8')));
let css = '';
if (mabryCss) {
  css = fs.readFileSync(mabryCss, 'utf8').replace(/url\\((['"]?)([^)'"]+)\\1\\)/g, (_match, quote, source) => {
    if (/^(data:|https?:|\/)/i.test(source)) return 'url(' + source + ')';
    const resolved = path.resolve(path.dirname(mabryCss), source.split('?')[0]);
    const publicPath = '/assets/fonts/' + path.relative(fontRoot, resolved).split(path.sep).map(encodeURIComponent).join('/');
    return 'url("' + publicPath + '")';
  });
} else {
  const weights = [
    ['Regular', 400], ['Book', 400], ['Medium', 500], ['Bold', 700], ['ExtraBold', 800], ['Black', 900],
  ];
  const faces = [];
  for (const [label, weight] of weights) {
    const file = fontFiles.find((candidate) => {
      const base = path.basename(candidate).toLowerCase().replace(/[ _-]/g, '');
      const token = label.toLowerCase().replace(/[ _-]/g, '');
      return base.includes('mabry') && base.includes(token);
    });
    if (file) {
      const publicPath = '/assets/fonts/' + path.relative(fontRoot, file).split(path.sep).map(encodeURIComponent).join('/');
      faces.push("@font-face{font-family:'Mabry Pro';font-style:normal;font-weight:" + weight + ";font-display:swap;src:url('" + publicPath + "') format('" + (file.toLowerCase().endsWith('.woff2') ? 'woff2' : file.toLowerCase().endsWith('.woff') ? 'woff' : 'truetype') + "')}");
    }
  }
  if (!faces.length) {
    throw new Error('No Mabry Pro stylesheet or recognizable font files found. Fonts: ' +
      fontFiles.map((file) => path.relative(fontRoot, file)).join(', '));
  }
  css = faces.join('\\n');
}
fs.writeFileSync(path.join(fontRoot, 'stylesheet.css'), css + '\\n');

console.log('Prepared ' + iconTargets.length + ' original SVG icons and Mabry Pro font stylesheet.');
console.log('Font files: ' + fontFiles.map((file) => path.relative(fontRoot, file)).join(', '));
console.log('Font CSS source: ' + (mabryCss ? path.relative(fontRoot, mabryCss) : 'generated from original font files'));
