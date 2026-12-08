import { readFile, writeFile } from 'node:fs/promises';

const [base, id, action, version, from, to, promotion] = process.argv.slice(2);

async function main() {
  const url = new URL(base);
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
      url.username || url.password || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id ?? '') ||
      !['status', 'join', 'move'].includes(action)) {
    throw new Error('Usage: chess.mjs LOCAL_BOARD_URL GAME_ID status|join|move [VERSION FROM TO [PROMOTION]]');
  }

  const endpoint = new URL('/api/games/' + id, url);
  const seatFile = '/tmp/chess-black-' + id + '.json';
  if (action === 'status') return request(endpoint);
  let player;
  try {
    player = JSON.parse(await readFile(seatFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  if (action === 'join') {
    if (player) return request(endpoint);
    const joined = await request(endpoint + '/join', { method: 'POST' });
    await writeFile(seatFile, JSON.stringify(joined.player), { mode: 0o600, flag: 'wx' });
    return { game: joined.game };
  }

  if (!player) throw new Error('Join this game before submitting a Black move.');
  if (!/^\d+$/.test(version ?? '')) throw new Error('Provide the current game version.');
  return request(endpoint + '/moves', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + player.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: Number(version), from, to, promotion }),
  });
}

async function request(endpoint, options) {
  const response = await fetch(endpoint, { ...options, redirect: 'error', signal: AbortSignal.timeout(5000) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error.code + ': ' + result.error.message);
  return result;
}

try {
  const { game } = await main();
  console.log(JSON.stringify(game));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
