import { useEffect, useState } from 'react';
import { gameIdPattern, type GameResponse, type MoveInput, type SeatResponse } from './protocol';

async function requestGame<Response>(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch('/api/games' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error.message);
  return data;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unable to reach the game server.';
}

export function useOnlineGame() {
  const [room, setRoom] = useState<SeatResponse | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const id = room?.game.id;
  const finished = room?.game.status === 'finished';

  function update(data: GameResponse) {
    setRoom(current => {
      if (!current || data.game.id !== current.game.id || data.game.version < current.game.version) {
        return current;
      }
      if (data.game.version === current.game.version && data.game.status === current.game.status) {
        return current;
      }
      return { ...current, game: data.game };
    });
  }

  useEffect(() => {
    if (!id || finished) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    let previousError: string | undefined;
    const controller = new AbortController();

    async function poll() {
      try {
        const data = await requestGame<GameResponse>('/' + id, { signal: controller.signal });
        if (!active) return;
        update(data);
        const resolvedError = previousError;
        if (resolvedError) setMessage(current => current === resolvedError ? '' : current);
        previousError = undefined;
      } catch (error) {
        if (!active) return;
        previousError = errorMessage(error);
        setMessage(previousError);
      }
      timeout = setTimeout(poll, 1200);
    }

    timeout = setTimeout(poll, 1200);
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [id, finished]);

  async function connect(gameId?: string) {
    if (room || connecting) return null;
    const normalized = gameId?.trim().toLowerCase();
    if (gameId !== undefined && !gameIdPattern.test(normalized ?? '')) {
      setMessage('Enter the game ID shared by White.');
      return null;
    }
    setMessage('');
    setConnecting(true);
    try {
      const data = await requestGame<SeatResponse>(normalized ? '/' + normalized + '/join' : '', { method: 'POST' });
      setRoom(data);
      return data.player;
    } catch (error) {
      setMessage(errorMessage(error));
      return null;
    } finally {
      setConnecting(false);
    }
  }

  async function submit(move: MoveInput) {
    if (!room || sending) return;
    setSending(true);
    setMessage('');
    try {
      const data = await requestGame<GameResponse>('/' + room.game.id + '/moves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + room.player.token },
        body: JSON.stringify({ ...move, version: room.game.version }),
      });
      update(data);
    } catch (error) {
      setMessage(errorMessage(error));
    } finally {
      setSending(false);
    }
  }

  function leave() {
    setRoom(null);
    setMessage('');
  }

  return { room, connecting, sending, message, connect, submit, leave };
}
