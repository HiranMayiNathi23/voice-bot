import express from "express";
import { WebSocketServer } from "ws";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Twilio webhook - returns instructions to start media stream
app.post("/voice", (req, res) => {
  const twiml = `
    <Response>
      <Start>
        <Stream url="wss://${process.env.SERVER_URL}/media" />
      </Start>
      <Say>Hello, you are connected to the AI assistant.</Say>
    </Response>
  `;
  res.type("text/xml");
  res.send(twiml);
});

// WebSocket server for receiving audio from Twilio
const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (ws) => {
  console.log("Twilio connected to WebSocket");

  ws.on("message", async (msg) => {
    const data = JSON.parse(msg);

    // Only handle audio packets
    if (data.event === "media") {
      const audioBase64 = data.media.payload;
      const audioBuffer = Buffer.from(audioBase64, "base64");

      console.log("Received audio packet:", audioBuffer.length);

      // ⭐ OpenAI STT (Speech to Text)
      try {
        const sttResponse = await openai.audio.transcriptions.create({
          file: audioBuffer,
          model: "gpt-4o-mini-tts",
        });

        console.log("User said:", sttResponse.text);
      } catch (err) {
        console.error("STT error:", err);
      }
    }
  });

  ws.on("close", () => {
    console.log("Twilio disconnected");
  });
});

// Start server
const server = app.listen(3000, () =>
  console.log("Server running on port 3000")
);

// Upgrade HTTP → WebSocket
server.on("upgrade", (req, socket, head) => {
  if (req.url === "/media") {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  }
});
