import type { DiscordVerification, InsertVerification, AuditLog, CacheStatus, User, InsertUser } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  getVerificationByDiscordId(discordUserId: string): Promise<DiscordVerification | undefined>;
  getVerificationBySleeperUsername(sleeperUsername: string): Promise<DiscordVerification | undefined>;
  createVerification(verification: InsertVerification): Promise<DiscordVerification>;
  updateVerification(id: string, updates: Partial<DiscordVerification>): Promise<DiscordVerification>;
  deleteVerification(id: string): Promise<void>;
  getAllVerifications(): Promise<DiscordVerification[]>;
  
  createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<AuditLog>;
  getAuditLogs(limit?: number): Promise<AuditLog[]>;
  
  getCacheStatus(): Promise<CacheStatus | undefined>;
  updateCacheStatus(status: Partial<CacheStatus>): Promise<CacheStatus>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private verifications: Map<string, DiscordVerification>;
  private auditLogs: AuditLog[];
  private cacheStatus: CacheStatus | undefined;

  constructor() {
    this.users = new Map();
    this.verifications = new Map();
    this.auditLogs = [];
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.username === username,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }

  async getVerificationByDiscordId(discordUserId: string): Promise<DiscordVerification | undefined> {
    return Array.from(this.verifications.values()).find(
      (v) => v.discordUserId === discordUserId
    );
  }

  async getVerificationBySleeperUsername(sleeperUsername: string): Promise<DiscordVerification | undefined> {
    return Array.from(this.verifications.values()).find(
      (v) => v.sleeperUsername === sleeperUsername
    );
  }

  async createVerification(verification: InsertVerification): Promise<DiscordVerification> {
    const id = randomUUID();
    const now = new Date();
    const newVerification: DiscordVerification = {
      ...verification,
      id,
      createdAt: now,
      updatedAt: now,
      verificationCode: verification.verificationCode || null,
      tierRole: verification.tierRole || null,
      isVerified: verification.isVerified || false,
      leagueCount: verification.leagueCount || 0,
      formats: verification.formats || []
    };
    this.verifications.set(id, newVerification);
    return newVerification;
  }

  async updateVerification(id: string, updates: Partial<DiscordVerification>): Promise<DiscordVerification> {
    const existing = this.verifications.get(id);
    if (!existing) {
      throw new Error(`Verification with id ${id} not found`);
    }

    const updated: DiscordVerification = {
      ...existing,
      ...updates,
      updatedAt: new Date()
    };
    this.verifications.set(id, updated);
    return updated;
  }

  async deleteVerification(id: string): Promise<void> {
    this.verifications.delete(id);
  }

  async getAllVerifications(): Promise<DiscordVerification[]> {
    return Array.from(this.verifications.values());
  }

  async createAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>): Promise<AuditLog> {
    const id = randomUUID();
    const auditLog: AuditLog = {
      ...log,
      id,
      timestamp: new Date()
    };
    this.auditLogs.unshift(auditLog); // Add to beginning for chronological order
    
    // Keep only last 1000 logs in memory
    if (this.auditLogs.length > 1000) {
      this.auditLogs = this.auditLogs.slice(0, 1000);
    }
    
    return auditLog;
  }

  async getAuditLogs(limit: number = 50): Promise<AuditLog[]> {
    return this.auditLogs.slice(0, limit);
  }

  async getCacheStatus(): Promise<CacheStatus | undefined> {
    return this.cacheStatus;
  }

  async updateCacheStatus(status: Partial<CacheStatus>): Promise<CacheStatus> {
    const id = "cache_status";
    const now = new Date();
    
    this.cacheStatus = {
      id,
      lastUpdated: now,
      leagueCount: 0,
      userCount: 0,
      isUpdating: false,
      ...this.cacheStatus,
      ...status
    };
    
    return this.cacheStatus;
  }
}

export const storage = new MemStorage();
