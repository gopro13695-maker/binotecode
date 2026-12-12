import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';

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

function readZipEntries(filePath) {
  const zip = fs.readFileSync(filePath);
  const minOffset = Math.max(0, zip.length - 22 - 0xffff);
  let eocd = -1;
  for (let offset = zip.length - 22; offset >= minOffset; offset -= 1) {
    if (zip.readUInt32LE(offset) === 0x06054b50) { eocd = offset; break; }
  }
  if (eocd < 0) throw new Error('ZIP end-of-central-directory record not found: ' + filePath);

  const entriesCount = zip.readUInt16LE(eocd + 10);
  let cursor = zip.readUInt32LE(eocd + 16);
  const entries = [];
  for (let index = 0; index < entriesCount; index += 1) {
    if (zip.readUInt32LE(cursor) !== 0x02014b50) throw new Error('Invalid ZIP central-directory entry at ' + cursor);
    const method = zip.readUInt16LE(cursor + 10);
    const compressedSize = zip.readUInt32LE(cursor + 20);
    const uncompressedSize = zip.readUInt32LE(cursor + 24);
    const nameLength = zip.readUInt16LE(cursor + 28);
    const extraLength = zip.readUInt16LE(cursor + 30);
    const commentLength = zip.readUInt16LE(cursor + 32);
    const localOffset = zip.readUInt32LE(cursor + 42);
    const name = zip.toString('utf8', cursor + 46, cursor + 46 + nameLength);

    if (name && !name.endsWith('/')) {
      if (zip.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('Invalid ZIP local header for ' + name);
      const localNameLength = zip.readUInt16LE(localOffset + 26);
      const localExtraLength = zip.readUInt16LE(localOffset + 28);
      const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = zip.subarray(dataOffset, dataOffset + compressedSize);
      let content;
      if (method === 0) content = Buffer.from(compressed);
      else if (method === 8) content = inflateRawSync(compressed);
      else throw new Error('Unsupported ZIP compression method ' + method + ' for ' + name);
      if (content.length !== uncompressedSize) throw new Error('Unexpected uncompressed size for ' + name);
      entries.push({ name, content });
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

const iconSources = [
  ['search', 'Значок поиска.svg'],
  ['pin', 'Значок карты.svg'],
  ['phone', 'Значок телефона.svg'],
  ['compare', 'Значок сравнения.svg'],
  ['heart', 'Значок «Избранное».svg'],
  ['settings', 'Значок настроек.svg'],
  ['user', 'Значок профиля.svg'],
  ['cart', 'Значок корзины.svg'],
  ['menu', 'Значок меню.svg'],
  ['close', 'Значок закрытия.svg'],
  ['external', 'Значок перехода.svg'],
  ['trash', 'Значок удаления.svg'],
  ['battery', 'Значок аккумулятора.svg'],
  ['voltage', 'Значок напряжения.svg'],
  ['sort-alphabet', 'Значок сортировки по алфавиту.svg'],
  ['sort-popular', 'Значок сортировки по популярности.svg'],
];

const archiveEntries = readZipEntries(path.resolve('icons.zip'));
const svgEntries = archiveEntries.filter((entry) => entry.name.toLowerCase().endsWith('.svg'));
const originalIcons = {};
const missingIcons = [];
for (const [target, filename] of iconSources) {
  const normalizedFilename = filename.normalize('NFC');
  const match = svgEntries.find((entry) => path.posix.basename(entry.name).normalize('NFC') === normalizedFilename);
  if (!match) { missingIcons.push({ target, expected: filename }); continue; }
  const svg = match.content.toString('utf8')
    .replace(/^\uFEFF/, '')
    .replace(/^\s*<\?xml[^>]*\?>\s*/i, '')
    .replace(/^\s*<!DOCTYPE[^>]*>\s*/i, '')
    .replace(/\b(fill|stroke)=(["'])(?!none\2|currentColor\2)[^"']*\2/gi, '$1="currentColor"')
    .replace(/\bstyle=(["'])(.*?)\1/gi, (_all, quote, style) =>
      'style=' + quote + style
        .replace(/(fill|stroke)\s*:\s*(?!none\s*(?:;|$)|currentColor\s*(?:;|$))[^;]+/gi, '$1:currentColor')
        + quote
    );
  originalIcons[target] = svg;
  fs.writeFileSync(path.join(iconRoot, target + '.svg'), svg);
}
if (missingIcons.length) {
  throw new Error('Original Figma SVG icons are missing from icons.zip: ' + JSON.stringify(missingIcons) +
    '; archive SVGs: ' + svgEntries.map((entry) => entry.name).join(' | '));
}
fs.writeFileSync(path.resolve('src/generated-icons.ts'),
  '// Generated from icons.zip by scripts/prepare-assets.mjs. Do not edit by hand.\n' +
  'export const originalIcons: Partial<Record<string, string>> = ' + JSON.stringify(originalIcons, null, 2) + ';\n');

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
  icons: svgEntries.map((entry) => entry.name),
  generatedIcons: Object.keys(originalIcons),
  missingIcons,
  fonts: relative(fontRoot, fontFiles),
  stylesheets: relative(fontRoot, fontCssFiles),
  selectedStylesheet: sourceCss ? path.relative(fontRoot, sourceCss) : null,
}, null, 2));
console.log('Generated original Figma SVG icons: ' + Object.keys(originalIcons).join(', '));
