import { randomUUID, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Chess, type Color, type Square } from 'chess.js';
import { gameIdPattern, type FinishReason, type GameSnapshot, type PlayedMove, type Promotion } from '../src/protocol.js';

interface Room {
  id: string;
  chess: Chess;
  moves: PlayedMove[];
  tokens: Partial<Record<Color, string>>;
}

const games = new Map<string, Room>();
const gameLimit = 1000;

function send(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  }).end(JSON.stringify(value));
}

function fail(response: ServerResponse, status: number, code: string, message: string) {
  send(response, status, { error: { code, message } });
}

function snapshot(room: Room): GameSnapshot {
  const { chess, moves, tokens, id } = room;
  const isMate = chess.isCheckmate();
  const result: GameSnapshot['result'] = isMate
    ? { winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' }
    : chess.isDraw()
      ? { winner: null, reason: drawReason(chess) }
      : null;

  return {
    id,
    status: result ? 'finished' : tokens.b ? 'active' : 'waiting',
    version: moves.length,
    fen: chess.fen(),
    turn: chess.turn(),
    check: chess.isCheck(),
    result,
    moves,
  };
}

function drawReason(chess: Chess): FinishReason {
  if (chess.isStalemate()) return 'stalemate';
  if (chess.isInsufficientMaterial()) return 'insufficient_material';
  if (chess.isThreefoldRepetition()) return 'threefold_repetition';
  return 'fifty_move_rule';
}

function assignSeat(response: ServerResponse, room: Room, color: Color) {
  const token = randomBytes(32).toString('base64url');
  room.tokens[color] = token;
  send(response, 201, { game: snapshot(room), player: { color, token } });
}

interface MovePayload {
  from?: unknown;
  to?: unknown;
  version?: unknown;
  promotion?: unknown;
}

const square = /^[a-h][1-8]$/;
function isSquare(value: unknown): value is Square {
  return typeof value === 'string' && square.test(value);
}

function isPromotion(value: unknown): value is Promotion {
  return value === 'q' || value === 'r' || value === 'b' || value === 'n';
}

async function readMove(request: IncomingMessage): Promise<{ move?: MovePayload; tooLarge?: boolean }> {
  const chunks: Buffer[] = [];
  let size = 0;
  let tooLarge = false;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4096) tooLarge = true;
    if (!tooLarge) chunks.push(chunk);
  }
  if (tooLarge) return { tooLarge };
  try {
    const move: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return typeof move === 'object' && move !== null ? { move } : {};
  } catch {
    return {};
  }
}

export async function handleApi(request: IncomingMessage, response: ServerResponse, path: string) {
  const route = /^\/api\/games(?:\/([\da-f-]{36})(?:\/(join|moves))?)?$/.exec(path);
  if (!route) return fail(response, 404, 'not_found', 'Endpoint not found.');
  const [, id, action] = route;
  if (id && !gameIdPattern.test(id)) return fail(response, 404, 'not_found', 'Endpoint not found.');
  const method = id && !action ? 'GET' : 'POST';
  if (request.method !== method) {
    response.setHeader('Allow', method);
    return fail(response, 405, 'method_not_allowed', 'Use ' + method + ' for this endpoint.');
  }

  if (!id) {
    if (games.size >= gameLimit) return fail(response, 503, 'capacity', 'Game capacity reached.');
    const room: Room = { id: randomUUID(), chess: new Chess(), moves: [], tokens: {} };
    games.set(room.id, room);
    return assignSeat(response, room, 'w');
  }

  const room = games.get(id);
  if (!room) return fail(response, 404, 'game_not_found', 'Game not found.');
  if (!action) return send(response, 200, { game: snapshot(room) });
  if (action === 'join') {
    if (room.tokens.b) return fail(response, 409, 'seat_taken', 'Black is already assigned.');
    return assignSeat(response, room, 'b');
  }

  const authorization = request.headers.authorization;
  const color = (['w', 'b'] as const).find(side => room.tokens[side] && authorization === 'Bearer ' + room.tokens[side]);
  if (!color) {
    response.setHeader('WWW-Authenticate', 'Bearer');
    return fail(response, 401, 'invalid_token', 'A player token for this game is required.');
  }

  const { move, tooLarge } = await readMove(request);
  if (tooLarge) return fail(response, 413, 'body_too_large', 'Move payload exceeds 4096 bytes.');
  if (!move || !isSquare(move.from) || !isSquare(move.to) ||
      typeof move.version !== 'number' || !Number.isSafeInteger(move.version) || move.version < 0 ||
      (move.promotion !== undefined && !isPromotion(move.promotion))) {
    return fail(response, 400, 'invalid_move_payload', 'Provide from, to, version, and promotion when needed.');
  }

  const { chess, moves, tokens } = room;
  if (!tokens.b) return fail(response, 409, 'waiting', 'Black must join before play begins.');
  if (move.version !== moves.length) return fail(response, 409, 'stale_version', 'Fetch the latest game before retrying.');
  if (chess.isGameOver()) return fail(response, 409, 'game_over', 'This game has ended.');
  if (chess.turn() !== color) return fail(response, 409, 'out_of_turn', 'It is the other player’s turn.');

  const legal = chess.moves({ square: move.from, verbose: true }).find(candidate =>
    candidate.to === move.to && candidate.promotion === move.promotion);
  if (!legal) return fail(response, 422, 'illegal_move', 'That move is illegal in the current position.');
  const played = chess.move(legal);
  const { from, to, san } = played;
  moves.push({ color, from, to, promotion: isPromotion(played.promotion) ? played.promotion : undefined, san });
  return send(response, 201, { game: snapshot(room) });
}
