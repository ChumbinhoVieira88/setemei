/**
 * Gera a versão web em dist/, pronta para qualquer alojamento estático.
 * O Expo escreve caminhos absolutos ("/_expo/…"); passam a relativos para o
 * mesmo dist/ funcionar na raiz de um domínio ou num subcaminho (GitHub Pages).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

execFileSync('npx', ['expo', 'export', '--platform', 'web', '--clear'], { stdio: 'inherit', shell: process.platform === 'win32' });

const file = 'dist/index.html';
const html = readFileSync(file, 'utf8').replace(/(src|href)="\/(?!\/)/g, '$1="./');
if (!html.includes('src="./_expo/')) throw new Error('index.html inesperado: não encontrei o script da app.');
writeFileSync(file, html);
// Sem isto, o GitHub Pages ignora pastas começadas por "_".
writeFileSync('dist/.nojekyll', '');
console.log('Pronto: dist/');
