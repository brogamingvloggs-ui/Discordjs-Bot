const { SlashCommandBuilder, ChannelType, EmbedBuilder } = require('discord.js');
const { OSINTSearcher } = require('../utils/osint');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('archive')
    .setDescription('Archive a user\'s information in a forum thread')
    .addUserOption(option =>
      option.setName('user')
        .setDescription('The user to archive')
        .setRequired(true))
    .addChannelOption(option =>
      option.setName('forum')
        .setDescription('The forum channel to create the archive in (optional)')
        .addChannelTypes(ChannelType.GuildForum)
        .setRequired(false))
    .setDMPermission(false),

  async execute(app, interaction) {
    try {
      if (!interaction.inGuild()) {
        return interaction.reply('❌ This command can only be used in a server.');
      }

      await interaction.deferReply();

      const user = interaction.options.getUser('user');
      const forumChannel = interaction.options.getChannel('forum') || 
        interaction.guild.channels.cache.get(process.env.FORUM_CHANNEL_ID);

      if (!forumChannel || forumChannel.type !== ChannelType.GuildForum) {
        return interaction.editReply('Forum channel not found or invalid. Please specify a forum channel or set FORUM_CHANNEL_ID.');
      }

      // Fetch guild member if exists
      let member;
      try {
        member = await interaction.guild.members.fetch(user.id);
      } catch {
        member = null;
      }

      // Prepare thread title - handle new username system
      const threadTitle = user.discriminator === '0' ? 
        `${user.username} (${user.id})` : 
        `${user.username}#${user.discriminator} (${user.id})`;

      // Create embed with user information
      const embed = new EmbedBuilder()
        .setTitle('User Archive')
        .setColor(0x5865F2)
        .setThumbnail(user.displayAvatarURL({ extension: 'png', size: 512 }))
        .addFields([
          { name: 'Username', value: user.discriminator === '0' ? user.username : `${user.username}#${user.discriminator}`, inline: true },
          { name: 'User ID', value: user.id, inline: true },
          { name: 'Bot', value: user.bot ? 'Yes' : 'No', inline: true },
          { name: 'Account Created', value: `<t:${Math.floor(user.createdAt.getTime() / 1000)}:F>`, inline: false }
        ])
        .setTimestamp();

      // Add banner if available
      if (user.bannerURL()) {
        embed.setImage(user.bannerURL({ extension: 'png', size: 1024 }));
      }

      // Add server-specific information if member exists
      if (member) {
        const roles = member.roles.cache
          .filter(r => r.id !== interaction.guild.id)
          .map(r => r.name)
          .join(', ') || 'None';
        
        const permissions = member.permissions.toArray().slice(0, 10).join(', ') || 'None';
        const morePerms = member.permissions.toArray().length > 10 ? '...' : '';
        
        embed.addFields([
          { name: 'Nickname', value: member.nickname || 'None', inline: true },
          { name: 'Join Date', value: `<t:${Math.floor(member.joinedAt.getTime() / 1000)}:F>`, inline: true },
          { name: 'Boosting Since', value: member.premiumSince ? `<t:${Math.floor(member.premiumSince.getTime() / 1000)}:F>` : 'Not boosting', inline: true },
          { name: 'Roles', value: roles.length > 1024 ? roles.substring(0, 1021) + '...' : roles, inline: false },
          { name: 'Permissions', value: (permissions + morePerms).length > 1024 ? (permissions + morePerms).substring(0, 1021) + '...' : permissions + morePerms, inline: false }
        ]);
      } else {
        embed.addFields([
          { name: 'Server Status', value: 'Not in server', inline: false }
        ]);
      }

      // Perform OSINT username search
      console.log(`Starting OSINT search for username: ${user.username}`);
      const osintSearcher = new OSINTSearcher();
      const embeds = [embed]; // Start with the user archive embed
      
      try {
        // Update user about OSINT search in progress
        await interaction.editReply(`🔍 Archiving ${user.tag} and performing OSINT username search...`);
        
        const osintResult = await osintSearcher.searchUsername(user.username, {
          timeout: 25, // Reduced timeout for better UX
          maxResults: 15
        });
        
        // Create OSINT embed
        const osintEmbedData = osintSearcher.formatForDiscord(osintResult, 10);
        const osintEmbed = new EmbedBuilder()
          .setTitle(osintEmbedData.title)
          .setDescription(osintEmbedData.description)
          .setColor(osintEmbedData.color)
          .addFields(osintEmbedData.fields);
          
        if (osintEmbedData.footer) {
          osintEmbed.setFooter(osintEmbedData.footer);
        }
        
        embeds.push(osintEmbed);
        
        console.log(`OSINT search completed for ${user.username}: ${osintResult.totalFound || 0} platforms found`);
      } catch (osintError) {
        console.error('OSINT search failed:', osintError);
        // Create error embed
        const errorEmbed = new EmbedBuilder()
          .setTitle('🔍 OSINT Search Failed')
          .setDescription(`Could not perform username search for **${user.username}**`)
          .setColor(0xFF4444)
          .addFields([
            { name: 'Error', value: osintError.message || 'Unknown error occurred', inline: false }
          ]);
        embeds.push(errorEmbed);
      }
      
      // Create thread in forum channel with all embeds
      const thread = await forumChannel.threads.create({
        name: threadTitle,
        autoArchiveDuration: 1440,
        reason: `Archiving user ${user.tag} with OSINT search`,
        message: { embeds }
      });

      await interaction.editReply(`✅ Archived ${user.tag} with OSINT search results in thread: **${thread.name}**`);
    } catch (error) {
      console.error('Archive command error:', error);
      if (interaction.deferred) {
        await interaction.editReply('❌ An error occurred while archiving the user.');
      } else {
        await interaction.reply('❌ An error occurred while archiving the user.');
      }
    }
  }
};