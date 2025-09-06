import fetch from 'node-fetch';
import type { SleeperUser, SleeperLeague } from '@shared/schema';

export class SleeperAPI {
  private baseUrl = 'https://api.sleeper.app/v1';
  
  async getUserByUsername(username: string): Promise<SleeperUser | null> {
    try {
      const response = await fetch(`${this.baseUrl}/user/${username}`);
      if (!response.ok) {
        if (response.status === 404) return null;
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return await response.json() as SleeperUser;
    } catch (error) {
      console.error(`Failed to fetch Sleeper user ${username}:`, error);
      return null;
    }
  }

  async getUserLeagues(userId: string, season: string = '2024'): Promise<SleeperLeague[]> {
    try {
      const response = await fetch(`${this.baseUrl}/user/${userId}/leagues/nfl/${season}`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return await response.json() as SleeperLeague[];
    } catch (error) {
      console.error(`Failed to fetch leagues for user ${userId}:`, error);
      return [];
    }
  }

  async getLeagueUsers(leagueId: string): Promise<SleeperUser[]> {
    try {
      const response = await fetch(`${this.baseUrl}/league/${leagueId}/users`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return await response.json() as SleeperUser[];
    } catch (error) {
      console.error(`Failed to fetch users for league ${leagueId}:`, error);
      return [];
    }
  }

  async getLeagueRosters(leagueId: string): Promise<any[]> {
    try {
      const response = await fetch(`${this.baseUrl}/league/${leagueId}/rosters`);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      return await response.json() as any[];
    } catch (error) {
      console.error(`Failed to fetch rosters for league ${leagueId}:`, error);
      return [];
    }
  }

  inferLeagueFormat(league: SleeperLeague): string {
    const name = league.name;
    
    // Check for exact tags only (case-sensitive)
    if (name.includes('[REDRAFT BB]')) return 'redraft_bb';
    if (name.includes('[DYNASTY BB]')) return 'dynasty_bb';
    if (name.includes('[REDRAFT]')) return 'redraft';
    if (name.includes('[DYNASTY]')) return 'dynasty';
    
    // Fallback - should not happen with filtering, but just in case
    return 'unknown';
  }

  async checkVerificationCode(userId: string, code: string, season: string = '2024'): Promise<boolean> {
    try {
      const leagues = await this.getUserLeagues(userId, season);
      
      for (const league of leagues) {
        const rosters = await this.getLeagueRosters(league.league_id);
        const userRoster = rosters.find(roster => roster.owner_id === userId);
        
        if (userRoster?.metadata?.team_name?.includes(code)) {
          return true;
        }
      }
      
      return false;
    } catch (error) {
      console.error(`Failed to check verification code for user ${userId}:`, error);
      return false;
    }
  }
}
