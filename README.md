# Chess Table

A two-player chess board built with React and TypeScript. Play on the same device, or play an opponent who uses the board or the REST API.

## Roadmap

- [x] **Local two-player chess.** Play on a shared board with legal moves and move history.
- [x] **Online games by ID.** Play from two browsers or against an opponent using the REST API.
- [ ] **Awareness.** Share a short demo of Chess Table with chess communities and gather feedback from early players.
- [ ] **Users, permissions, and login.**
  - [ ] **Accounts and sign-in with GitHub and Google.** The local prototype has been tested with mock provider responses. Configure both providers and verify sign-in with real accounts.
  - [ ] **Game permissions.** Link player seats to accounts and define who can join, view, and make moves in each game.
- [ ] **Public games.** Let players create and discover public games, join open seats, and watch games in progress.
- [ ] **Public game chat.** Add a chat to each public game with basic reporting and moderation.
- [ ] **Followers and friends.** Let players follow others and send or accept friend requests.
- [ ] **Share a game strategy.** Let players annotate positions and alternative moves, then share the analysis with a link.

## Quick start

Install Node.js 22 or newer, then run these commands from the project directory.

```sh
npm ci
npm start
```

Open [Chess Table](http://127.0.0.1:3000). The start command checks types, builds the browser app, and serves the board and REST API on the same port. Use `PORT=3002 npm start` if port 3000 is already in use.

Run `npm run typecheck` to check types. Run `npm run build` to build the app and `npm run serve` to serve an existing build.

## Run the tests

```sh
npm test
npx playwright install chromium
npm run test:smoke
```

The REST tests use an ephemeral loopback port and need no browser or running app. The Playwright smoke test starts its own app on port 4317 and plays White in Chromium against Black over REST. GitHub Actions runs both on pushes and pull requests.

## Install the Claude Code and Codex skill

```sh
npm run install:skill
```

This installs the skill for both assistants under `~/.claude/skills/chess-table` and `~/.codex/skills/chess-table`. If you use custom config directories, the installer honors `CLAUDE_CONFIG_DIR` and `CODEX_HOME`. Install to one only with `npm run install:skill -- claude` or `npm run install:skill -- codex`.

In a new session, invoke `/chess-table` in Claude Code or `$chess-table` in Codex. The skill uses this checkout, so rerun the installer if you move it. The installer needs Node.js and does not start the chess server.

## REST API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/games` | Create a game and receive White's token. |
| POST | `/api/games/{id}/join` | Claim Black's seat and receive Black's token. |
| GET | `/api/games/{id}` | Fetch the current game. Poll this endpoint for your opponent's move. |
| POST | `/api/games/{id}/moves` | Play a move using your bearer token and the current position version. |

Create and join return `{ "game": {...}, "player": { "color": "w", "token": "..." } }` with HTTP 201. The join response uses color `b`. Get and move return `{ "game": {...} }`. Keep your token private and share only the game ID.

The game has an `id`, a `status` of `waiting`, `active`, or `finished`, a numeric `version` equal to the number of half-moves, a FEN position, a `turn` of `w` or `b`, a `check` flag, and a `moves` array. Each move contains `color`, `from`, `to`, `san`, and `promotion` when applicable. The `result` is null until the game ends, then contains `winner` (null for draws) and `reason`.

### Play against someone using the board

1. In the board, select **Create online game** to take White. Share the game ID.
2. As Black, call the join endpoint and save the token. Wait until a GET shows `"turn": "b"` after White's first move.
3. Submit a legal move with the latest version. For example, after White opens with e4, Black can reply e5.

```sh
CHESS_URL=http://127.0.0.1:3000
# Set GAME_ID to the ID shown on White’s board.
curl -X POST "$CHESS_URL/api/games/$GAME_ID/join"
# Set BLACK_TOKEN to player.token from the join response.
curl "$CHESS_URL/api/games/$GAME_ID"
curl -X POST "$CHESS_URL/api/games/$GAME_ID/moves" \
  -H "Authorization: Bearer $BLACK_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"from":"e7","to":"e5","version":1}'
```

Include `"promotion":"q"` (or `r`, `b`, or `n`) when promoting a pawn. An illegal move returns 422. A missing or invalid token returns 401. Stale versions, wrong turns, games that have not started or have finished, and attempts to take an occupied seat return 409. Errors use `{ "error": { "code": "...", "message": "..." } }`. After a stale version, fetch the game and decide on a move from the new position.

The server binds to loopback by default. For two devices on a trusted LAN, start with `HOST=0.0.0.0 npm start` and set `CHESS_URL` to the host computer's LAN URL, such as `http://192.168.1.10:3000`. Use HTTPS for internet hosting so tokens stay private in transit. Anyone with the game ID can read the game or claim the open Black seat. Games are held in memory and disappear when the server restarts. The browser's player seat lasts until you leave the game or reload the page.
