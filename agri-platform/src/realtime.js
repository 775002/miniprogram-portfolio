'use strict';

const { WebSocketServer } = require('ws');
const { getSessionFromRequest } = require('./auth');

let wss = null;

function attach(server) {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket, req) => {
    const session = getSessionFromRequest(req);
    if (!session) {
      socket.close(1008, 'unauthorized');
      return;
    }
    socket.userId = session.userId;
    socket.role = session.role;
    socket.isAlive = true;
    socket.on('pong', () => { socket.isAlive = true; });
    socket.on('message', (raw) => {
      // 前端仅订阅；保留心跳消息通道
      try {
        const msg = JSON.parse(String(raw));
        if (msg && msg.type === 'ping') socket.send(JSON.stringify({ type: 'pong', data: { t: Date.now() } }));
      } catch { /* 忽略非 JSON 消息 */ }
    });
    socket.send(JSON.stringify({ type: 'connected', data: { clients: clientCount(), userId: session.userId, role: session.role } }));
  });

  const timer = setInterval(() => {
    if (!wss) return;
    wss.clients.forEach((socket) => {
      if (socket.isAlive === false) {
        socket.terminate();
        return;
      }
      socket.isAlive = false;
      socket.ping();
    });
  }, 30000);
  timer.unref();

  return wss;
}

function clientCount() {
  return wss ? wss.clients.size : 0;
}

function broadcast(type, data, filterRole) {
  if (!wss) return;
  const payload = JSON.stringify({ type, data });
  wss.clients.forEach((socket) => {
    if (socket.readyState !== 1) return;
    if (filterRole && socket.role !== filterRole) return;
    try {
      socket.send(payload);
    } catch { /* 单个连接异常不影响广播 */ }
  });
}

module.exports = { attach, broadcast, clientCount };
