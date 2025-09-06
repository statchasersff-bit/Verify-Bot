import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, jsonb, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const discordVerifications = pgTable("discord_verifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  discordUserId: text("discord_user_id").notNull().unique(),
  sleeperUsername: text("sleeper_username").notNull(),
  sleeperUserId: text("sleeper_user_id").notNull(),
  verificationCode: text("verification_code"),
  isVerified: boolean("is_verified").default(false),
  leagueCount: integer("league_count").default(0),
  formats: jsonb("formats").$type<string[]>().default([]),
  tierRole: text("tier_role"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  action: text("action").notNull(),
  discordUserId: text("discord_user_id"),
  sleeperUsername: text("sleeper_username"),
  details: jsonb("details"),
  timestamp: timestamp("timestamp").defaultNow(),
});

export const cacheStatus = pgTable("cache_status", {
  id: varchar("id").primaryKey().default("cache_status"),
  lastUpdated: timestamp("last_updated").defaultNow(),
  leagueCount: integer("league_count").default(0),
  userCount: integer("user_count").default(0),
  isUpdating: boolean("is_updating").default(false),
});

export const insertVerificationSchema = createInsertSchema(discordVerifications).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  timestamp: true,
});

export const updateCacheStatusSchema = createInsertSchema(cacheStatus).omit({
  id: true,
});

export type InsertVerification = z.infer<typeof insertVerificationSchema>;
export type DiscordVerification = typeof discordVerifications.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type CacheStatus = typeof cacheStatus.$inferSelect;

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

// API Response Types
export type DashboardStats = {
  verifiedUsers: number;
  activeLeagues: number;
  pendingVerifications: number;
  cacheLastUpdate: string;
};

export type RoleDistribution = {
  tierRoles: {
    internScout: number;
    positionCoach: number;
    coordinator: number;
    generalManager: number;
    commissionerOfChaos: number;
  };
  formatRoles: {
    redraft: number;
    dynasty: number;
    redraftBB: number;
    dynastyBB: number;
  };
};

export type SleeperUser = {
  user_id: string;
  username: string;
  display_name: string;
};

export type SleeperLeague = {
  league_id: string;
  name: string;
  season: string;
  season_type: string;
  settings: {
    type: number;
    best_ball: number;
  };
  roster_positions: string[];
};

export type BotCommand = 
  | "setup_verify"
  | "refresh_cache" 
  | "rolesync"
  | "whois";

export const commandExecutionSchema = z.object({
  command: z.enum(["setup_verify", "refresh_cache", "rolesync", "whois"]),
  channelId: z.string().optional(),
  userId: z.string().optional(),
  sleeperUsername: z.string().optional(),
});

export type CommandExecution = z.infer<typeof commandExecutionSchema>;
