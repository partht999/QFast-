'use client';

import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { getApiUrl } from './api';
import { accessToken } from './session';

type StaffEvent = 'order:new' | 'order:updated' | 'table:updated' | 'inventory:updated' | 'queue:updated';

/**
 * Subscribe to a business's staff events. Events only say "something changed";
 * `onChange` should refetch. While the socket is disconnected, `onChange` also
 * runs every `fallbackMs` so screens never go stale.
 */
export function useBusinessEvents(
  businessId: string | undefined,
  events: StaffEvent[],
  onChange: (event: StaffEvent) => void,
  fallbackMs = 15000,
) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onChange);
  handler.current = onChange;
  const eventKey = events.join(',');

  useEffect(() => {
    if (!businessId) return;
    let socket: Socket | null = null;
    let live = false;
    const join = () => {
      socket?.emit('join:business', { businessId }, (ack: { status?: string }) => {
        live = ack?.status === 'joined';
        setConnected(live);
      });
    };
    socket = io(getApiUrl(), {
      transports: ['websocket', 'polling'],
      auth: (cb) => cb({ token: accessToken() || '' }),
      reconnectionDelayMax: 10000,
    });
    socket.on('connect', join);
    socket.on('disconnect', () => {
      live = false;
      setConnected(false);
    });
    const names = eventKey.split(',') as StaffEvent[];
    for (const name of names) socket.on(name, () => handler.current(name));

    const timer = window.setInterval(() => {
      if (!live) handler.current('order:updated');
    }, fallbackMs);
    return () => {
      window.clearInterval(timer);
      socket?.disconnect();
    };
  }, [businessId, eventKey, fallbackMs]);

  return connected;
}
