import type { KeyboardEvent } from 'react';
import { Chess, type Color, type Move, type Square } from 'chess.js';

export const colorNames = { w: 'White', b: 'Black' };
export const pieceNames = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };
const symbols = { p: '♟', r: '♜', n: '♞', b: '♝', q: '♛', k: '♚' };

interface Props {
  game: Chess;
  flipped: boolean;
  finished: boolean;
  selected: Square | null;
  focusSquare: Square;
  legal: Move[];
  last: Move | undefined;
  onFocus: (square: Square) => void;
  onSelect: (square: Square) => void;
}

function Player({ color, active }: { color: Color; active: boolean }) {
  const name = colorNames[color];
  return <div className="player">
    <span className={'disc ' + name.toLowerCase()} />
    <span>{name}</span>
    {active && <span className="active-player">To move</span>}
  </div>;
}

const offsets: Record<string, readonly [number, number]> = {
  ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0],
};

export function Board({ game, flipped, finished, selected, focusSquare, legal, last, onFocus, onSelect }: Props) {
  const files = flipped ? 'hgfedcba' : 'abcdefgh';
  const ranks = flipped ? '12345678' : '87654321';
  const destinations = new Set(legal.map(move => move.to));
  const top = flipped ? 'w' : 'b';
  const bottom = flipped ? 'b' : 'w';
  const turn = game.turn();
  const check = game.isCheck();

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const offset = offsets[event.key];
    const current = (event.target as HTMLButtonElement).dataset.square;
    if (!offset || !current) return;
    event.preventDefault();
    const row = ranks.indexOf(current[1]) + offset[0];
    const column = files.indexOf(current[0]) + offset[1];
    if (row < 0 || row > 7 || column < 0 || column > 7) return;
    event.currentTarget.querySelector<HTMLButtonElement>('[data-square="' + files[column] + ranks[row] + '"]')?.focus();
  }

  return <section className="table" aria-label="Game board">
    <Player color={top} active={!finished && turn === top} />
    <div className="board" id="board" role="group" aria-label="Chessboard" onKeyDown={moveFocus}>
      {Array.from(ranks, (rank, row) => Array.from(files, (file, column) => {
        const square = (file + rank) as Square;
        const piece = game.get(square);
        const checked = piece?.type === 'k' && piece.color === turn && check;
        const destination = destinations.has(square);
        const classes = ['square'];
        if ((row + column) % 2) classes.push('dark');
        if (last?.from === square || last?.to === square) classes.push('last');
        if (selected === square) classes.push('selected');
        if (checked) classes.push('checked');
        const label = [square, piece ? colorNames[piece.color] + ' ' + pieceNames[piece.type] : 'empty'];
        if (checked) label.push('in check');
        if (destination) label.push('legal destination');
        if (finished) label.push('game over');

        return <button key={square} type="button" className={classes.join(' ')}
          data-square={square} data-legal={destination ? '' : undefined}
          data-occupied={piece ? '' : undefined} tabIndex={focusSquare === square ? 0 : -1}
          aria-label={label.join(', ')} aria-pressed={selected === square}
          onFocus={() => onFocus(square)} onClick={() => onSelect(square)}>
          {piece && <span aria-hidden="true" className={'piece ' + colorNames[piece.color].toLowerCase()}>
            {symbols[piece.type] + '\uFE0E'}
          </span>}
          {column === 0 && <span className="coord rank">{rank}</span>}
          {row === 7 && <span className="coord file">{file}</span>}
        </button>;
      }))}
    </div>
    <Player color={bottom} active={!finished && turn === bottom} />
  </section>;
}
