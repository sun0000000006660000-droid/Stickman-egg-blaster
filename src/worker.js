const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { headers: cors });
    }

    if (url.pathname === "/health") {
      return reply({ online: true, game: "SUN EGG BLASTER" });
    }

    if (url.pathname === "/api/create" && request.method === "POST") {
      const room = crypto.randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase();
      const id = env.ROOMS.idFromName(room);
      const stub = env.ROOMS.get(id);

      await stub.fetch("https://room/init", { method: "POST" });
      return reply({ success: true, room });
    }

    const match = url.pathname.match(/^\/ws\/([A-Z0-9]{6})$/);

    if (match) {
      const id = env.ROOMS.idFromName(match[1]);
      const stub = env.ROOMS.get(id);
      return stub.fetch(new Request("https://room/connect", request));
    }

    return reply({ error: "Not found" }, 404);
  }
};

export class GameRoom {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    if (request.url.endsWith("/init")) {
      await this.state.storage.put("created", true);
      return new Response("Room ready");
    }

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("WebSocket required", { status: 426 });
    }

    if (!(await this.state.storage.get("created"))) {
      return new Response("Room not found", { status: 404 });
    }

    const players = this.state.getWebSockets();

    if (players.length >= 2) {
      return new Response("Room is full", { status: 409 });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.state.acceptWebSocket(server);

    server.send(JSON.stringify({
      type: "connected",
      player: players.length + 1
    }));

    const all = this.state.getWebSockets();
    const count = all.length;

    for (const ws of all) {
      ws.send(JSON.stringify({
        type: "players",
        count
      }));
    }

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }

  webSocketMessage(ws, message) {
    let data;

    try {
      data = JSON.parse(message);
    } catch {
      return;
    }

    const outgoing = JSON.stringify({
      type: "game",
      data
    });

    for (const socket of this.state.getWebSockets()) {
      if (socket !== ws) {
        socket.send(outgoing);
      }
    }
  }

  webSocketClose(ws) {
    for (const socket of this.state.getWebSockets()) {
      socket.send(JSON.stringify({
        type: "player_left"
      }));
    }
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
  }
}
