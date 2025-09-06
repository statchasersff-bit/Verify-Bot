import 'dotenv/config';
import fetch from 'node-fetch';
import express from 'express';
import fs from 'fs';
import {
  Client,
  GatewayIntentBits,
  Partials,
  Routes,
  REST,
  PermissionsBitField,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';

// =====================
// KEEPALIVE WEB SERVER
// =====================
const app = express();
app.get('/', (_req, res) => res.send('OK'));
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Keepalive on ${PORT}`));

// =====================
// ENV + CONSTANTS
// =====================
const {
  DISCORD_TOKEN,
  GUILD_ID,
  MOD_LOG_CHANNEL_ID,
  SLEEPER_COMMISSIONERS, // comma-separated user_ids
  SEASON = `${new Date().getFullYear()}`,
  ROLE_TIER_1_5,
  ROLE_TIER_6_25,
  ROLE_TIER_26_50,
  ROLE_TIER_51_99,
  ROLE_TIER_100_PLUS,
  ROLE_REDRAFT,
  ROLE_REDRAFT_BB,
  ROLE_DYNASTY,
  ROLE_DYNASTY_BB,
  UNVERIFIED_ROLE_ID,
  VERIFIED_ROLE_IDS,
  VERIFY_CHANNEL_ID,
} = process.env;

if (!DISCORD_TOKEN || !GUILD_ID || !SLEEPER_COMMISSIONERS) {
  console.error('Missing required env vars. Check DISCORD_TOKEN, GUILD_ID, SLEEPER_COMMISSIONERS.');
  process.exit(1);
}

const COMMISH_IDS = SLEEPER_COMMISSIONERS.split(',').map(s => s.trim()).filter(Boolean);

// =====================
// DISCORD CLIENT
// =====================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages
  ],
  partials: [Partials.GuildMember]
});

const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

// =====================
// SLEEPER HELPERS
// =====================
const sleeper = {
  async getUserByUsername(username) {
    const res = await fetch(`https://api.sleeper.app/v1/user/${encodeURIComponent(username)}`);
    if (!res.ok) return null;
    return res.json();
  },
  async getLeaguesForUser(userId, season) {
    const res = await fetch(`https://api.sleeper.app/v1/user/${userId}/leagues/nfl/${season}`);
    if (!res.ok) return [];
    return res.json();
  },
  async getLeagueUsers(leagueId) {
    const res = await fetch(`https://api.sleeper.app/v1/league/${leagueId}/users`);
    if (!res.ok) return [];
    return res.json();
  },
  async getLeagueRosters(leagueId) {
    const res = await fetch(`https://api.sleeper.app/v1/league/${leagueId}/rosters`);
    if (!res.ok) return [];
    return res.json();
  }
};

// =====================
// CACHE STRUCTURE
// =====================
// cache.leagues: Map(league_id -> { league_id, name, tagFormat, users: [{user_id, username, display_name}], rosters: [...] })
const cache = {
  leagues: new Map(), // league_id -> leagueData
  // Derived index: user_id -> [{ league_id, tagFormat }]
  userIndex: new Map()
};

// Format tagging based on league name
function inferTagFromName(name) {
  if (!name) return 'REDRAFT';
  const n = name.toLowerCase();
  const hasDynasty = /\bdy(n|na|nast|nasty)?/i.test(n) || n.includes('dynasty') || /\bD\d+\b/.test(name); // supports your "StatChasers D9"
  const hasBB = n.includes('bestball') || n.includes('best ball') || /\bbb\b/i.test(name) || n.includes('redraft bb') || n.includes('dynasty bb');
  if (hasDynasty && hasBB) return 'DYNASTY_BB';
  if (hasDynasty) return 'DYNASTY';
  if (hasBB) return 'REDRAFT_BB';
  // explicit bracket tags override
  if (/\[DYNASTY BB\]/i.test(name)) return 'DYNASTY_BB';
  if (/\[DYNASTY\](?!.*BB)/i.test(name)) return 'DYNASTY';
  if (/\[REDRAFT BB\]/i.test(name)) return 'REDRAFT_BB';
  if (/\[REDRAFT\](?!.*BB)/i.test(name)) return 'REDRAFT';
  return 'REDRAFT';
}

function formatToRoles(tag) {
  switch (tag) {
    case 'REDRAFT_BB': return [ROLE_REDRAFT_BB];
    case 'REDRAFT':    return [ROLE_REDRAFT];
    case 'DYNASTY_BB': return [ROLE_DYNASTY_BB];
    case 'DYNASTY':    return [ROLE_DYNASTY];
    default: return [];
  }
}

// Build derived user index after cache loaded
function rebuildUserIndex() {
  cache.userIndex.clear();
  for (const [leagueId, lg] of cache.leagues.entries()) {
    for (const u of (lg.users || [])) {
      const arr = cache.userIndex.get(u.user_id) || [];
      arr.push({ league_id: leagueId, tagFormat: lg.tagFormat });
      cache.userIndex.set(u.user_id, arr);
    }
  }
}

// Fetch + cache everything for all commissioners
async function refreshCache() {
  const season = SEASON;
  const tmpLeagues = new Map();

  for (const commishId of COMMISH_IDS) {
    console.log(`📋 Loading leagues for commissioner ID: ${commishId}`);
    const leagues = await sleeper.getLeaguesForUser(commishId, season);
    console.log(`📊 Found ${leagues.length} total leagues for commissioner ${commishId}`);
    
    for (const lg of leagues) {
      // Only track leagues with StatChasers tags: [DYNASTY], [REDRAFT], [REDRAFT BB], [DYNASTY BB]
      const hasValidTag = /\[(DYNASTY BB|DYNASTY|REDRAFT BB|REDRAFT)\]/i.test(lg.name || '');
      if (!hasValidTag) {
        console.log(`⏭️ Skipping league "${lg.name}" - no valid StatChasers tag`);
        continue;
      }
      
      console.log(`✅ Including league "${lg.name}" - has valid StatChasers tag`);
      
      // Avoid dupes if multiple commish accounts are in same league
      if (tmpLeagues.has(lg.league_id)) continue;

      const [users, rosters] = await Promise.all([
        sleeper.getLeagueUsers(lg.league_id),
        sleeper.getLeagueRosters(lg.league_id)
      ]);

      // Special debugging for Burrowito Bowl 8.0
      if (lg.name.includes('Burrowito Bowl 8.0')) {
        console.log(`🎯🎯🎯 INDEXING BURROWITO BOWL 8.0 USERS:`);
        console.log(`📋 Users found in Burrowito Bowl 8.0:`, users.map(u => `${u.display_name || u.username} (ID: ${u.user_id})`).join(' | '));
        
        // Check for variations of "aWeAllLovePlanB"
        const planBUser = users.find(u => {
          const name = (u.display_name || u.username || '').toLowerCase();
          return name.includes('aweallloveplanb') || name.includes('awealllovplanb') || name.includes('planb');
        });
        
        if (planBUser) {
          console.log(`🎯 FOUND PLAN B USER:`, planBUser.display_name, `(ID: ${planBUser.user_id})`);
        } else {
          console.log(`❌ PLAN B USER NOT FOUND in Burrowito Bowl 8.0`);
        }
      }

      tmpLeagues.set(lg.league_id, {
        league_id: lg.league_id,
        name: lg.name || '',
        tagFormat: inferTagFromName(lg.name || ''),
        users: users.map(u => ({
          user_id: u.user_id,
          username: u.username,
          display_name: u.display_name,
          // Store all user data to access team names
          ...u
        })),
        rosters // for ownership / team_name checks
      });
    }
  }

  cache.leagues = tmpLeagues;
  rebuildUserIndex();
  return cache.leagues.size;
}

// =====================
// CONFIG MANAGEMENT
// =====================
function loadConfig() {
  try {
    const data = fs.readFileSync('config.json', 'utf8');
    return JSON.parse(data);
  } catch (error) {
    // Create default config if it doesn't exist
    const defaultConfig = {
      unverified_role_id: UNVERIFIED_ROLE_ID || '',
      verified_role_ids: VERIFIED_ROLE_IDS ? VERIFIED_ROLE_IDS.split(',').map(id => id.trim()).filter(Boolean) : [],
      verify_channel_id: VERIFY_CHANNEL_ID || ''
    };
    saveConfig(defaultConfig);
    return defaultConfig;
  }
}

function saveConfig(config) {
  fs.writeFileSync('config.json', JSON.stringify(config, null, 2));
}

function getConfig() {
  const config = loadConfig();
  
  // Always use environment variables as the source of truth
  return {
    unverified_role_id: UNVERIFIED_ROLE_ID || config.unverified_role_id || '',
    verified_role_ids: VERIFIED_ROLE_IDS ? VERIFIED_ROLE_IDS.split(',').map(id => id.trim()).filter(Boolean) : (config.verified_role_ids || []),
    verify_channel_id: VERIFY_CHANNEL_ID || config.verify_channel_id || ''
  };
}

// =====================
// ROLE MANAGEMENT
// =====================
async function handleMemberJoin(member) {
  if (member.user.bot) return; // Skip bots

  const config = getConfig();
  if (!config.unverified_role_id) {
    console.log('⚠️ Unverified role ID not configured, skipping member join handling');
    return;
  }

  try {
    // Add unverified role
    await member.roles.add(config.unverified_role_id);
    console.log(`✅ Added Unverified role to ${member.user.tag}`);

    // Send welcome DM
    if (config.verify_channel_id) {
      try {
        const welcomeMessage = `Welcome to StatChasers! You've been given the Unverified role.
To unlock leagues, bots, and voice hubs, please verify in <#${config.verify_channel_id}>.
If you need help, reply here and a mod will assist.`;
        
        await member.send(welcomeMessage);
        console.log(`📨 Sent welcome DM to ${member.user.tag}`);
      } catch (dmError) {
        // User has DMs disabled, ignore silently
        console.log(`⚠️ Could not send DM to ${member.user.tag} (DMs disabled)`);
      }
    }
  } catch (error) {
    console.error(`❌ Failed to handle member join for ${member.user.tag}:`, error);
  }
}

async function auditUnverifiedRoles(dryRun = false) {
  const config = getConfig();
  if (!config.unverified_role_id) {
    return { error: 'Unverified role ID not configured' };
  }

  const guild = client.guilds.cache.get(GUILD_ID);
  if (!guild) {
    return { error: 'Guild not found' };
  }

  await guild.members.fetch(); // Ensure all members are cached

  let addedCount = 0;
  let removedCount = 0;
  const errors = [];

  for (const member of guild.members.cache.values()) {
    if (member.user.bot) continue; // Skip bots
    
    // Check if bot can manage this member
    const botMember = guild.members.cache.get(client.user.id);
    if (!botMember || member.roles.highest.position >= botMember.roles.highest.position) {
      continue; // Can't manage this member due to role hierarchy
    }

    const hasUnverified = member.roles.cache.has(config.unverified_role_id);
    const hasVerified = config.verified_role_ids.some(roleId => member.roles.cache.has(roleId));

    try {
      if (hasVerified && hasUnverified) {
        // Remove unverified role
        if (!dryRun) {
          await member.roles.remove(config.unverified_role_id);
        }
        removedCount++;
        console.log(`${dryRun ? '[DRY RUN] ' : ''}Removed Unverified role from verified member: ${member.user.tag}`);
      } else if (!hasVerified && !hasUnverified) {
        // Add unverified role
        if (!dryRun) {
          await member.roles.add(config.unverified_role_id);
        }
        addedCount++;
        console.log(`${dryRun ? '[DRY RUN] ' : ''}Added Unverified role to unverified member: ${member.user.tag}`);
      }
    } catch (error) {
      errors.push(`Failed to update roles for ${member.user.tag}: ${error.message}`);
    }
  }

  return {
    addedCount,
    removedCount,
    errors,
    dryRun
  };
}

async function forceVerifyUser(member) {
  const config = getConfig();
  if (!config.verified_role_ids.length) {
    throw new Error('No verified roles configured');
  }

  try {
    // Remove unverified role if present
    if (config.unverified_role_id && member.roles.cache.has(config.unverified_role_id)) {
      await member.roles.remove(config.unverified_role_id);
    }

    // Add first verified role
    const firstVerifiedRole = config.verified_role_ids[0];
    if (!member.roles.cache.has(firstVerifiedRole)) {
      await member.roles.add(firstVerifiedRole);
    }

    console.log(`✅ Force verified ${member.user.tag} - removed Unverified, added role ${firstVerifiedRole}`);
    return true;
  } catch (error) {
    console.error(`❌ Failed to force verify ${member.user.tag}:`, error);
    throw error;
  }
}

// Auto-reconcile loop (every 15 minutes)
let reconcileInterval;

function startAutoReconcile() {
  console.log('🔄 Starting auto-reconcile loop (15 minutes)');
  
  // Run once immediately, then every 15 minutes
  auditUnverifiedRoles(false).then(result => {
    console.log(`🔄 Initial reconcile: +${result.addedCount} Unverified, -${result.removedCount} Unverified`);
  }).catch(error => {
    console.error('❌ Initial reconcile failed:', error);
  });

  reconcileInterval = setInterval(async () => {
    try {
      const result = await auditUnverifiedRoles(false);
      if (result.addedCount > 0 || result.removedCount > 0) {
        console.log(`🔄 Auto-reconcile: +${result.addedCount} Unverified, -${result.removedCount} Unverified`);
      }
    } catch (error) {
      console.error('❌ Auto-reconcile failed:', error);
    }
  }, 15 * 60 * 1000); // 15 minutes
}

// =====================
// ROLE HELPERS
// =====================
const TIER_ROLES = [
  { min: 100, id: ROLE_TIER_100_PLUS },
  { min: 51,  id: ROLE_TIER_51_99 },
  { min: 26,  id: ROLE_TIER_26_50 },
  { min: 6,   id: ROLE_TIER_6_25 },
  { min: 1,   id: ROLE_TIER_1_5 }
];

function pickTierRole(count) {
  if (count >= 100) return ROLE_TIER_100_PLUS;
  if (count >= 51)  return ROLE_TIER_51_99;
  if (count >= 26)  return ROLE_TIER_26_50;
  if (count >= 6)   return ROLE_TIER_6_25;
  if (count >= 1)   return ROLE_TIER_1_5;
  return null;
}

function allTierIds() {
  return TIER_ROLES.map(t => t.id).filter(Boolean);
}

function allFormatIds() {
  return [ROLE_REDRAFT, ROLE_REDRAFT_BB, ROLE_DYNASTY, ROLE_DYNASTY_BB].filter(Boolean);
}

async function assignRolesForUser(guild, discordUserId, userSleeperId) {
  const member = await guild.members.fetch(discordUserId);

  const leagues = cache.userIndex.get(userSleeperId) || [];
  const count = leagues.length;

  // Formats present
  const formats = new Set(leagues.map(l => l.tagFormat));
  const formatRoleIds = new Set();
  for (const f of formats) {
    for (const rid of formatToRoles(f)) {
      if (rid) formatRoleIds.add(rid);
    }
  }

  // Tier
  const tierId = pickTierRole(count);

  const toRemove = [...allTierIds(), ...allFormatIds()].filter(id => id && member.roles.cache.has(id));
  const toAdd = [...formatRoleIds];
  if (tierId) toAdd.push(tierId);

  // Remove old, add new
  if (toRemove.length) {
    try {
      await member.roles.remove(toRemove);
      console.log(`✅ Removed ${toRemove.length} roles from ${member.user.username}`);
    } catch (error) {
      console.error(`❌ Failed to remove roles from ${member.user.username}:`, error.message);
      throw new Error(`Failed to remove old roles: ${error.message}`);
    }
  }
  if (toAdd.length) {
    try {
      await member.roles.add(toAdd);
      console.log(`✅ Added ${toAdd.length} roles to ${member.user.username}`);
    } catch (error) {
      console.error(`❌ Failed to add roles to ${member.user.username}:`, error.message);
      throw new Error(`Failed to add new roles: ${error.message}`);
    }
  }

  return { count, formats: [...formats] };
}

// =====================
// VERIFY FLOW
// =====================
// We store per-Discord-user verification code + submitted Sleeper username
const verifyState = new Map(); // discordUserId -> { code, sleeperUsername, createdAt }

function makeCode(len = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function leagueUrl(id) {
  return `https://sleeper.com/league/${id}`;
}

async function checkOwnershipByTeamName(sleeperUsername, code) {
  const user = await sleeper.getUserByUsername(sleeperUsername);
  if (!user) return { ok: false, reason: 'No Sleeper user found.' };

  const userId = user.user_id;
  const leagues = cache.userIndex.get(userId) || [];

  console.log(`🔍 VERIFICATION ATTEMPT for ${sleeperUsername} (ID: ${userId})`);
  console.log(`📊 User is in ${leagues.length} tracked StatChasers leagues`);
  
  // Show specific league names being checked
  const leagueNames = leagues.map(l => {
    const lg = cache.leagues.get(l.league_id);
    return lg?.name || `Unknown-${l.league_id}`;
  });
  console.log(`📋 Tracked leagues for this user:`, leagueNames.join(' | '));
  
  // Check if Burrowito Bowl 4.0 is in the list
  const hasBurrowito = leagueNames.some(name => name.includes('Burrowito Bowl 4.0'));
  console.log(`🎯 Burrowito Bowl 4.0 in tracked leagues: ${hasBurrowito ? 'YES' : 'NO'}`);

  // Fetch FRESH team names in real-time, don't use cache!
  let verified = false;
  const verifiedIn = [];
  
  console.log(`🔄 Starting verification checks for ${leagues.length} leagues...`);
  
  // Show ALL league IDs being checked
  const leagueIds = leagues.map(l => l.league_id);
  console.log(`📋 League IDs being checked:`, leagueIds.slice(0, 10), `...and ${leagueIds.length - 10} more`);
  
  // Find Burrowito Bowl 4.0 specifically 
  const burrowito = leagues.find(l => {
    const name = cache.leagues.get(l.league_id)?.name || '';
    return name.includes('Burrowito Bowl 4.0');
  });
  
  if (burrowito) {
    console.log(`🎯 BURROWITO BOWL 4.0 FOUND IN USER'S LEAGUES:`, burrowito.league_id);
  } else {
    console.log(`❌ BURROWITO BOWL 4.0 NOT FOUND IN USER'S LEAGUES!`);
    console.log(`📋 User's actual leagues:`, leagues.map(l => {
      const name = cache.leagues.get(l.league_id)?.name || 'Unknown';
      return `${name} (${l.league_id})`;
    }));
  }
  
  // Just proceed with tracked leagues verification
  
  // Check ALL leagues in parallel for faster verification
  const leagueChecks = leagues.map(async (entry) => {
    try {
      // Get the league name for debugging
      const leagueName = cache.leagues.get(entry.league_id)?.name || 'Unknown';
      
      // Special logging for Burrowito Bowl 4.0
      if (leagueName.includes('Burrowito Bowl 4.0')) {
        console.log(`🎯🎯🎯 FOUND BURROWITO BOWL 4.0! Starting fresh API check...`);
      }
      
      // Make fresh API call to get current league users with latest team names
      const freshUsers = await sleeper.getLeagueUsers(entry.league_id);
      const leagueUser = freshUsers.find(u => `${u.user_id}` === `${userId}`);
      
      if (!leagueUser) {
        console.log(`⚠️ User not found in league ${entry.league_id}: "${leagueName}"`);
        return null;
      }
      
      console.log(`🏈 CHECKING LEAGUE: "${leagueName}" (ID: ${entry.league_id})`);
      
      // Try multiple sources for team name
      const teamName1 = leagueUser.metadata?.team_name || '';
      const teamName2 = leagueUser.display_name || '';
      const teamName3 = leagueUser.username || '';
      
      // Special detailed logging for Burrowito Bowl 4.0
      if (leagueName.includes('Burrowito Bowl 4.0')) {
        console.log(`🎯🎯🎯 BURROWITO BOWL 4.0 TEAM NAME DETAILS:`);
        console.log(`   Raw user object keys:`, Object.keys(leagueUser));
        console.log(`   Full metadata:`, JSON.stringify(leagueUser.metadata || {}, null, 2));
      }
      
      console.log(`📝 Team name sources:`);
      console.log(`   metadata.team_name: "${teamName1}"`);
      console.log(`   display_name: "${teamName2}"`);
      console.log(`   username: "${teamName3}"`);
      
      // Use the first non-empty team name
      const teamName = teamName1 || teamName2 || teamName3;
      console.log(`🎯 FINAL team name: "${teamName}"`);
      console.log(`🔍 Looking for code "${code}" in team name "${teamName}"`);
      
      if (teamName && teamName.toUpperCase().includes(code.toUpperCase())) {
        console.log(`✅ FOUND CODE! Verified in league ${entry.league_id}`);
        return { verified: true, leagueId: entry.league_id };
      } else {
        console.log(`❌ Code not found in "${teamName}"`);
        return null;
      }
    } catch (error) {
      console.error(`❌ Error fetching fresh data for league ${entry.league_id}:`, error.message);
      return null;
    }
  });

  // Wait for all checks to complete
  const results = await Promise.all(leagueChecks);
  const successResult = results.find(r => r?.verified);
  
  if (successResult) {
    verified = true;
    verifiedIn.push(successResult.leagueId);
  }

  return { ok: verified, userId, verifiedIn };
}

// =====================
// COMMANDS + UI
// =====================
const CMDS = [
  {
    name: 'setup_verify',
    description: 'Post the Verify embed + button in this channel (admin only)'
  },
  {
    name: 'refresh_cache',
    description: 'Refresh Sleeper league cache (admin only)'
  },
  {
    name: 'rolesync',
    description: 'Recompute roles for a member',
    options: [
      {
        type: 6, // USER
        name: 'member',
        description: 'Member to sync',
        required: true
      },
      {
        type: 3, // STRING
        name: 'sleeper_username',
        description: 'Sleeper username (if known)',
        required: true
      }
    ]
  },
  {
    name: 'whois',
    description: 'Show league count + formats for a member (ephemeral)',
    options: [
      {
        type: 6,
        name: 'member',
        description: 'Member to look up',
        required: true
      },
      {
        type: 3,
        name: 'sleeper_username',
        description: 'Sleeper username',
        required: true
      }
    ]
  },
  {
    name: 'ping_unverified',
    description: 'Send reminder message to unverified users (admin only)',
    options: [
      {
        type: 3, // STRING
        name: 'message',
        description: 'Custom message to send to unverified users',
        required: true
      }
    ]
  },
  {
    name: 'unverified_list',
    description: 'Show count and list of unverified users (admin only)'
  },
  {
    name: 'debug_league',
    description: 'Debug league and user verification issues (admin only)',
    options: [
      {
        type: 3, // STRING
        name: 'league_name',
        description: 'League name to search for',
        required: false
      },
      {
        type: 3, // STRING
        name: 'username',
        description: 'Username to search for',
        required: false
      }
    ]
  },
  {
    name: 'access',
    description: 'Role management commands (admin only)',
    options: [
      {
        type: 1, // SUB_COMMAND
        name: 'set_unverified_role',
        description: 'Set the unverified role',
        options: [
          {
            type: 8, // ROLE
            name: 'role',
            description: 'The role to use as unverified role',
            required: true
          }
        ]
      },
      {
        type: 1, // SUB_COMMAND
        name: 'add_verified_role',
        description: 'Add a role to the verified roles list',
        options: [
          {
            type: 8, // ROLE
            name: 'role',
            description: 'The role to add to verified roles',
            required: true
          }
        ]
      },
      {
        type: 1, // SUB_COMMAND
        name: 'remove_verified_role',
        description: 'Remove a role from the verified roles list',
        options: [
          {
            type: 8, // ROLE
            name: 'role',
            description: 'The role to remove from verified roles',
            required: true
          }
        ]
      },
      {
        type: 1, // SUB_COMMAND
        name: 'audit_unverified',
        description: 'Scan and fix unverified role assignments',
        options: [
          {
            type: 5, // BOOLEAN
            name: 'dry_run',
            description: 'If true, only show what would be changed without making changes',
            required: false
          }
        ]
      },
      {
        type: 1, // SUB_COMMAND
        name: 'force_verify',
        description: 'Manually verify a user (remove Unverified, add first verified role)',
        options: [
          {
            type: 6, // USER
            name: 'user',
            description: 'The user to force verify',
            required: true
          }
        ]
      }
    ]
  }
];

async function registerCommands() {
  await rest.put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), { body: CMDS });
  console.log('Slash commands registered.');
}

// Buttons/Modal custom IDs
const BTN_VERIFY = 'sc_verify_start';
const BTN_CHECK = 'sc_verify_check';
const MODAL_VERIFY = 'sc_modal_verify';
const INPUT_SLEEPSER = 'sc_input_sleeper';

// Post the verify embed
async function postVerifyEmbed(channel) {
  // Check if bot has permission to send messages
  const botMember = await channel.guild.members.fetch(client.user.id);
  if (!channel.permissionsFor(botMember).has(PermissionsBitField.Flags.SendMessages)) {
    throw new Error('Bot missing Send Messages permission in this channel');
  }

  const embed = new EmbedBuilder()
    .setColor(0x00AEEF)
    .setTitle('✅ Verify your StatChasers access')
    .setDescription([
      '1️⃣ Click **Verify** and enter your **Sleeper username**.',
      '2️⃣ We\'ll give you a **one-time code**.',
      '3️⃣ On Sleeper, open **any StatChasers league** -> **League Settings -> Team Name**.',
      '4️⃣ Change your team name to include **your username AND the code**, then press **Check Now** here.',
      '',
      '⚠️ **You must include BOTH your Sleeper username and the code** in the team name, not just the code.',
    ].join('\n'))
    .addFields(
      {
        name: '🧾 How to format your team name',
        value: [
          'Use this pattern:',
          '**`YourUsername - CODE`**',
          'Example: **`Makitrain - F1B83715`**',
        ].join('\n'),
      },
      {
        name: '🎯 You\'ll receive',
        value: [
          '• A **Tier Role** based on how many StatChasers leagues you\'re in',
          '• **Format Roles**: Redraft, Redraft BB, Dynasty, Dynasty BB',
        ].join('\n'),
      },
      {
        name: '🛠️ Troubleshooting',
        value: [
          '• Make sure you edited **Team Name** inside a **StatChasers league** with format **[SLEEPERUSERNAME] - [CODE]**',
          '• If this fails, please wait 3-5 minutes and hit **Check Now** again as there is a delay in Sleeper\'s API to update the name change',
        ].join('\n'),
      },
    )
    .setFooter({ text: 'Season 2025 • Sleeper read-only verification' });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(BTN_VERIFY).setLabel('Verify').setStyle(ButtonStyle.Primary)
  );

  await channel.send({ embeds: [embed], components: [row] });
}

client.once('ready', async () => {
  console.log(`Logged in as ${client.user.tag}`);
  await registerCommands();

  // Initial cache
  try {
    const n = await refreshCache();
    console.log(`Cache loaded: ${n} leagues.`);
  } catch (e) {
    console.error('Initial cache load failed:', e);
  }

  // Auto refresh every 6 hours
  setInterval(async () => {
    try {
      const n = await refreshCache();
      console.log(`Auto-refreshed cache: ${n} leagues.`);
    } catch (e) {
      console.error('Auto refresh failed:', e);
    }
  }, 6 * 60 * 60 * 1000);

  // Start auto-reconcile loop
  startAutoReconcile();
});

// Add error handling for Discord API errors
// Member join handler
client.on('guildMemberAdd', handleMemberJoin);

client.on('error', (error) => {
  console.error('Discord client error:', error);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

client.on('interactionCreate', async (itx) => {
  try {
  if (itx.isChatInputCommand()) {
    const { commandName } = itx;

    if (commandName === 'setup_verify') {
      // Admin-only check
      if (!itx.memberPermissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return itx.reply({ content: 'You need Manage Server to use this.', ephemeral: true });
      }
      await itx.deferReply({ ephemeral: true });
      
      try {
        await postVerifyEmbed(itx.channel);
        await itx.editReply('✅ Posted verify panel.');
      } catch (error) {
        console.error('Failed to post verify panel:', error);
        await itx.editReply('❌ Failed to post verify panel. Please ensure the bot has "Send Messages" permission in this channel.');
      }
    }

    if (commandName === 'refresh_cache') {
      if (!itx.memberPermissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return itx.reply({ content: 'You need Manage Server to use this.', ephemeral: true });
      }
      await itx.deferReply({ ephemeral: true });
      const n = await refreshCache();
      await itx.editReply(`Refreshed cache. Tracking **${n}** leagues.`);
    }

    if (commandName === 'rolesync') {
      if (!itx.memberPermissions.has(PermissionsBitField.Flags.ManageRoles)) {
        return itx.reply({ content: 'You need Manage Roles to use this.', ephemeral: true });
      }
      await itx.deferReply({ ephemeral: true });

      const target = itx.options.getUser('member', true);
      const sleeperUsername = itx.options.getString('sleeper_username', true);

      const user = await sleeper.getUserByUsername(sleeperUsername);
      if (!user) return itx.editReply('Could not find that Sleeper username.');

      const res = await assignRolesForUser(itx.guild, target.id, user.user_id);
      await itx.editReply(`Synced roles for ${target}. Leagues: **${res.count}**. Formats: **${res.formats.join(', ') || 'None'}**.`);
    }

    if (commandName === 'whois') {
      await itx.deferReply({ ephemeral: true });
      const target = itx.options.getUser('member', true);
      const sleeperUsername = itx.options.getString('sleeper_username', true);

      const user = await sleeper.getUserByUsername(sleeperUsername);
      if (!user) return itx.editReply('Could not find that Sleeper username.');

      const leagues = cache.userIndex.get(user.user_id) || [];
      const count = leagues.length;
      const formats = [...new Set(leagues.map(l => l.tagFormat))];

      await itx.editReply(`**${target.tag}**\nSleeper: **${sleeperUsername}**\nLeagues: **${count}**\nFormats: **${formats.join(', ') || 'None'}**`);
    }

    if (commandName === 'debug_league') {
      // Admin-only check
      if (!itx.memberPermissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return itx.reply({ content: 'You need Manage Server to use this.', ephemeral: true });
      }
      await itx.deferReply({ ephemeral: true });

      const leagueName = itx.options.getString('league_name');
      const username = itx.options.getString('username');

      let response = '**🔍 Debug Results:**\n\n';

      try {
        // Search for leagues by name
        if (leagueName) {
          const matchingLeagues = cache.leagues.filter(league => 
            league.name.toLowerCase().includes(leagueName.toLowerCase())
          );
          
          response += `**🏈 Leagues matching "${leagueName}":**\n`;
          if (matchingLeagues.length === 0) {
            response += `❌ No leagues found containing "${leagueName}"\n\n`;
          } else {
            matchingLeagues.slice(0, 10).forEach(league => {
              response += `✅ **${league.name}** (ID: ${league.league_id})\n`;
            });
            if (matchingLeagues.length > 10) {
              response += `... and ${matchingLeagues.length - 10} more matches\n`;
            }
            response += '\n';
          }
        }

        // Search for users
        if (username) {
          response += `**👤 Searching for user "${username}":**\n`;
          
          // Search through all leagues for this username
          let foundUser = false;
          const userLeagues = [];
          
          for (const league of cache.leagues) {
            try {
              const leagueData = await fetch(`https://api.sleeper.app/v1/league/${league.league_id}/users`).then(r => r.json());
              const user = leagueData.find(u => 
                (u.display_name && u.display_name.toLowerCase().includes(username.toLowerCase())) ||
                (u.username && u.username.toLowerCase().includes(username.toLowerCase())) ||
                (u.metadata?.team_name && u.metadata.team_name.toLowerCase().includes(username.toLowerCase()))
              );
              
              if (user) {
                foundUser = true;
                userLeagues.push({
                  league: league.name,
                  leagueId: league.league_id,
                  displayName: user.display_name,
                  username: user.username,
                  teamName: user.metadata?.team_name || '',
                  userId: user.user_id
                });
              }
            } catch (err) {
              // Skip this league if there's an error
            }
          }

          if (!foundUser) {
            response += `❌ No user found matching "${username}"\n`;
          } else {
            response += `✅ Found user in ${userLeagues.length} leagues:\n`;
            userLeagues.forEach(entry => {
              response += `**${entry.league}** (${entry.leagueId})\n`;
              response += `  - Display: ${entry.displayName}\n`;
              response += `  - Username: ${entry.username}\n`;
              response += `  - Team: ${entry.teamName}\n`;
              response += `  - User ID: ${entry.userId}\n\n`;
            });
          }
        }

        if (!leagueName && !username) {
          response += '❌ Please provide either a league_name or username to search for.';
        }

        // Limit response length for Discord
        if (response.length > 2000) {
          response = response.substring(0, 1990) + '\n...(truncated)';
        }

        await itx.editReply(response);

      } catch (error) {
        console.error('Debug command error:', error);
        await itx.editReply('❌ Error occurred during debug search.');
      }
    }

    if (commandName === 'ping_unverified') {
      // Admin-only check
      if (!itx.memberPermissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return itx.reply({ content: 'You need Manage Server to use this.', ephemeral: true });
      }

      // Check if unverified role is configured
      const { UNVERIFIED_ROLE_ID } = process.env;
      if (!UNVERIFIED_ROLE_ID) {
        return itx.reply({ content: '❌ UNVERIFIED_ROLE_ID environment variable is not configured.', ephemeral: true });
      }

      // Check throttling - 12 hours
      const now = Date.now();
      const twelveHours = 12 * 60 * 60 * 1000;
      
      if (global.lastPingUnverified && (now - global.lastPingUnverified) < twelveHours) {
        const timeLeft = twelveHours - (now - global.lastPingUnverified);
        const hoursLeft = Math.ceil(timeLeft / (60 * 60 * 1000));
        return itx.reply({ content: `⏰ Ping unverified is on cooldown. Try again in ${hoursLeft} hours.`, ephemeral: true });
      }

      await itx.deferReply({ ephemeral: true });

      const message = itx.options.getString('message', true);
      
      try {
        // Send message in current channel mentioning the unverified role
        const roleMessage = `<@&${UNVERIFIED_ROLE_ID}> ${message}`;
        await itx.channel.send(roleMessage);
        
        // Update throttle timestamp
        global.lastPingUnverified = now;
        
        // Get all members with the unverified role for DMs
        const guild = itx.guild;
        await guild.members.fetch(); // Ensure all members are cached
        
        const unverifiedMembers = guild.members.cache.filter(member => 
          member.roles.cache.has(UNVERIFIED_ROLE_ID)
        );
        
        let dmCount = 0;
        let dmFailures = 0;
        
        // Send DMs to users who can't see this channel
        for (const member of unverifiedMembers.values()) {
          try {
            // Check if member can view the current channel
            const permissions = itx.channel.permissionsFor(member);
            const canView = permissions?.has(['ViewChannel', 'ReadMessageHistory']);
            
            // Only DM if they can't see the channel
            if (!canView) {
              await member.send(message);
              dmCount++;
            }
          } catch (error) {
            dmFailures++;
            // User likely has DMs disabled, continue with others
          }
        }
        
        await itx.editReply({
          content: `✅ Message sent to ${unverifiedMembers.size} unverified members.\n📨 ${dmCount} DMs sent, ${dmFailures} DM failures.`
        });
        
      } catch (error) {
        console.error('Failed to ping unverified users:', error);
        await itx.editReply({
          content: '❌ Failed to send message to unverified users.'
        });
      }
    }

    if (commandName === 'unverified_list') {
      // Admin-only check
      if (!itx.memberPermissions.has(PermissionsBitField.Flags.ManageGuild)) {
        return itx.reply({ content: 'You need Manage Server to use this.', ephemeral: true });
      }

      // Check if unverified role is configured
      const { UNVERIFIED_ROLE_ID } = process.env;
      if (!UNVERIFIED_ROLE_ID) {
        return itx.reply({ content: '❌ UNVERIFIED_ROLE_ID environment variable is not configured.', ephemeral: true });
      }

      await itx.deferReply({ ephemeral: true });

      try {
        const guild = itx.guild;
        await guild.members.fetch(); // Ensure all members are cached
        
        const unverifiedMembers = guild.members.cache.filter(member => 
          member.roles.cache.has(UNVERIFIED_ROLE_ID)
        );
        
        const count = unverifiedMembers.size;
        
        if (count === 0) {
          return itx.editReply({ content: '✅ No unverified users found!' });
        }
        
        // Create a list of first 20 users for display
        const userList = Array.from(unverifiedMembers.values())
          .slice(0, 20)
          .map(member => `• ${member.displayName} (${member.user.username})`)
          .join('\n');
        
        const moreText = count > 20 ? `\n... and ${count - 20} more` : '';
        
        const embed = new EmbedBuilder()
          .setColor(0xFF6B6B)
          .setTitle('📋 Unverified Users')
          .setDescription(`**Total: ${count} users**\n\n${userList}${moreText}`)
          .setTimestamp();
        
        await itx.editReply({ embeds: [embed] });
        
      } catch (error) {
        console.error('Failed to get unverified list:', error);
        await itx.editReply({
          content: '❌ Failed to retrieve unverified users list.'
        });
      }
    }

    if (commandName === 'access') {
      // Admin-only check
      if (!itx.memberPermissions.has(PermissionsBitField.Flags.ManageRoles)) {
        return itx.reply({ content: 'You need Manage Roles to use this.', ephemeral: true });
      }

      const subcommand = itx.options.getSubcommand();
      await itx.deferReply({ ephemeral: true });

      try {
        if (subcommand === 'set_unverified_role') {
          const role = itx.options.getRole('role', true);
          
          const config = loadConfig();
          config.unverified_role_id = role.id;
          saveConfig(config);
          
          await itx.editReply({
            content: `✅ Set unverified role to ${role.name} (${role.id})`
          });
          
        } else if (subcommand === 'add_verified_role') {
          const role = itx.options.getRole('role', true);
          
          const config = loadConfig();
          if (!config.verified_role_ids.includes(role.id)) {
            config.verified_role_ids.push(role.id);
            saveConfig(config);
            
            await itx.editReply({
              content: `✅ Added ${role.name} to verified roles list`
            });
          } else {
            await itx.editReply({
              content: `⚠️ ${role.name} is already in the verified roles list`
            });
          }
          
        } else if (subcommand === 'remove_verified_role') {
          const role = itx.options.getRole('role', true);
          
          const config = loadConfig();
          const index = config.verified_role_ids.indexOf(role.id);
          if (index > -1) {
            config.verified_role_ids.splice(index, 1);
            saveConfig(config);
            
            await itx.editReply({
              content: `✅ Removed ${role.name} from verified roles list`
            });
          } else {
            await itx.editReply({
              content: `⚠️ ${role.name} was not in the verified roles list`
            });
          }
          
        } else if (subcommand === 'audit_unverified') {
          const dryRun = itx.options.getBoolean('dry_run') ?? false;
          
          const result = await auditUnverifiedRoles(dryRun);
          
          if (result.error) {
            return itx.editReply({ content: `❌ ${result.error}` });
          }
          
          let response = `${dryRun ? '🔍 **DRY RUN** - No changes made\n\n' : '✅ **Role Audit Complete**\n\n'}`;
          response += `**Added Unverified:** ${result.addedCount}\n`;
          response += `**Removed Unverified:** ${result.removedCount}`;
          
          if (result.errors.length > 0) {
            response += `\n\n**Errors (${result.errors.length}):**\n`;
            response += result.errors.slice(0, 5).map(err => `• ${err}`).join('\n');
            if (result.errors.length > 5) {
              response += `\n... and ${result.errors.length - 5} more`;
            }
          }
          
          await itx.editReply({ content: response });
          
        } else if (subcommand === 'force_verify') {
          const user = itx.options.getUser('user', true);
          const member = await itx.guild.members.fetch(user.id);
          
          if (!member) {
            return itx.editReply({ content: '❌ User not found in this server' });
          }
          
          try {
            await forceVerifyUser(member);
            await itx.editReply({
              content: `✅ Force verified ${member.user.tag} - removed Unverified role and added first verified role`
            });
          } catch (error) {
            await itx.editReply({
              content: `❌ Failed to force verify user: ${error.message}`
            });
          }
        }
      } catch (error) {
        console.error(`Failed to handle /access ${subcommand}:`, error);
        await itx.editReply({
          content: `❌ Failed to execute command: ${error.message}`
        });
      }
    }
  }

  // Button: start verify
  if (itx.isButton() && itx.customId === BTN_VERIFY) {
    const modal = new ModalBuilder()
      .setCustomId(MODAL_VERIFY)
      .setTitle('StatChasers Verification');

    const sleeperField = new TextInputBuilder()
      .setCustomId(INPUT_SLEEPSER)
      .setLabel('Your Sleeper username')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const row1 = new ActionRowBuilder().addComponents(sleeperField);
    modal.addComponents(row1);
    return itx.showModal(modal);
  }

  // Modal submit
  if (itx.isModalSubmit() && itx.customId === MODAL_VERIFY) {
    const sleeperUsername = itx.fields.getTextInputValue(INPUT_SLEEPSER).trim();
    const code = makeCode(6);
    verifyState.set(itx.user.id, { code, sleeperUsername, createdAt: Date.now() });

    const checkRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(BTN_CHECK).setLabel('Check Now').setStyle(ButtonStyle.Success)
    );

    const instructions = [
      `Thanks! Your one-time code is **${code}**.`,
      '',
      `1) Open any StatChasers league you’re in on Sleeper.`,
      `2) Go to **Team Settings → Team Name** and temporarily add **${code}** to it.`,
      `3) Click **Check Now** here within 10 minutes.`,
      '',
      `We’ll confirm ownership, count your leagues, and assign your tier + format roles automatically.`
    ].join('\n');

    return itx.reply({ content: instructions, components: [checkRow], ephemeral: true });
  }

  // Button: check now
  if (itx.isButton() && itx.customId === BTN_CHECK) {
    const state = verifyState.get(itx.user.id);
    if (!state) {
      return itx.reply({ content: 'No active verification session. Click **Verify** again.', ephemeral: true });
    }
    const { code, sleeperUsername, createdAt } = state;
    if (Date.now() - createdAt > 10 * 60 * 1000) {
      verifyState.delete(itx.user.id);
      return itx.reply({ content: 'Verification timed out. Please click **Verify** again.', ephemeral: true });
    }

    await itx.deferReply({ ephemeral: true });

    // Check via roster team_name
    const check = await checkOwnershipByTeamName(sleeperUsername, code);
    if (!check.ok) {
      return itx.editReply(`❌ Code not found in your team names yet.\n\n**Please double-check:**\n• You changed your **Team Name** to \`username - ${code}\` in a **StatChasers league**\n• Wait a few minutes then hit **"Check Now"** again - there's a delay in Sleeper's API\n\n**Still not working?**\n• Close/reopen Sleeper app completely\n• Make sure you updated **Team Name** (not Display Name)`);
    }

    // Assign roles
    let res;
    try {
      res = await assignRolesForUser(itx.guild, itx.user.id, check.userId);
      console.log(`✅ Successfully assigned roles to ${itx.user.username}: ${res.count} leagues, formats: ${res.formats.join(', ')}`);
    } catch (roleError) {
      console.error(`❌ Role assignment failed for ${itx.user.username}:`, roleError.message);
      return itx.editReply(`❌ Verification succeeded but role assignment failed: ${roleError.message}\n\nPlease contact an admin to manually assign your roles.`);
    }

    verifyState.delete(itx.user.id);

    // Log
    try {
      const logCh = await client.channels.fetch(MOD_LOG_CHANNEL_ID);
      if (logCh && logCh.type === ChannelType.GuildText) {
        await logCh.send(
          `✅ **Verified**: <@${itx.user.id}> | Sleeper: **${sleeperUsername}** | Leagues: **${res.count}** | Formats: **${res.formats.join(', ') || 'None'}**`
        );
      }
    } catch {}

    const leagueLinks = (cache.userIndex.get(check.userId) || [])
      .slice(0, 5) // avoid huge replies
      .map(x => `<${leagueUrl(x.league_id)}>`)
      .join('\n');

    await itx.editReply([
      `✅ Verified **${sleeperUsername}**`,
      `Leagues found: **${res.count}**`,
      `Formats: **${res.formats.join(', ') || 'None'}**`,
      leagueLinks ? '\nRecent leagues:\n' + leagueLinks : ''
    ].join('\n'));
  }
  } catch (error) {
    console.error('Interaction error:', error);
    // Try to respond if possible
    try {
      if (!itx.replied && !itx.deferred) {
        await itx.reply({ content: 'Something went wrong. Please try again.', ephemeral: true });
      } else if (itx.deferred) {
        await itx.editReply('Something went wrong. Please try again.');
      }
    } catch (e) {
      console.error('Failed to send error response:', e);
    }
  }
});

client.login(DISCORD_TOKEN);
