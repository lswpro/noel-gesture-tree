'use strict';

// Combine the editable files without a bundler. Avoid replacement-string
// interpolation so that $&, $1 and similar text survive in embedded source.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'interactive_christmas_tree.html');

function read(file) {
  return fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n?/g, '\n');
}

function bundle() {
  let page = read('index.html');
  const sheets = [
    ['<link rel="stylesheet" href="src/style.css">', 'style', 'src/style.css'],
    ['<script src="src/app.js"></script>', 'script', 'src/app.js']
  ];
  for (const [marker, tag, file] of sheets) {
    if (page.split(marker).length !== 2) {
      throw Error('Expected exactly one reference in index.html to ' + file);
    }
    const source = read(file);
    if (source.toLowerCase().includes('</' + tag)) {
      throw Error('Unexpected closing tag in ' + file);
    }
    const end = tag === 'script' ? '\n' : '';
    page = page.replace(marker, () => '<' + tag + '>\n' + source + end + '</' + tag + '>');
  }
  return page;
}

if (require.main === module) {
  const html = bundle();
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== html) {
      console.error('单文件版与源码不同步，请运行 npm run build。');
      process.exitCode = 1;
    } else {
      console.log('单文件版与源码一致。');
    }
  } else {
    fs.writeFileSync(output, html);
    console.log('已生成 ' + path.basename(output));
  }
}
module.exports = { bundle };
