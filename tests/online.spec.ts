import { expect, test } from '@playwright/test';
import type { GameResponse, SeatResponse } from '../src/protocol.js';

test('White plays in the browser and Black replies over REST', async ({ page, request }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Create online game' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting for Black' })).toBeVisible();

  const gameId = await page.getByLabel('Share this game ID').inputValue();
  const path = '/api/games/' + gameId;
  const joining = await request.post(path + '/join');
  expect(joining.status()).toBe(201);
  const { player } = await joining.json() as SeatResponse;
  expect(player.color).toBe('b');

  await expect(page.getByRole('heading', { name: 'White to move' })).toBeVisible();
  await page.getByRole('button', { name: 'e2, White pawn', exact: true }).click();
  await page.getByRole('button', { name: 'e4, empty, legal destination', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Black to move' })).toBeVisible();

  const snapshot = await request.get(path);
  expect(snapshot.status()).toBe(200);
  const { game } = await snapshot.json() as GameResponse;
  expect(game.moves).toMatchObject([{ color: 'w', from: 'e2', to: 'e4', san: 'e4' }]);

  const reply = await request.post(path + '/moves', {
    headers: { Authorization: 'Bearer ' + player.token },
    data: { version: game.version, from: 'e7', to: 'e5' },
  });
  expect(reply.status()).toBe(201);
  await expect(page.getByRole('heading', { name: 'White to move' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'e5, Black pawn', exact: true })).toBeVisible();
  const history = page.getByRole('region', { name: 'Move history' });
  await expect(history.getByText('e4', { exact: true })).toBeVisible();
  await expect(history.getByText('e5', { exact: true })).toBeVisible();
});
