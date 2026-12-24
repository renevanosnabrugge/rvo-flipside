import { spawn } from 'node:child_process';
import { createApp } from './src/app.js';

const port = Number(process.env.PORT) || 3000;
const url = `http://localhost:${port}`;
const shouldOpen = !process.argv.includes('--no-open');

function openBrowser() {
  if (!shouldOpen) return;
  const [command, args] = process.platform === 'win32'
    ? ['cmd', ['/c', 'start', '', url]]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
}

createApp().listen(port, '127.0.0.1', (error) => {
  if (error) {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`Poort ${port} is al in gebruik. Draait FlipSide al? Open ${url}`);
    openBrowser();
    process.exitCode = 1;
    return;
  }
  console.log(`FlipSide draait op ${url} (stoppen met Ctrl+C)`);
  openBrowser();
});
