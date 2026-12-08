import type { Color, Square } from 'chess.js';

export type Promotion = 'q' | 'r' | 'b' | 'n';

export interface MoveInput {
  from: Square;
  to: Square;
  promotion?: Promotion;
}

export interface PlayedMove extends MoveInput {
  color: Color;
  san: string;
}

export type FinishReason =
  'checkmate' | 'stalemate' | 'insufficient_material' | 'threefold_repetition' | 'fifty_move_rule';

export interface GameSnapshot {
  id: string;
  status: 'waiting' | 'active' | 'finished';
  version: number;
  fen: string;
  turn: Color;
  check: boolean;
  result: { winner: Color | null; reason: FinishReason } | null;
  moves: PlayedMove[];
}

export interface PlayerSeat {
  color: Color;
  token: string;
}

export type SeatResponse = { game: GameSnapshot; player: PlayerSeat };
export type GameResponse = { game: GameSnapshot };

export const gameIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
