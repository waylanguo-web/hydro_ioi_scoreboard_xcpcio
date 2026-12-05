import fs from 'fs';
import path from 'path';
import { patchBoardAssets } from './patch-board';

const dist = path.join(path.dirname(require.resolve('@xcpcio/board-app/package.json')), 'dist');
const target = path.join(__dirname, 'public/assets');
fs.mkdirSync(target, { recursive: true });
fs.cpSync(path.join(dist, 'assets'), target, { recursive: true });
fs.cpSync(path.join(dist, 'index.html'), path.join(target, 'board.html'));
fs.writeFileSync(path.join(target, 'package.json'), '{"type":"module"}\n', 'utf8');
patchBoardAssets(target);
console.log('Copied and patched board app to', target);
