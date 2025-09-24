const { Client, GatewayIntentBits, Partials, Events } = require('discord.js');
const Commands = require('./commands.js');

/**
 * The main app
 */
class App {
  constructor(token) {
    if (!token) throw Error('Please add a bot TOKEN');

    this.token = token;

    this.client = new Client({
      // Intents define what events your bot receives
      // https://discordjs.guide/popular-topics/intents.html
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages
      ],
      partials: [Partials.User, Partials.GuildMember]
    });

    this.commands = new Commands(this);
  }

  /**
   * Start the bot
   */
  async start() {
    await this.commands.load();

    this.client.once(Events.ClientReady, () => {
      console.log('Bot started');
      this.commands.listen();
    });
    await this.client.login(this.token);
  }
}

// Add your bot TOKEN to your secrets (environment variables)
// https://discordjs.guide/preparations/setting-up-a-bot-application.html
let app = new App(process.env.TOKEN);
app.start();
