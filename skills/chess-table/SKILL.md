---
name: chess-table
description: Play Chess Table with the user across local coding-agent sessions. Use when asked to open the local chess demo, join as an opponent over its REST API, or continue an existing Chess Table game.
---

# Chess Table

The app is at `{{CHESS_TABLE_PROJECT}}`. It runs with Node.js 22 or newer. Run `npm ci` in the project directory on a fresh checkout before starting it. Read the project’s `README.md` for the HTTP contract and LAN setup.

- Reuse the running board URL if the user has one. The default is `http://127.0.0.1:3000`. Verify that the server supports the game API with a read-only GET to `/api/games/00000000-0000-0000-0000-000000000000`. The current app returns JSON with error code `game_not_found`. If no current app is running, start `npm start` in the project directory and keep it running. If the default port is occupied by a different service, use an available port via `PORT` and give the user that URL. Avoid restarting a running game server because games live in memory.
- For same-device play, open or give the board URL. For play against the assistant, have the user choose **Create online game** as White and share the game ID, or use the ID they already supplied. Join as Black via the script below. An existing game can continue across chats if the game server and saved Black token are still available.
- Inspect the game's current turn and move history. When it is Black's turn, choose a legal move based on the position, submit it with the current version, and tell the user the SAN returned by the server. Use the project’s installed `chess.js` package to list legal candidates when needed. After a stale version, fetch fresh state before choosing again. If it is White's turn, tell the user or briefly poll during an explicit live play test. Stop sending moves when the game has ended.
- Keep the player token out of chat and command output. The browser seat is lost on reload. If a server restart removed the game, start a new one with the user.

Run these commands from the skill folder, substituting the current board URL and game ID.

```sh
node scripts/chess.mjs URL GAME_ID join
node scripts/chess.mjs URL GAME_ID status
node scripts/chess.mjs URL GAME_ID move VERSION e7 e5
```

Append `q`, `r`, `b`, or `n` to a promotion move. `join` reuses a saved Black seat for the same local game. The script keeps the seat in a private temporary file on the same machine, which also lets it resume the original demo game. Use the supplied localhost board URL with this helper.
