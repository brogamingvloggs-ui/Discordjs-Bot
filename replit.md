# Discord Bot

## Overview

A Discord bot application built with Discord.js v14 that provides slash command functionality with automatic command loading and registration. The bot features a modular command system where commands are dynamically loaded from the `./commands` directory and automatically registered with Discord's REST API. The primary functionality includes user archiving capabilities that create forum threads with user information and basic utility commands.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Bot Framework
- **Discord.js v14**: Core Discord API wrapper providing modern features like slash commands, intents-based event handling, and improved performance
- **Modular Command System**: Commands are stored as separate modules in the `./commands` directory and automatically loaded at startup
- **REST API Integration**: Uses Discord's REST API for command registration, ensuring commands are properly synchronized with Discord

### Application Structure
- **Main App Class**: Central application manager that initializes the Discord client with required intents and manages bot lifecycle
- **Commands Class**: Handles command loading, caching using Discord.js Collection, and interaction event listening
- **Auto-loading Mechanism**: Dynamically discovers and loads all command files from the commands directory

### Event System
- **Gateway Intents**: Configured with Guilds and GuildMessages intents for basic server functionality
- **Partials**: Supports User and GuildMember partials for handling incomplete data structures
- **Interaction Handling**: Centralized interaction listener that routes slash command executions to appropriate handlers

### Command Architecture
- **Slash Command Builders**: Each command uses Discord.js SlashCommandBuilder for type-safe command definitions
- **Execution Pattern**: Commands export data (command definition) and execute function for consistent interface
- **Error Handling**: Built-in error catching and user feedback for command failures

### User Archiving System
- **Forum Thread Creation**: Creates threads in specified forum channels with user information
- **User Data Collection**: Gathers comprehensive user data including username, ID, avatar, account creation date
- **Member Information**: Collects server-specific data like join date, roles, and nickname when available
- **Embed Formatting**: Presents user information in structured, visually appealing Discord embeds

## External Dependencies

### Core Dependencies
- **discord.js**: Primary Discord API library for bot functionality and client management
- **@discordjs/rest**: REST API client for command registration and Discord API interactions
- **discord-api-types**: TypeScript definitions and constants for Discord API structures

### Environment Configuration
- **TOKEN**: Discord bot token for authentication (required)
- **CLIENT_ID**: Discord application client ID for command registration (required)
- **FORUM_CHANNEL_ID**: Default forum channel ID for user archiving (optional)

### Discord API Integration
- **Gateway Connection**: Maintains persistent connection to Discord for real-time events
- **Slash Commands API**: Registers and handles application commands through Discord's interaction system
- **Guild Forums API**: Creates and manages forum threads for user archiving functionality