import { Client, GatewayIntentBits, SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, CommandInteraction, ChatInputCommandInteraction, ButtonInteraction, ModalSubmitInteraction, ChannelType } from 'discord.js';
import { SleeperAPI } from './sleeper-api';
import { cacheManager } from './cache-manager';
import { storage } from '../storage';
import { randomBytes } from 'crypto';

export class DiscordBot {
  private client: Client;
  private sleeperAPI: SleeperAPI;
  private guildId: string;
  private modLogChannelId: string;
  private roleIds: Record<string, string>;
  private lastPingUnverified: number = 0;

  constructor() {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages
      ]
    });

    this.sleeperAPI = new SleeperAPI();
    this.guildId = process.env.GUILD_ID || '';
    this.modLogChannelId = process.env.MOD_LOG_CHANNEL_ID || '';
    
    this.roleIds = {
      tier_1_5: process.env.ROLE_TIER_1_5 || '',
      tier_6_25: process.env.ROLE_TIER_6_25 || '',
      tier_26_50: process.env.ROLE_TIER_26_50 || '',
      tier_51_99: process.env.ROLE_TIER_51_99 || '',
      tier_100_plus: process.env.ROLE_TIER_100_PLUS || '',
      redraft: process.env.ROLE_REDRAFT || '',
      redraft_bb: process.env.ROLE_REDRAFT_BB || '',
      dynasty: process.env.ROLE_DYNASTY || '',
      dynasty_bb: process.env.ROLE_DYNASTY_BB || '',
      unverified: process.env.UNVERIFIED_ROLE_ID || ''
    };

    this.setupEventHandlers();
  }

  private setupEventHandlers(): void {
    this.client.once('ready', async () => {
      console.log(`Discord bot logged in as ${this.client.user?.tag}`);
      // Register commands after client is ready
      await this.setupCommands();
      // Initial cache refresh
      cacheManager.refreshCache();
    });

    this.client.on('interactionCreate', async (interaction) => {
      try {
        if (interaction.isChatInputCommand()) {
          await this.handleSlashCommand(interaction);
        } else if (interaction.isButton()) {
          await this.handleButtonInteraction(interaction);
        } else if (interaction.isModalSubmit()) {
          await this.handleModalSubmit(interaction);
        }
      } catch (error) {
        console.error('=== INTERACTION ERROR ===');
        console.error('Command:', interaction.isChatInputCommand() ? interaction.commandName : 'not-command');
        console.error('CustomId:', interaction.isButton() ? interaction.customId : 'not-button');
        console.error('Replied:', 'replied' in interaction ? interaction.replied : 'N/A');
        console.error('Deferred:', 'deferred' in interaction ? interaction.deferred : 'N/A');
        console.error('Error details:', error);
        console.error('========================');
        
        try {
          if (interaction.isRepliable()) {
            const hasReplied = 'replied' in interaction && interaction.replied;
            const hasDeferred = 'deferred' in interaction && interaction.deferred;
            
            if (!hasReplied && !hasDeferred) {
              await interaction.reply({ 
                content: 'An error occurred while processing your request.', 
                flags: 64 // 64 = Ephemeral flag
              });
            } else if (hasDeferred && !hasReplied) {
              await interaction.editReply({ 
                content: 'An error occurred while processing your request.'
              });
            }
          }
        } catch (replyError) {
          console.error('Failed to send error message:', replyError);
        }
      }
    });
  }

  private async setupCommands(): Promise<void> {
    if (!process.env.DISCORD_TOKEN) {
      console.log('Skipping command setup - no Discord token provided');
      return;
    }

    const commands = [
      new SlashCommandBuilder()
        .setName('setup_verify')
        .setDescription('Posts the verification panel in the current channel'),
      
      new SlashCommandBuilder()
        .setName('refresh_cache')
        .setDescription('Manually refresh the Sleeper data cache'),
      
      new SlashCommandBuilder()
        .setName('rolesync')
        .setDescription('Recompute roles for a member')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('Discord user to sync roles for')
            .setRequired(true))
        .addStringOption(option =>
          option.setName('sleeper_username')
            .setDescription('Sleeper username')
            .setRequired(true)),
      
      new SlashCommandBuilder()
        .setName('whois')
        .setDescription('Show league count and formats for a user')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('Discord user to lookup')
            .setRequired(false))
        .addStringOption(option =>
          option.setName('sleeper_username')
            .setDescription('Sleeper username to lookup')
            .setRequired(false)),
      
      new SlashCommandBuilder()
        .setName('ping_unverified')
        .setDescription('Send reminder message to unverified users')
        .addStringOption(option =>
          option.setName('message')
            .setDescription('Custom message to send to unverified users')
            .setRequired(true)),
      
      new SlashCommandBuilder()
        .setName('unverified_list')
        .setDescription('Show count and list of unverified users')
    ];

    try {
      const guild = await this.client.guilds.fetch(this.guildId);
      await guild.commands.set(commands);
      console.log('Slash commands registered successfully');
    } catch (error) {
      console.error('Failed to register slash commands:', error);
    }
  }

  private async handleSlashCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    switch (interaction.commandName) {
      case 'setup_verify':
        await this.setupVerifyPanel(interaction);
        break;
      case 'refresh_cache':
        await this.refreshCache(interaction);
        break;
      case 'rolesync':
        await this.roleSync(interaction);
        break;
      case 'whois':
        await this.whoIs(interaction);
        break;
      case 'ping_unverified':
        await this.pingUnverified(interaction);
        break;
      case 'unverified_list':
        await this.unverifiedList(interaction);
        break;
    }
  }

  private async setupVerifyPanel(interaction: ChatInputCommandInteraction): Promise<void> {
    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('🛡️ StatChasers Verification')
      .setDescription('Verify your membership in StatChasers leagues to get access to tier and format roles!')
      .addFields(
        { name: '📊 How it works:', value: '1. Click "Verify" below\n2. Enter your Sleeper username\n3. Add the verification code to one of your team names\n4. Get your roles automatically assigned!' },
        { name: '🏆 Tier Roles:', value: '• 1-5 leagues: Intern Scout\n• 6-25 leagues: Position Coach\n• 26-50 leagues: Coordinator\n• 51-99 leagues: General Manager\n• 100+ leagues: Commissioner of Chaos' },
        { name: '🎯 Format Roles:', value: '• Redraft Player\n• Dynasty Player\n• Redraft BB Player\n• Dynasty BB Player' }
      )
      .setFooter({ text: 'Verification typically takes under 2 minutes' });

    const button = new ButtonBuilder()
      .setCustomId('start_verification')
      .setLabel('🚀 Start Verification')
      .setStyle(ButtonStyle.Primary);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button);

    await interaction.reply({
      embeds: [embed],
      components: [row]
    });

    await this.logAction('setup_verify_panel', interaction.user.id, null, {
      channelId: interaction.channelId
    });
  }

  private async handleButtonInteraction(interaction: ButtonInteraction): Promise<void> {
    if (interaction.customId === 'start_verification') {
      const modal = new ModalBuilder()
        .setCustomId('verification_modal')
        .setTitle('StatChasers Verification');

      const usernameInput = new TextInputBuilder()
        .setCustomId('sleeper_username')
        .setLabel('Your Sleeper Username')
        .setStyle(TextInputStyle.Short)
        .setRequired(true)
        .setMaxLength(50);

      const row = new ActionRowBuilder<TextInputBuilder>().addComponents(usernameInput);
      modal.addComponents(row);

      await interaction.showModal(modal);
    } else if (interaction.customId.startsWith('complete_verification_')) {
      await this.completeVerification(interaction);
    }
  }

  private async handleModalSubmit(interaction: ModalSubmitInteraction): Promise<void> {
    if (interaction.customId === 'verification_modal') {
      await interaction.deferReply({ flags: 64 }); // 64 = Ephemeral flag

      const sleeperUsername = interaction.fields.getTextInputValue('sleeper_username');
      
      // Check if user already verified
      const existingVerification = await storage.getVerificationByDiscordId(interaction.user.id);
      if (existingVerification && existingVerification.isVerified) {
        await interaction.editReply({
          content: '✅ You are already verified! Use `/rolesync` if you need to update your roles.'
        });
        return;
      }

      // Fetch Sleeper user
      const sleeperUser = await this.sleeperAPI.getUserByUsername(sleeperUsername);
      if (!sleeperUser) {
        await interaction.editReply({
          content: '❌ Sleeper username not found. Please check your spelling and try again.'
        });
        return;
      }

      // Generate verification code
      const verificationCode = randomBytes(4).toString('hex').toUpperCase();

      // Store verification attempt
      await storage.createVerification({
        discordUserId: interaction.user.id,
        sleeperUsername: sleeperUser.username,
        sleeperUserId: sleeperUser.user_id,
        verificationCode,
        isVerified: false,
        leagueCount: 0,
        formats: []
      });

      const embed = new EmbedBuilder()
        .setColor(0xFAA61A)
        .setTitle('🔑 Verification Code Generated')
        .setDescription(`Your verification code is: **${verificationCode}**`)
        .addFields(
          { name: '📝 Next Steps:', value: `1. Go to any of your Sleeper leagues\n2. Change your team name to: **${sleeperUser.username} ${verificationCode}**\n3. Click "Complete Verification" below\n4. Change your team name back after verification` },
          { name: '💡 Example:', value: `If your username is "johndoe", set your team name to:\n**johndoe ${verificationCode}**` },
          { name: '⏰ Important:', value: 'You have 10 minutes to complete this verification.' }
        )
        .setFooter({ text: 'This code will expire in 10 minutes' });

      const button = new ButtonBuilder()
        .setCustomId(`complete_verification_${interaction.user.id}`)
        .setLabel('✅ Complete Verification')
        .setStyle(ButtonStyle.Success);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button);

      await interaction.editReply({
        embeds: [embed],
        components: [row]
      });

      await this.logAction('verification_code_generated', interaction.user.id, sleeperUsername, {
        code: verificationCode
      });

      // Set timeout to clean up unverified attempts
      setTimeout(async () => {
        const verification = await storage.getVerificationByDiscordId(interaction.user.id);
        if (verification && !verification.isVerified && verification.verificationCode === verificationCode) {
          await storage.deleteVerification(verification.id);
        }
      }, 10 * 60 * 1000);
    } else if (interaction.customId.startsWith('complete_verification_')) {
      // Handle completion through button interaction, not modal submit
      return;
    }
  }

  private async completeVerification(interaction: ButtonInteraction): Promise<void> {
    await interaction.deferReply({ flags: 64 }); // 64 = Ephemeral flag

    const verification = await storage.getVerificationByDiscordId(interaction.user.id);
    if (!verification || verification.isVerified) {
      await interaction.editReply({
        content: '❌ No pending verification found or already verified.'
      });
      return;
    }

    // Check verification code in user's team names
    const codeFound = await cacheManager.checkVerificationCode(
      verification.sleeperUserId, 
      verification.verificationCode!
    );

    if (!codeFound) {
      await interaction.editReply({
        content: `❌ Verification code **${verification.verificationCode}** not found in any of your team names.\n\n**Please double-check:**\n• You changed your **Team Name** to \`username - ${verification.verificationCode}\` in a **StatChasers league**\n• Wait a few minutes then hit **"Check Now"** again - there's a delay in Sleeper's API\n\n**Still not working?**\n• Close/reopen Sleeper app completely\n• Make sure you updated **Team Name** (not Display Name)\n• If failing after 10+ minutes, the code may have changed`
      });
      return;
    }

    // Calculate user's league data
    const leagueCount = cacheManager.getUserLeagueCount(verification.sleeperUserId);
    const formats = cacheManager.getUserFormats(verification.sleeperUserId);

    // Update verification
    await storage.updateVerification(verification.id, {
      isVerified: true,
      leagueCount,
      formats,
      verificationCode: null
    });

    // Assign roles
    await this.assignRoles(interaction.user.id, leagueCount, formats);

    const embed = new EmbedBuilder()
      .setColor(0x3BA55D)
      .setTitle('✅ Verification Complete!')
      .setDescription(`Welcome to StatChasers, **${verification.sleeperUsername}**!`)
      .addFields(
        { name: '📊 Your Stats:', value: `**${leagueCount}** leagues found` },
        { name: '🏆 Tier Role:', value: this.getTierRoleName(leagueCount) },
        { name: '🎯 Format Roles:', value: formats.map(f => this.getFormatRoleName(f)).join(', ') || 'None' }
      );

    await interaction.editReply({ embeds: [embed] });

    await this.logAction('verification_completed', interaction.user.id, verification.sleeperUsername, {
      leagueCount,
      formats,
      tierRole: this.getTierRoleName(leagueCount)
    });
  }

  private async assignRoles(discordUserId: string, leagueCount: number, formats: string[]): Promise<void> {
    try {
      const guild = await this.client.guilds.fetch(this.guildId);
      const member = await guild.members.fetch(discordUserId);

      // Remove existing tier roles
      const tierRoleIds = Object.values(this.roleIds).filter((_, index) => index < 5);
      await member.roles.remove(tierRoleIds);

      // Assign new tier role
      const tierRole = this.getTierRole(leagueCount);
      if (tierRole && this.roleIds[tierRole]) {
        await member.roles.add(this.roleIds[tierRole]);
      }

      // Assign format roles
      for (const format of formats) {
        if (this.roleIds[format]) {
          await member.roles.add(this.roleIds[format]);
        }
      }
    } catch (error) {
      console.error('Failed to assign roles:', error);
    }
  }

  private getTierRole(leagueCount: number): string | null {
    if (leagueCount >= 100) return 'tier_100_plus';
    if (leagueCount >= 51) return 'tier_51_99';
    if (leagueCount >= 26) return 'tier_26_50';
    if (leagueCount >= 6) return 'tier_6_25';
    if (leagueCount >= 1) return 'tier_1_5';
    return null;
  }

  private getTierRoleName(leagueCount: number): string {
    if (leagueCount >= 100) return 'Commissioner of Chaos';
    if (leagueCount >= 51) return 'General Manager';
    if (leagueCount >= 26) return 'Coordinator (OC/DC)';
    if (leagueCount >= 6) return 'Position Coach';
    if (leagueCount >= 1) return 'Intern Scout';
    return 'No role assigned';
  }

  private getFormatRoleName(format: string): string {
    switch (format) {
      case 'redraft': return 'Redraft Player';
      case 'dynasty': return 'Dynasty Player';
      case 'redraft_bb': return 'Redraft BB Player';
      case 'dynasty_bb': return 'Dynasty BB Player';
      default: return format;
    }
  }

  private async refreshCache(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply({ flags: 64 }); // 64 = Ephemeral flag
    
    await cacheManager.refreshCache();
    const stats = cacheManager.getCacheStats();

    await interaction.editReply({
      content: `✅ Cache refreshed successfully!\n📊 **${stats.leagueCount}** leagues, **${stats.userCount}** users indexed`
    });

    await this.logAction('cache_refreshed', interaction.user.id, null, stats);
  }

  private async roleSync(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply({ flags: 64 }); // 64 = Ephemeral flag

    const targetUser = interaction.options.getUser('user', true);
    const sleeperUsername = interaction.options.getString('sleeper_username', true);
    
    if (!targetUser || !sleeperUsername) {
      await interaction.editReply({
        content: '❌ Missing required parameters.'
      });
      return;
    }

    const sleeperUser = await this.sleeperAPI.getUserByUsername(sleeperUsername);
    if (!sleeperUser) {
      await interaction.editReply({
        content: '❌ Sleeper username not found.'
      });
      return;
    }

    const leagueCount = cacheManager.getUserLeagueCount(sleeperUser.user_id);
    const formats = cacheManager.getUserFormats(sleeperUser.user_id);

    await this.assignRoles(targetUser.id, leagueCount, formats);

    // Update verification record
    let verification = await storage.getVerificationByDiscordId(targetUser.id);
    if (verification) {
      await storage.updateVerification(verification.id, {
        leagueCount,
        formats,
        sleeperUsername: sleeperUser.username,
        sleeperUserId: sleeperUser.user_id
      });
    } else {
      await storage.createVerification({
        discordUserId: targetUser.id,
        sleeperUsername: sleeperUser.username,
        sleeperUserId: sleeperUser.user_id,
        isVerified: true,
        leagueCount,
        formats
      });
    }

    await interaction.editReply({
      content: `✅ Roles synced for <@${targetUser.id}>!\n📊 **${leagueCount}** leagues\n🏆 ${this.getTierRoleName(leagueCount)}\n🎯 ${formats.map(f => this.getFormatRoleName(f)).join(', ') || 'No format roles'}`
    });

    await this.logAction('role_sync', interaction.user.id, sleeperUsername, {
      targetUserId: targetUser.id,
      leagueCount,
      formats
    });
  }

  private async whoIs(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply({ flags: 64 }); // 64 = Ephemeral flag

    const targetUser = interaction.options.getUser('user');
    const sleeperUsername = interaction.options.getString('sleeper_username');

    if (!targetUser && !sleeperUsername) {
      await interaction.editReply({
        content: '❌ Please provide either a Discord user or Sleeper username.'
      });
      return;
    }

    let verification: any = null;
    let userData: any = null;

    if (targetUser) {
      verification = await storage.getVerificationByDiscordId(targetUser.id);
      if (verification) {
        userData = {
          sleeperUsername: verification.sleeperUsername,
          leagueCount: verification.leagueCount,
          formats: verification.formats
        };
      }
    } else if (sleeperUsername) {
      const sleeperUser = await this.sleeperAPI.getUserByUsername(sleeperUsername);
      if (sleeperUser) {
        userData = {
          sleeperUsername: sleeperUser.username,
          leagueCount: cacheManager.getUserLeagueCount(sleeperUser.user_id),
          formats: cacheManager.getUserFormats(sleeperUser.user_id)
        };
      }
    }

    if (!userData) {
      await interaction.editReply({
        content: '❌ User not found or not verified.'
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle(`📋 User Info: ${userData.sleeperUsername}`)
      .addFields(
        { name: '📊 League Count:', value: userData.leagueCount.toString(), inline: true },
        { name: '🏆 Tier Role:', value: this.getTierRoleName(userData.leagueCount), inline: true },
        { name: '🎯 Format Roles:', value: userData.formats.map((f: string) => this.getFormatRoleName(f)).join('\n') || 'None', inline: false }
      );

    await interaction.editReply({ embeds: [embed] });
  }

  private async logAction(action: string, discordUserId: string | null, sleeperUsername: string | null, details: any): Promise<void> {
    try {
      await storage.createAuditLog({
        action,
        discordUserId,
        sleeperUsername,
        details
      });

      // Also log to Discord mod channel
      if (this.modLogChannelId) {
        const channel = await this.client.channels.fetch(this.modLogChannelId);
        if (channel && channel.type === ChannelType.GuildText) {
          const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(`🔍 ${action}`)
            .addFields(
              { name: 'User:', value: discordUserId ? `<@${discordUserId}>` : 'System', inline: true },
              { name: 'Sleeper:', value: sleeperUsername || 'N/A', inline: true },
              { name: 'Details:', value: JSON.stringify(details, null, 2).slice(0, 1000), inline: false }
            )
            .setTimestamp();

          await channel.send({ embeds: [embed] });
        }
      }
    } catch (error) {
      console.error('Failed to log action:', error);
    }
  }

  private async pingUnverified(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply({ ephemeral: true });

    // Check if unverified role is configured
    if (!this.roleIds.unverified) {
      await interaction.editReply({
        content: '❌ UNVERIFIED_ROLE_ID environment variable is not configured.'
      });
      return;
    }

    // Check throttling - 12 hours = 12 * 60 * 60 * 1000 milliseconds
    const now = Date.now();
    const twelveHours = 12 * 60 * 60 * 1000;
    
    if (this.lastPingUnverified && (now - this.lastPingUnverified) < twelveHours) {
      const timeLeft = twelveHours - (now - this.lastPingUnverified);
      const hoursLeft = Math.ceil(timeLeft / (60 * 60 * 1000));
      await interaction.editReply({
        content: `⏰ Ping unverified is on cooldown. Try again in ${hoursLeft} hours.`
      });
      return;
    }

    const message = interaction.options.getString('message', true);
    
    try {
      // Send message in current channel mentioning the unverified role
      const roleMessage = `<@&${this.roleIds.unverified}> ${message}`;
      const channel = interaction.channel;
      if (channel && 'send' in channel) {
        await channel.send(roleMessage);
      }
      
      // Update throttle timestamp
      this.lastPingUnverified = now;
      
      // Get all members with the unverified role for DMs
      const guild = await this.client.guilds.fetch(this.guildId);
      await guild.members.fetch(); // Ensure all members are cached
      
      const unverifiedMembers = guild.members.cache.filter(member => 
        member.roles.cache.has(this.roleIds.unverified)
      );
      
      let dmCount = 0;
      let dmFailures = 0;
      
      // Send DMs to users who can't see this channel
      const memberArray = Array.from(unverifiedMembers.values());
      for (const member of memberArray) {
        try {
          // Check if member can view the current channel
          const channel = interaction.channel;
          if (channel && 'permissionsFor' in channel) {
            const permissions = channel.permissionsFor(member);
            const canView = permissions?.has(['ViewChannel', 'ReadMessageHistory']);
            
            // Only DM if they can't see the channel
            if (!canView) {
              await member.send(message);
              dmCount++;
            }
          } else {
            // If we can't check permissions, send DM anyway
            await member.send(message);
            dmCount++;
          }
        } catch (error) {
          dmFailures++;
          // User likely has DMs disabled, continue with others
        }
      }
      
      await interaction.editReply({
        content: `✅ Message sent to ${unverifiedMembers.size} unverified members.\n📨 ${dmCount} DMs sent, ${dmFailures} DM failures.`
      });
      
      // Log the action
      await this.logAction('ping_unverified', interaction.user.id, null, {
        message,
        unverifiedCount: unverifiedMembers.size,
        dmCount,
        dmFailures
      });
      
    } catch (error) {
      console.error('Failed to ping unverified users:', error);
      await interaction.editReply({
        content: '❌ Failed to send message to unverified users.'
      });
    }
  }

  private async unverifiedList(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.deferReply({ ephemeral: true });

    // Check if unverified role is configured
    if (!this.roleIds.unverified) {
      await interaction.editReply({
        content: '❌ UNVERIFIED_ROLE_ID environment variable is not configured.'
      });
      return;
    }

    try {
      const guild = await this.client.guilds.fetch(this.guildId);
      await guild.members.fetch(); // Ensure all members are cached
      
      const unverifiedMembers = guild.members.cache.filter(member => 
        member.roles.cache.has(this.roleIds.unverified)
      );
      
      const count = unverifiedMembers.size;
      
      if (count === 0) {
        await interaction.editReply({
          content: '✅ No unverified users found!'
        });
        return;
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
      
      await interaction.editReply({ embeds: [embed] });
      
    } catch (error) {
      console.error('Failed to get unverified list:', error);
      await interaction.editReply({
        content: '❌ Failed to retrieve unverified users list.'
      });
    }
  }

  async start(): Promise<void> {
    const token = process.env.DISCORD_TOKEN;
    if (!token) {
      console.log('DISCORD_TOKEN not provided - running in development mode without Discord bot functionality');
      return;
    }

    await this.client.login(token);
  }

  getClient(): Client {
    return this.client;
  }

  isReady(): boolean {
    return this.client.isReady();
  }
}

// Singleton instance
export const discordBot = new DiscordBot();
