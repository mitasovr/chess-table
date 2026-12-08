import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, test } from 'node:test';
import { handleApi } from '../server/api.js';
import type { GameResponse, SeatResponse } from '../src/protocol.js';

const server = createServer((request, response) => {
  void handleApi(request, response, request.url ?? '/').catch(error => {
    response.destroy(error);
  });
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const address = server.address();
assert.ok(address && typeof address !== 'string');
const gamesUrl = 'http://127.0.0.1:' + address.port + '/api/games';

after(async () => {
  if (server.listening) {
    await new Promise<void>((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve()));
  }
});

async function createGame() {
  const response = await fetch(gamesUrl, { method: 'POST' });
  assert.equal(response.status, 201);
  return await response.json() as SeatResponse;
}

async function joinGame(id: string) {
  const response = await fetch(gamesUrl + '/' + id + '/join', { method: 'POST' });
  assert.equal(response.status, 201);
  return await response.json() as SeatResponse;
}

async function getGame(id: string) {
  const response = await fetch(gamesUrl + '/' + id);
  assert.equal(response.status, 200);
  const { game } = await response.json() as GameResponse;
  return game;
}

function postMove(id: string, token: string, version: number, from: string, to: string) {
  return fetch(gamesUrl + '/' + id + '/moves', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ version, from, to }),
  });
}

async function assertError(response: Response, status: number, code: string) {
  assert.equal(response.status, status);
  const body = await response.json();
  assert.equal(body.error.code, code);
}

test('creates and joins a game, plays through checkmate, and rejects further moves', async () => {
  const white = await createGame();
  const id = white.game.id;
  assert.equal(white.player.color, 'w');
  assert.equal(white.game.status, 'waiting');
  assert.equal(white.game.version, 0);
  await assertError(await postMove(id, white.player.token, 0, 'f2', 'f3'), 409, 'waiting');

  const black = await joinGame(id);
  assert.equal(black.player.color, 'b');
  assert.equal(black.game.status, 'active');
  assert.notEqual(white.player.token, black.player.token);
  assert.deepEqual(await getGame(id), black.game);
  await assertError(await fetch(gamesUrl + '/' + id + '/join', { method: 'POST' }), 409, 'seat_taken');

  const sequence = [
    { token: white.player.token, from: 'f2', to: 'f3', san: 'f3' },
    { token: black.player.token, from: 'e7', to: 'e5', san: 'e5' },
    { token: white.player.token, from: 'g2', to: 'g4', san: 'g4' },
    { token: black.player.token, from: 'd8', to: 'h4', san: 'Qh4#' },
  ];

  for (const [version, move] of sequence.entries()) {
    const response = await postMove(id, move.token, version, move.from, move.to);
    assert.equal(response.status, 201);
    const { game } = await response.json() as GameResponse;
    assert.equal(game.version, version + 1);
    assert.equal(game.moves.at(-1)?.san, move.san);
  }

  const finished = await getGame(id);
  assert.equal(finished.status, 'finished');
  assert.deepEqual(finished.result, { winner: 'b', reason: 'checkmate' });
  assert.equal(finished.check, true);
  await assertError(await postMove(id, white.player.token, 4, 'e2', 'e4'), 409, 'game_over');
  assert.deepEqual(await getGame(id), finished);
});

test('rejects invalid credentials, malformed, illegal and out-of-turn moves without changing state', async () => {
  const white = await createGame();
  const id = white.game.id;
  const black = await joinGame(id);
  const unrelated = await createGame();
  const initial = await getGame(id);

  for (const token of ['unknown', unrelated.player.token]) {
    const response = await postMove(id, token, 0, 'e2', 'e4');
    assert.equal(response.headers.get('www-authenticate'), 'Bearer');
    await assertError(response, 401, 'invalid_token');
  }

  await assertError(await postMove(id, white.player.token, 0, 'z2', 'e4'), 400, 'invalid_move_payload');
  await assertError(await postMove(id, white.player.token, 0, 'e2', 'e5'), 422, 'illegal_move');
  await assertError(await postMove(id, black.player.token, 0, 'e7', 'e5'), 409, 'out_of_turn');
  assert.deepEqual(await getGame(id), initial);
});

test('accepts only one concurrent move at a position version', async () => {
  const white = await createGame();
  const id = white.game.id;
  await joinGame(id);

  const replies = await Promise.all([
    postMove(id, white.player.token, 0, 'e2', 'e4'),
    postMove(id, white.player.token, 0, 'd2', 'd4'),
  ]);
  assert.deepEqual(replies.map(response => response.status).sort(), [201, 409]);
  const accepted = replies.find(response => response.status === 201)!;
  const rejected = replies.find(response => response.status === 409)!;
  await assertError(rejected, 409, 'stale_version');
  const { game } = await accepted.json() as GameResponse;
  assert.equal(game.version, 1);
  assert.equal(game.moves.length, 1);
  assert.equal(game.turn, 'b');
  assert.deepEqual(await getGame(id), game);
});
