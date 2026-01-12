const http = require("http");
const express = require("express");
const cors = require("cors");
const { WebSocketServer } = require("ws");

const app = express();
const port = process.env.PORT || 4000;

const logs = [];
const rooms = new Map();
const startedAt = Date.now();

const makeId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

app.use(cors());
app.use(express.json());

app.get("/api/status", (req, res) => {
  const uptime = Math.floor((Date.now() - startedAt) / 1000);
  res.json({
    status: "ok",
    uptime,
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/logs", (req, res) => {
  res.json({ logs });
});

app.post("/api/logs", (req, res) => {
  const message = String(req.body?.message || "").trim();
  if (!message) {
    return res.status(400).json({ error: "message is required" });
  }

  const entry = {
    id: Date.now(),
    message,
    time: new Date().toISOString(),
  };

  logs.unshift(entry);
  logs.splice(50);

  res.status(201).json(entry);
});

app.post("/api/rooms", (req, res) => {
  const roomId = makeId();
  rooms.set(roomId, { id: roomId, clients: new Map(), createdAt: Date.now() });
  res.status(201).json({ roomId });
});

app.get("/api/rooms/:roomId", (req, res) => {
  const room = rooms.get(req.params.roomId);
  if (!room) {
    return res.status(404).json({ error: "room not found" });
  }
  res.json({ roomId: room.id, participants: room.clients.size });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });

const send = (socket, data) => {
  if (socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify(data));
  }
};

const broadcast = (room, data, exceptId = null) => {
  room.clients.forEach((client, id) => {
    if (id !== exceptId) {
      send(client, data);
    }
  });
};

const leaveRoom = (socket) => {
  const roomId = socket.roomId;
  const clientId = socket.clientId;
  if (!roomId || !clientId) return;

  const room = rooms.get(roomId);
  if (!room) return;

  room.clients.delete(clientId);
  broadcast(room, { type: "peer-left", peerId: clientId }, clientId);

  if (room.clients.size === 0) {
    rooms.delete(roomId);
  }

  socket.roomId = null;
  socket.clientId = null;
};

wss.on("connection", (socket) => {
  socket.on("message", (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch (error) {
      send(socket, { type: "error", message: "invalid json" });
      return;
    }

    if (message.type === "join") {
      const roomId = String(message.roomId || "").trim();
      const room = rooms.get(roomId);
      if (!room) {
        send(socket, { type: "error", message: "room not found" });
        return;
      }
      if (room.clients.size >= 2) {
        send(socket, { type: "error", message: "room full" });
        return;
      }

      const clientId = makeId();
      room.clients.set(clientId, socket);
      socket.roomId = roomId;
      socket.clientId = clientId;

      const peers = Array.from(room.clients.keys()).filter((id) => id !== clientId);
      send(socket, { type: "joined", roomId, clientId, peers });
      broadcast(room, { type: "peer-joined", peerId: clientId }, clientId);
      return;
    }

    if (message.type === "leave") {
      leaveRoom(socket);
      return;
    }

    const room = rooms.get(socket.roomId);
    if (!room) {
      send(socket, { type: "error", message: "not in room" });
      return;
    }

    const targetId = String(message.target || "").trim();
    const target = room.clients.get(targetId);
    if (!target) {
      send(socket, { type: "error", message: "peer not found" });
      return;
    }

    if (message.type === "offer") {
      send(target, { type: "offer", from: socket.clientId, sdp: message.sdp });
      return;
    }

    if (message.type === "answer") {
      send(target, { type: "answer", from: socket.clientId, sdp: message.sdp });
      return;
    }

    if (message.type === "candidate") {
      send(target, {
        type: "candidate",
        from: socket.clientId,
        candidate: message.candidate,
      });
      return;
    }
  });

  socket.on("close", () => {
    leaveRoom(socket);
  });
});

server.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
