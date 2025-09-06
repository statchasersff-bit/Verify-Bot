import express from "express";
import { setupVite } from "./server/vite.ts";
import { registerRoutes } from "./server/routes.ts";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Register API routes and start Discord bot
const server = await registerRoutes(app);

// Set up Vite development server
await setupVite(app, server);

// Start the server
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});