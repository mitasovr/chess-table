import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Chess, type Square } from 'chess.js';
import { Board, colorNames, pieceNames } from './Board';
import { useOnlineGame } from './useOnlineGame';
import type { MoveInput, Promotion } from './protocol';

const promotions: Promotion[] = ['q', 'r', 'b', 'n'];

function describe(game: Chess, waiting: boolean) {
  if (game.isCheckmate()) return [colorNames[game.turn() === 'w' ? 'b' : 'w'] + ' wins', 'Checkmate.'];
  if (game.isStalemate()) return ['Draw', 'Stalemate.'];
  if (game.isInsufficientMaterial()) return ['Draw', 'Insufficient material.'];
  if (game.isThreefoldRepetition()) return ['Draw', 'Threefold repetition.'];
  if (game.isDraw()) return ['Draw', 'Fifty-move rule.'];
  if (waiting) return ['Waiting for Black', 'Share the game ID with your opponent.'];
  return [colorNames[game.turn()] + ' to move', game.isCheck()
    ? 'The king is in check.'
    : 'Select a piece to see its legal moves.'];
}

export function App() {
  const online = useOnlineGame();
  const { room } = online;
  const [localMoves, setLocalMoves] = useState<MoveInput[]>([]);
  const [localFlipped, setLocalFlipped] = useState(false);
  const [onlineFlipped, setOnlineFlipped] = useState(false);
  const [selected, setSelected] = useState<Square | null>(null);
  const [focusSquare, setFocusSquare] = useState<Square>('e2');
  const [pendingPromotion, setPendingPromotion] = useState<MoveInput | null>(null);
  const promotionDialog = useRef<HTMLDialogElement>(null);
  const resetDialog = useRef<HTMLDialogElement>(null);
  const historyList = useRef<HTMLDivElement>(null);

  const moves = room?.game.moves ?? localMoves;
  const { game, history, finished } = useMemo(() => {
    const game = new Chess();
    const history = moves.map(move => game.move(move));
    return { game, history, finished: game.isGameOver() };
  }, [moves]);
  const flipped = room ? onlineFlipped : localFlipped;
  const waiting = room?.game.status === 'waiting';
  const canPlay = !finished && (!room || (!waiting && room.player.color === game.turn() && !online.sending));
  const legal = selected && canPlay ? game.moves({ square: selected, verbose: true }) : [];
  const [heading, detail] = describe(game, waiting);

  useEffect(() => {
    const list = historyList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [history]);

  function play(move: MoveInput) {
    setSelected(null);
    if (room) void online.submit(move);
    else setLocalMoves(previous => [...previous, move]);
  }

  function select(square: Square) {
    setFocusSquare(square);
    if (!canPlay) return;
    if (selected !== square) {
      const move = legal.find(candidate => candidate.to === square);
      if (move?.promotion) {
        setPendingPromotion({ from: move.from, to: move.to });
        if (promotionDialog.current) {
          promotionDialog.current.returnValue = '';
          promotionDialog.current.showModal();
        }
        return;
      }
      if (move) {
        play({ from: move.from, to: move.to });
        return;
      }
    }
    setSelected(square !== selected && game.get(square)?.color === game.turn() ? square : null);
  }

  function focusBoard(square: Square) {
    setFocusSquare(square);
    document.querySelector<HTMLButtonElement>('[data-square="' + square + '"]')?.focus({ preventScroll: true });
  }

  function undo() {
    const last = history.at(-1);
    if (!last || room) return;
    setLocalMoves(previous => previous.slice(0, -1));
    setSelected(null);
    if (history.length === 1) focusBoard(last.from);
  }

  async function enterOnline(gameId?: string) {
    const player = await online.connect(gameId);
    if (player) {
      setSelected(null);
      setOnlineFlipped(player.color === 'b');
      setFocusSquare(player.color === 'b' ? 'e7' : 'e2');
    }
  }

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void enterOnline(String(new FormData(event.currentTarget).get('gameId')));
  }

  return <>
    <header className="masthead">
      <div className="brand"><span aria-hidden="true">♞</span> Chess Table</div>
      <div className="mode">{room ? 'Online two-player' : 'Local two-player'}</div>
    </header>
    <main>
      <Board game={game} flipped={flipped} finished={finished} selected={selected}
        focusSquare={focusSquare} legal={legal} last={history.at(-1)} onFocus={setFocusSquare} onSelect={select} />
      <aside className="panel" aria-label="Game information">
        <div className="status">
          <p className="eyebrow">Game status</p>
          <h1 id="status" aria-live="polite">{heading}</h1>
          <p id="detail">{detail}</p>
        </div>
        <div className="scoresheet">
          <h2>Move history</h2>
          <div className="columns" aria-hidden="true"><span>#</span><span>White</span><span>Black</span></div>
          <div className="history" id="history" role="region" aria-label="Move history" tabIndex={0} ref={historyList}>
            {!history.length && <p>No moves yet.</p>}
            {Array.from({ length: Math.ceil(history.length / 2) }, (_, index) =>
              <div className="move-row" key={index}>
                <span className="move-number">{index + 1}</span>
                <span>{history[index * 2].san}</span>
                <span>{history[index * 2 + 1]?.san}</span>
              </div>)}
          </div>
        </div>
        <div className="actions">
          <button type="button" disabled={Boolean(room) || !history.length} onClick={undo}>Undo move</button>
          <button type="button" onClick={() => room ? setOnlineFlipped(!flipped) : setLocalFlipped(!flipped)}>Flip board</button>
          <button type="button" className="primary" disabled={Boolean(room)}
            onClick={() => {
              if ((history.length || selected) && resetDialog.current) {
                resetDialog.current.returnValue = '';
                resetDialog.current.showModal();
              }
            }}>New game</button>
        </div>
        <section className="api-panel" aria-labelledby="api-heading">
          <h2 id="api-heading">Play an online opponent</h2>
          {room ? <div id="api-room">
            <label htmlFor="api-room-id">Share this game ID</label>
            <input id="api-room-id" value={room.game.id} readOnly onFocus={event => event.currentTarget.select()} />
            <p id="api-seat">You play {colorNames[room.player.color]}.</p>
            <button type="button" disabled={online.sending} onClick={() => {
              online.leave();
              setSelected(null);
              setFocusSquare('e2');
            }}>Leave online game</button>
          </div> : <div id="api-start">
            <button type="button" disabled={online.connecting} onClick={() => void enterOnline()}>Create online game</button>
            <form onSubmit={join}>
              <label htmlFor="api-id">Game ID</label>
              <input id="api-id" name="gameId" required autoComplete="off" spellCheck={false} />
              <button type="submit" disabled={online.connecting}>Join as Black</button>
            </form>
          </div>}
          <p id="api-message" role="status" hidden={!online.message}>{online.message}</p>
        </section>
      </aside>
    </main>
    <dialog ref={promotionDialog} aria-labelledby="promotion-title" onClose={event => {
      const value = event.currentTarget.returnValue;
      const promotion = promotions.find(piece => piece === value);
      if (pendingPromotion && promotion) play({ ...pendingPromotion, promotion });
      setPendingPromotion(null);
      focusBoard(focusSquare);
    }}>
      <h2 id="promotion-title">Promote pawn</h2>
      <form method="dialog" id="promotion-options">
        {promotions.map(piece => <button key={piece} value={piece}>{pieceNames[piece]}</button>)}
      </form>
      <form method="dialog"><button value="cancel">Cancel</button></form>
    </dialog>
    <dialog ref={resetDialog} aria-labelledby="reset-title" onClose={event => {
      if (event.currentTarget.returnValue !== 'reset') return;
      setLocalMoves([]);
      setSelected(null);
      focusBoard('e2');
    }}>
      <h2 id="reset-title">Start a new game?</h2>
      <p>The current position and move history will be cleared.</p>
      <form method="dialog" className="dialog-actions">
        <button value="cancel" autoFocus>Cancel</button>
        <button value="reset" className="primary">New game</button>
      </form>
    </dialog>
  </>;
}
