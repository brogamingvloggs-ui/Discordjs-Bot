const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');

/**
 * OSINT Username Search Module
 * Uses Sherlock to search for usernames across multiple social platforms
 */
class OSINTSearcher {
  constructor() {
    this.sherlockPath = path.join(process.cwd(), 'sherlock');
    this.timeout = 30; // seconds
    this.maxRetries = 2;
  }

  /**
   * Check if Sherlock is properly installed and accessible
   * @returns {Promise<boolean>} True if Sherlock is accessible
   */
  async checkSherlockAvailability() {
    try {
      const testProcess = spawn('python', ['-c', 'import sherlock_project; print("OK")'], {
        cwd: this.sherlockPath,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      
      return new Promise((resolve) => {
        let output = '';
        testProcess.stdout.on('data', (data) => {
          output += data.toString();
        });
        
        testProcess.on('close', (code) => {
          resolve(code === 0 && output.includes('OK'));
        });
        
        testProcess.on('error', () => {
          resolve(false);
        });
      });
    } catch {
      return false;
    }
  }

  /**
   * Search for username across multiple platforms using Sherlock
   * @param {string} username - The username to search for
   * @param {Object} options - Search options
   * @returns {Promise<Object>} Search results with found platforms and URLs
   */
  async searchUsername(username, options = {}) {
    const {
      timeout = this.timeout,
      includeNSFW = false,
      maxResults = 20
    } = options;

    // Clean username for search (remove Discord discriminator if present)
    const cleanUsername = this.cleanUsername(username);
    
    if (!cleanUsername || cleanUsername.length < 2) {
      return {
        success: false,
        error: 'Invalid username format',
        username: cleanUsername,
        results: []
      };
    }

    // Check if Sherlock is available before attempting search
    const isSherlockAvailable = await this.checkSherlockAvailability();
    if (!isSherlockAvailable) {
      return {
        success: false,
        error: 'Sherlock OSINT tool is not properly installed or accessible',
        username: cleanUsername,
        results: []
      };
    }

    const outputFile = `/tmp/sherlock_${Date.now()}_${cleanUsername}.json`;
    
    try {
      const result = await this.runSherlock(cleanUsername, outputFile, {
        timeout,
        includeNSFW
      });
      
      if (result.success) {
        const parsedResults = await this.parseResults(outputFile, maxResults);
        
        // Clean up temporary file
        try {
          await fs.unlink(outputFile);
        } catch (e) {
          // Ignore cleanup errors
        }
        
        return {
          success: true,
          username: cleanUsername,
          originalUsername: username,
          totalFound: parsedResults.length,
          results: parsedResults,
          searchTime: result.searchTime
        };
      } else {
        return {
          success: false,
          error: result.error,
          username: cleanUsername,
          originalUsername: username,
          results: []
        };
      }
    } catch (error) {
      return {
        success: false,
        error: `Search failed: ${error.message}`,
        username: cleanUsername,
        originalUsername: username,
        results: []
      };
    }
  }

  /**
   * Clean username for OSINT search
   * @param {string} username - Raw username (potentially with Discord discriminator)
   * @returns {string} Cleaned username
   */
  cleanUsername(username) {
    if (!username) return '';
    
    // Remove Discord discriminator (everything after #)
    let cleaned = username.split('#')[0];
    
    // Remove common Discord formatting
    cleaned = cleaned.replace(/[<@!>]/g, '');
    
    // Only allow alphanumeric, underscores, hyphens, and dots
    cleaned = cleaned.replace(/[^a-zA-Z0-9._-]/g, '');
    
    return cleaned.trim();
  }

  /**
   * Run Sherlock search process
   * @param {string} username - Username to search
   * @param {string} outputFile - Output JSON file path
   * @param {Object} options - Search options
   * @returns {Promise<Object>} Execution result
   */
  async runSherlock(username, outputFile, options) {
    return new Promise((resolve) => {
      const startTime = Date.now();
      
      const args = [
        '-m', 'sherlock_project',
        username,
        '--json', outputFile,
        '--timeout', options.timeout.toString(),
        '--print-found',
        '--no-color'
      ];
      
      if (options.includeNSFW) {
        args.push('--nsfw');
      }
      
      const sherlock = spawn('python', args, {
        cwd: this.sherlockPath,
        stdio: ['ignore', 'pipe', 'pipe']
      });
      
      let stdout = '';
      let stderr = '';
      
      sherlock.stdout.on('data', (data) => {
        stdout += data.toString();
      });
      
      sherlock.stderr.on('data', (data) => {
        stderr += data.toString();
      });
      
      // Set timeout for the process
      const timeoutId = setTimeout(() => {
        sherlock.kill('SIGTERM');
      }, (options.timeout + 10) * 1000);
      
      sherlock.on('close', (code) => {
        clearTimeout(timeoutId);
        const searchTime = Date.now() - startTime;
        
        if (code === 0) {
          resolve({
            success: true,
            searchTime,
            stdout,
            stderr
          });
        } else {
          resolve({
            success: false,
            error: `Sherlock exited with code ${code}: ${stderr}`,
            searchTime,
            stdout,
            stderr
          });
        }
      });
      
      sherlock.on('error', (error) => {
        clearTimeout(timeoutId);
        resolve({
          success: false,
          error: `Failed to start Sherlock: ${error.message}`,
          searchTime: Date.now() - startTime
        });
      });
    });
  }

  /**
   * Parse Sherlock JSON results
   * @param {string} filePath - Path to JSON results file
   * @param {number} maxResults - Maximum results to return
   * @returns {Promise<Array>} Parsed results array
   */
  async parseResults(filePath, maxResults) {
    try {
      const fileContent = await fs.readFile(filePath, 'utf8');
      const jsonData = JSON.parse(fileContent);
      
      const results = [];
      
      for (const [siteName, siteData] of Object.entries(jsonData)) {
        if (siteData.status && siteData.status.status === 'Claimed') {
          results.push({
            platform: siteName,
            url: siteData.url_user,
            status: 'found',
            responseTime: siteData.status.query_time || null
          });
        }
      }
      
      // Sort by response time (faster responses first, null last)
      results.sort((a, b) => {
        if (a.responseTime === null) return 1;
        if (b.responseTime === null) return -1;
        return a.responseTime - b.responseTime;
      });
      
      return results.slice(0, maxResults);
    } catch (error) {
      console.error('Failed to parse Sherlock results:', error);
      return [];
    }
  }

  /**
   * Format results for Discord embed
   * @param {Object} searchResult - Results from searchUsername
   * @param {number} maxDisplay - Maximum number of results to display
   * @returns {Object} Formatted data for Discord embed
   */
  formatForDiscord(searchResult, maxDisplay = 10) {
    if (!searchResult.success) {
      return {
        title: '🔍 OSINT Search Failed',
        description: `Could not search for username: **${searchResult.username}**\nError: ${searchResult.error}`,
        color: 0xFF4444,
        fields: []
      };
    }

    if (searchResult.results.length === 0) {
      return {
        title: '🔍 OSINT Search Results',
        description: `No profiles found for username: **${searchResult.username}**`,
        color: 0xFFA500,
        fields: [{
          name: 'Search Info',
          value: `Searched ${searchResult.username} across 400+ platforms\nSearch completed in ${Math.round(searchResult.searchTime / 1000)}s`,
          inline: false
        }]
      };
    }

    const displayResults = searchResult.results.slice(0, maxDisplay);
    const hasMore = searchResult.results.length > maxDisplay;

    // Group results by platform type for better organization
    const platformGroups = this.groupPlatformsByType(displayResults);
    
    const fields = [];
    
    // Add grouped results
    for (const [groupName, platforms] of Object.entries(platformGroups)) {
      if (platforms.length > 0) {
        const platformList = platforms.map(p => `• [${p.platform}](${p.url})`).join('\n');
        fields.push({
          name: `${this.getGroupEmoji(groupName)} ${groupName}`,
          value: platformList,
          inline: true
        });
      }
    }

    // Add summary field
    const summaryText = `**Found on ${searchResult.totalFound} platform${searchResult.totalFound !== 1 ? 's' : ''}**\n` +
      `Search completed in ${Math.round(searchResult.searchTime / 1000)}s` +
      (hasMore ? `\n*Showing top ${maxDisplay} results*` : '');

    fields.push({
      name: '📊 Summary',
      value: summaryText,
      inline: false
    });

    return {
      title: '🔍 OSINT Search Results',
      description: `Username: **${searchResult.username}**`,
      color: searchResult.totalFound > 0 ? 0x00FF00 : 0xFFA500,
      fields,
      footer: {
        text: `Searched via Sherlock • Found ${searchResult.totalFound} matches`
      }
    };
  }

  /**
   * Group platforms by type for better organization
   * @param {Array} results - Search results
   * @returns {Object} Grouped platforms
   */
  groupPlatformsByType(results) {
    const groups = {
      'Social Media': [],
      'Professional': [],
      'Gaming': [],
      'Creative': [],
      'Other': []
    };

    const platformTypes = {
      // Social Media
      'Instagram': 'Social Media',
      'Twitter': 'Social Media',
      'Facebook': 'Social Media',
      'TikTok': 'Social Media',
      'Snapchat': 'Social Media',
      'Telegram': 'Social Media',
      'Discord': 'Social Media',
      'WhatsApp': 'Social Media',
      'Signal': 'Social Media',
      'Reddit': 'Social Media',
      'Tumblr': 'Social Media',
      
      // Professional
      'LinkedIn': 'Professional',
      'GitHub': 'Professional',
      'GitLab': 'Professional',
      'AngelList': 'Professional',
      'Behance': 'Professional',
      'ResearchGate': 'Professional',
      
      // Gaming
      'Steam': 'Gaming',
      'PlayStation': 'Gaming',
      'Xbox': 'Gaming',
      'Twitch': 'Gaming',
      'Discord': 'Gaming',
      'Origin': 'Gaming',
      'Battle.net': 'Gaming',
      
      // Creative
      'YouTube': 'Creative',
      'SoundCloud': 'Creative',
      'Spotify': 'Creative',
      'DeviantArt': 'Creative',
      'ArtStation': 'Creative',
      'Flickr': 'Creative',
      'Vimeo': 'Creative',
      'Pinterest': 'Creative'
    };

    results.forEach(result => {
      const group = platformTypes[result.platform] || 'Other';
      groups[group].push(result);
    });

    // Remove empty groups
    Object.keys(groups).forEach(key => {
      if (groups[key].length === 0) {
        delete groups[key];
      }
    });

    return groups;
  }

  /**
   * Get emoji for platform group
   * @param {string} groupName - Name of the platform group
   * @returns {string} Emoji for the group
   */
  getGroupEmoji(groupName) {
    const emojis = {
      'Social Media': '📱',
      'Professional': '💼',
      'Gaming': '🎮',
      'Creative': '🎨',
      'Other': '🌐'
    };
    
    return emojis[groupName] || '🔗';
  }
}

module.exports = { OSINTSearcher };