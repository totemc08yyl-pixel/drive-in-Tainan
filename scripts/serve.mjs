// 本機預覽用的靜態伺服器，只接受這台電腦連線。加 --open 會順便打開瀏覽器。
import { exec } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.env.PORT) || 5173;
const URL_ = `http://localhost:${PORT}`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const open = () => { if (process.argv.includes('--open') && process.platform === 'win32') exec(`start "" "${URL_}"`); };

createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = resolve(ROOT, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
    if (!file.startsWith(ROOT + sep) || !(await stat(file)).isFile()) throw new Error('not found');
    // 不快取，改完補正檔重新整理就看得到
    res.writeHead(200, { 'Content-Type': `${TYPES[extname(file)] ?? 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('找不到檔案');
  }
}).on('error', (err) => {
  if (err.code !== 'EADDRINUSE') throw err;
  console.log(`${URL_} 已經有伺服器在執行，直接打開就能玩。`);
  open();
}).listen(PORT, '127.0.0.1', () => {
  console.log(`遊戲網址：${URL_}\n玩的時候請讓這個視窗開著，關掉視窗遊戲就會停止。`);
  open();
});
