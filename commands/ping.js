const { SlashCommandBuilder } = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ping')
                .setDescription('Ping the bot'),

  async execute(app, interaction) {
                try {
      interaction.reply('Pong!');
                } catch (err) {
      console.log(`${err.name}: ${err.message}`);
      interaction.reply('Something went wrong!');
                }
        }
};
