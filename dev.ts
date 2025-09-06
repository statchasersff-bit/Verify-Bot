import express from "express";
import { setupVite } from "./server/vite";
import { registerRoutes } from "./server/routes";

const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);

app.use(express.json());

// Start the application
async function startApp() {
  try {
    // Register API routes and start Discord bot first
    const server = await registerRoutes(app);

    console.log("Routes registered successfully");

    // Temporarily skip vite setup to isolate the path-to-regexp error
    // await setupVite(app, server);

    // Add a simple static route for testing
    app.get("/", (req, res) => {
      res.send(`
        <html>
          <head><title>StatChasers Bot Dashboard</title></head>
          <body>
            <h1>StatChasers Bot Dashboard</h1>
            <p>Discord bot is running. The full dashboard will be available soon.</p>
            <p>API endpoints are available at /api/*</p>
          </body>
        </html>
      `);
    });

    // Start the server
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`🚀 Server running on http://0.0.0.0:${PORT}`);
      console.log(`📊 Dashboard available at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start application:", error);
    process.exit(1);
  }
}

startApp();