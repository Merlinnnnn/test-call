const express = require("express");
const cors = require("cors");

const app = express();
const port = process.env.PORT || 4000;

const logs = [];
const startedAt = Date.now();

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

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port}`);
});
