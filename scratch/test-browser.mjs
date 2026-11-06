import { spawn } from 'child_process';
import http from 'http';

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = 'C:\\Users\\nguye\\AppData\\Local\\Temp\\chrome_headless_test';

console.log('Spawning Chrome...');
const proc = spawn(chromePath, [
  '--headless=new',
  '--remote-debugging-port=9222',
  `--user-data-dir=${userDataDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  'http://localhost:3000',
], { stdio: 'pipe' });

proc.stderr.on('data', (d) => console.log('[Chrome STDERR]', d.toString()));
proc.on('exit', (code) => console.log('[Chrome EXIT]', code));

setTimeout(async () => {
  try {
    const res = await fetch('http://127.0.0.1:9222/json/version');
    const data = await res.json();
    console.log('[CDP VERSION OK]', data);
  } catch (err) {
    console.error('[CDP ERROR]', err.message);
  } finally {
    proc.kill();
  }
}, 3000);

