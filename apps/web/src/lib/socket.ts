'use client';

import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api-client';

const SOCKET_BASE_URL = (
  process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000'
).replace(/\/$/, '');

let socketInstance: Socket | null = null;
let socketToken: string | null = null;

export function getEventsSocket(): Socket | null {
  if (typeof window === 'undefined') return null;

  const token = getAccessToken();
  if (!token) {
    disconnectEventsSocket();
    return null;
  }

  if (socketInstance && socketToken === token) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
  }

  socketToken = token;
  socketInstance = io(`${SOCKET_BASE_URL}/events`, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });

  return socketInstance;
}

export function disconnectEventsSocket(): void {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
    socketToken = null;
  }
}
