import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { discordBot } from "./services/discord-bot";
import { cacheManager } from "./services/cache-manager";
import { commandExecutionSchema } from "@shared/schema";
import type { DashboardStats, RoleDistribution, CommandExecution } from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  // Start Discord bot
  try {
    await discordBot.start();
    console.log("Discord bot started successfully");
  } catch (error) {
    console.error("Failed to start Discord bot:", error);
  }

  // Dashboard stats endpoint
  app.get("/api/dashboard/stats", async (req, res) => {
    try {
      const verifications = await storage.getAllVerifications();
      const verifiedUsers = verifications.filter(v => v.isVerified).length;
      const pendingVerifications = verifications.filter(v => !v.isVerified).length;
      const cacheStats = cacheManager.getCacheStats();

      const stats: DashboardStats = {
        verifiedUsers,
        activeLeagues: cacheStats.leagueCount,
        pendingVerifications,
        cacheLastUpdate: cacheStats.lastUpdate ? 
          formatTimeAgo(cacheStats.lastUpdate) : 'Never'
      };

      res.json(stats);
    } catch (error) {
      console.error("Failed to fetch dashboard stats:", error);
      res.status(500).json({ message: "Failed to fetch dashboard stats" });
    }
  });

  // Role distribution endpoint
  app.get("/api/dashboard/roles", async (req, res) => {
    try {
      const verifications = await storage.getAllVerifications();
      const verifiedUsers = verifications.filter(v => v.isVerified);

      const tierRoles = {
        internScout: verifiedUsers.filter(v => (v.leagueCount || 0) >= 1 && (v.leagueCount || 0) <= 5).length,
        positionCoach: verifiedUsers.filter(v => (v.leagueCount || 0) >= 6 && (v.leagueCount || 0) <= 25).length,
        coordinator: verifiedUsers.filter(v => (v.leagueCount || 0) >= 26 && (v.leagueCount || 0) <= 50).length,
        generalManager: verifiedUsers.filter(v => (v.leagueCount || 0) >= 51 && (v.leagueCount || 0) <= 99).length,
        commissionerOfChaos: verifiedUsers.filter(v => (v.leagueCount || 0) >= 100).length
      };

      const formatRoles = {
        redraft: verifiedUsers.filter(v => v.formats?.includes('redraft')).length,
        dynasty: verifiedUsers.filter(v => v.formats?.includes('dynasty')).length,
        redraftBB: verifiedUsers.filter(v => v.formats?.includes('redraft_bb')).length,
        dynastyBB: verifiedUsers.filter(v => v.formats?.includes('dynasty_bb')).length
      };

      const roleDistribution: RoleDistribution = {
        tierRoles,
        formatRoles
      };

      res.json(roleDistribution);
    } catch (error) {
      console.error("Failed to fetch role distribution:", error);
      res.status(500).json({ message: "Failed to fetch role distribution" });
    }
  });

  // Recent activity endpoint
  app.get("/api/dashboard/activity", async (req, res) => {
    try {
      const logs = await storage.getAuditLogs(10);
      res.json(logs);
    } catch (error) {
      console.error("Failed to fetch activity logs:", error);
      res.status(500).json({ message: "Failed to fetch activity logs" });
    }
  });

  // Cache status endpoint
  app.get("/api/cache/status", async (req, res) => {
    try {
      const stats = cacheManager.getCacheStats();
      res.json(stats);
    } catch (error) {
      console.error("Failed to fetch cache status:", error);
      res.status(500).json({ message: "Failed to fetch cache status" });
    }
  });

  // Execute bot commands endpoint
  app.post("/api/commands/execute", async (req, res) => {
    try {
      const validatedData = commandExecutionSchema.parse(req.body);
      const { command, channelId, userId, sleeperUsername } = validatedData;

      switch (command) {
        case "refresh_cache":
          await cacheManager.refreshCache();
          await storage.createAuditLog({
            action: "cache_refreshed_via_dashboard",
            discordUserId: null,
            sleeperUsername: null,
            details: { source: "dashboard" }
          });
          res.json({ success: true, message: "Cache refresh initiated" });
          break;

        default:
          res.status(400).json({ message: "Command not supported via dashboard" });
      }
    } catch (error) {
      console.error("Failed to execute command:", error);
      res.status(500).json({ message: "Failed to execute command" });
    }
  });

  // Bot status endpoint
  app.get("/api/bot/status", async (req, res) => {
    try {
      const client = discordBot.getClient();
      const isOnline = client.isReady();
      const guilds = client.guilds?.cache?.size || 0;
      const uptime = client.uptime;

      res.json({
        online: isOnline,
        guilds,
        uptime: uptime ? Math.floor(uptime / 1000) : 0,
        user: client.user ? {
          id: client.user.id,
          username: client.user.username,
          discriminator: client.user.discriminator
        } : null
      });
    } catch (error) {
      console.error("Failed to fetch bot status:", error);
      res.json({
        online: false,
        guilds: 0,
        uptime: 0,
        user: null
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}

function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMinutes < 60) {
    return `${diffMinutes}m ago`;
  } else if (diffHours < 24) {
    return `${diffHours}h ago`;
  } else {
    return `${diffDays}d ago`;
  }
}
