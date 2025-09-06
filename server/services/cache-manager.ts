import { SleeperAPI } from './sleeper-api';
import type { SleeperLeague, SleeperUser } from '@shared/schema';

export interface CachedLeague {
  league_id: string;
  name: string;
  users: SleeperUser[];
  rosters: any[];
  inferredFormat: string;
  season: string;
}

export interface UserLeagueData {
  league_id: string;
  format: string;
}

export class CacheManager {
  private sleeperAPI: SleeperAPI;
  private leagueCache = new Map<string, CachedLeague>();
  private userIndex = new Map<string, UserLeagueData[]>();
  private lastUpdate: Date | null = null;
  private isUpdating = false;
  private commissioners: string[];
  private season: string;

  constructor() {
    this.sleeperAPI = new SleeperAPI();
    this.commissioners = (process.env.SLEEPER_COMMISSIONERS || '').split(',').filter(Boolean);
    this.season = process.env.SEASON || new Date().getFullYear().toString();
    
    // Auto-refresh cache every 6 hours
    setInterval(() => this.refreshCache(), 6 * 60 * 60 * 1000);
  }

  async refreshCache(): Promise<void> {
    if (this.isUpdating) {
      console.log('Cache update already in progress, skipping...');
      return;
    }

    this.isUpdating = true;
    console.log('Starting cache refresh...');

    try {
      // Clear existing cache
      this.leagueCache.clear();
      this.userIndex.clear();

      // Fetch leagues for each commissioner
      for (const commissionerId of this.commissioners) {
        await this.fetchCommissionerLeagues(commissionerId);
      }

      // Build user index
      this.buildUserIndex();

      this.lastUpdate = new Date();
      console.log(`Cache refresh completed. Cached ${this.leagueCache.size} leagues, indexed ${this.userIndex.size} users`);
    } catch (error) {
      console.error('Cache refresh failed:', error);
    } finally {
      this.isUpdating = false;
    }
  }

  private async fetchCommissionerLeagues(commissionerId: string): Promise<void> {
    try {
      const leagues = await this.sleeperAPI.getUserLeagues(commissionerId, this.season);
      
      for (const league of leagues) {
        // Only process leagues with specific tags
        if (!this.isValidLeague(league.name)) {
          continue;
        }
        
        // Fetch league users and rosters
        const [users, rosters] = await Promise.all([
          this.sleeperAPI.getLeagueUsers(league.league_id),
          this.sleeperAPI.getLeagueRosters(league.league_id)
        ]);

        const cachedLeague: CachedLeague = {
          league_id: league.league_id,
          name: league.name,
          users,
          rosters,
          inferredFormat: this.sleeperAPI.inferLeagueFormat(league),
          season: this.season
        };

        this.leagueCache.set(league.league_id, cachedLeague);
      }
    } catch (error) {
      console.error(`Failed to fetch leagues for commissioner ${commissionerId}:`, error);
    }
  }

  private buildUserIndex(): void {
    for (const league of Array.from(this.leagueCache.values())) {
      for (const user of league.users) {
        const userLeagues = this.userIndex.get(user.user_id) || [];
        userLeagues.push({
          league_id: league.league_id,
          format: league.inferredFormat
        });
        this.userIndex.set(user.user_id, userLeagues);
      }
    }
  }

  getUserLeagues(userId: string): UserLeagueData[] {
    return this.userIndex.get(userId) || [];
  }

  private isValidLeague(leagueName: string): boolean {
    const validTags = ['[DYNASTY BB]', '[DYNASTY]', '[REDRAFT]', '[REDRAFT BB]'];
    return validTags.some(tag => leagueName.includes(tag));
  }

  getUserLeagueCount(userId: string): number {
    return this.getUserLeagues(userId).length;
  }

  getUserFormats(userId: string): string[] {
    const leagues = this.getUserLeagues(userId);
    const formats = new Set(leagues.map(league => league.format));
    return Array.from(formats);
  }

  getLeague(leagueId: string): CachedLeague | undefined {
    return this.leagueCache.get(leagueId);
  }

  getCacheStats() {
    return {
      leagueCount: this.leagueCache.size,
      userCount: this.userIndex.size,
      lastUpdate: this.lastUpdate,
      isUpdating: this.isUpdating
    };
  }

  async checkVerificationCode(userId: string, code: string): Promise<boolean> {
    console.log(`🔍 Checking verification code ${code} for user ${userId}`);
    
    // Check both current season and previous season leagues
    const seasons = [this.season, (parseInt(this.season) - 1).toString()];
    console.log(`Checking seasons: ${seasons.join(', ')}`);
    
    for (const season of seasons) {
      try {
        // Fetch fresh league data for this user and season
        const userLeagues = await this.sleeperAPI.getUserLeagues(userId, season);
        const validLeagues = userLeagues.filter(league => this.isValidLeague(league.name));
        console.log(`Found ${userLeagues.length} total leagues, ${validLeagues.length} valid leagues for user in season ${season}`);
        
        for (const league of validLeagues) {
          try {
            // Check both rosters AND league users for team names
            const [rosters, leagueUsers] = await Promise.all([
              this.sleeperAPI.getLeagueRosters(league.league_id),
              this.sleeperAPI.getLeagueUsers(league.league_id)
            ]);
            
            const userRoster = rosters.find(roster => roster.owner_id === userId);
            const leagueUser = leagueUsers.find(user => user.user_id === userId);
            
            console.log(`League ${league.league_id} (${league.name}): checking both roster and user data`);
            
            if (userRoster) {
              console.log(`Roster metadata:`, JSON.stringify(userRoster.metadata, null, 2));
              
              // Check roster for team name
              const rosterTeamName = userRoster.metadata?.team_name || userRoster.settings?.team_name || userRoster.team_name;
              console.log(`Roster team name: "${rosterTeamName}"`);
              
              // Check if the verification code is in ANY roster field
              const metadataStr = JSON.stringify(userRoster.metadata || {});
              const settingsStr = JSON.stringify(userRoster.settings || {});
              const fullRosterStr = JSON.stringify(userRoster);
              
              if ((rosterTeamName && rosterTeamName.includes(code)) || 
                  metadataStr.includes(code) || 
                  settingsStr.includes(code) ||
                  fullRosterStr.includes(code)) {
                console.log(`✅ Code "${code}" found in roster data for league ${league.name}!`);
                return true;
              }
            }
            
            if (leagueUser) {
              console.log(`League user data:`, JSON.stringify(leagueUser, null, 2));
              
              // Check league user data for team name (might be in display_name)
              const userDisplayName = leagueUser.display_name;
              console.log(`User display name: "${userDisplayName}"`);
              
              const leagueUserStr = JSON.stringify(leagueUser);
              
              if ((userDisplayName && userDisplayName.includes(code)) || 
                  leagueUserStr.includes(code)) {
                console.log(`✅ Code "${code}" found in league user data for league ${league.name}!`);
                return true;
              }
            }
          } catch (leagueError) {
            console.log(`Failed to check league ${league.league_id}:`, leagueError);
          }
        }
      } catch (seasonError) {
        console.log(`Failed to fetch leagues for season ${season}:`, seasonError);
      }
    }

    console.log(`❌ Code "${code}" not found in any team names across ${seasons.length} seasons`);
    return false;
  }
}

// Singleton instance
export const cacheManager = new CacheManager();
