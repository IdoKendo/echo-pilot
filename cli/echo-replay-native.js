#!/usr/bin/env node

// Echo Replay CLI Tool - Native Messaging Version
// Communicates directly with Chrome extension via native messaging

const { program } = require('commander');
const { spawn } = require('child_process');
const chalk = require('chalk');
const fs = require('fs');
const path = require('path');
const os = require('os');
const logger = require('../shared/logger');

class EchoReplayNativeCLI {
  constructor() {
    this.nativeHostPath = path.join(__dirname, '..', 'native-host', 'echo-pilot-host.js');
  }

  async executeCommand(command) {
    return new Promise((resolve, reject) => {
      const nativeHost = spawn('node', [this.nativeHostPath]);
      let responseData = '';
      let hasResponse = false;

      // Send command to native host
      const message = JSON.stringify(command);
      const messageBuffer = Buffer.from(message);
      const lengthBuffer = Buffer.alloc(4);
      lengthBuffer.writeUInt32LE(messageBuffer.length, 0);

      nativeHost.stdin.write(lengthBuffer);
      nativeHost.stdin.write(messageBuffer);
      nativeHost.stdin.end();

      // Read response
      nativeHost.stdout.on('data', (data) => {
        if (!hasResponse) {
          try {
            // Skip the 4-byte length prefix
            const messageLength = data.readUInt32LE(0);
            const messageContent = data.slice(4, 4 + messageLength).toString();
            const response = JSON.parse(messageContent);
            hasResponse = true;
            resolve(response);
          } catch (error) {
            reject(new Error(`Failed to parse response: ${error.message}`));
          }
        }
      });

      nativeHost.stderr.on('data', (data) => {
        logger.errorWithConsole('Native host error:', data.toString());
      });

      nativeHost.on('close', (code) => {
        if (!hasResponse) {
          if (code === 0) {
            resolve({ type: 'SUCCESS' });
          } else {
            reject(new Error(`Native host exited with code ${code}`));
          }
        }
      });

      nativeHost.on('error', (error) => {
        reject(new Error(`Failed to start native host: ${error.message}`));
      });
    });
  }

  async replaySession(tag) {
    try {
      logger.logWithConsole(chalk.blue(`Starting replay of session: ${tag}`));
      
      const response = await this.executeCommand({
        type: 'REPLAY_SESSION',
        tag: tag
      });

      if (response.type === 'ERROR') {
        throw new Error(response.error);
      }

      logger.logWithConsole(chalk.green('✓ Replay command sent to extension'));
      logger.logWithConsole(chalk.yellow('Check your Chrome browser for the replay'));
      
    } catch (error) {
      logger.errorWithConsole(chalk.red('Error:'), error.message);
      throw error;
    }
  }

  async listSessions() {
    try {
      const response = await this.executeCommand({
        type: 'LIST_SESSIONS'
      });

      if (response.type === 'ERROR') {
        throw new Error(response.error);
      }

      if (response.type === 'SESSIONS_LIST') {
        const sessions = response.sessions;
        
        if (sessions.length === 0) {
          logger.logWithConsole(chalk.yellow('No sessions found'));
          logger.logWithConsole('Record a session using the Chrome extension first');
          return;
        }

        logger.logWithConsole(chalk.green(`\nFound ${sessions.length} session(s):\n`));
        
        sessions.forEach(session => {
          logger.logWithConsole(chalk.bold(session.tag));
          logger.logWithConsole(`  Actions: ${session.actionsCount}`);
          logger.logWithConsole(`  Duration: ${this.formatDuration(session.duration)}`);
          logger.logWithConsole(`  URL: ${chalk.blue(session.url)}`);
          logger.logWithConsole(`  Created: ${new Date(session.createdAt).toLocaleString()}`);
          logger.logWithConsole('');
        });
      }
      
    } catch (error) {
      logger.errorWithConsole(chalk.red('Error:'), error.message);
      throw error;
    }
  }

  async deleteSession(tag) {
    try {
      const response = await this.executeCommand({
        type: 'DELETE_SESSION',
        tag: tag
      });

      if (response.type === 'ERROR') {
        throw new Error(response.error);
      }

      logger.logWithConsole(chalk.green(`✓ Session '${tag}' deleted`));
      
    } catch (error) {
      logger.errorWithConsole(chalk.red('Error:'), error.message);
      throw error;
    }
  }

  formatDuration(ms) {
    if (ms < 1000) return `${ms}ms`;
    const seconds = Math.round(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  }

  checkInstallation() {
    // Check if native host exists
    if (!fs.existsSync(this.nativeHostPath)) {
      logger.errorWithConsole(chalk.red('❌ Native messaging host not found'));
      logger.logWithConsole(chalk.yellow('Please run the installation script first'));
      return false;
    }

    // Check if native messaging manifest is installed
    const manifestPath = this.getNativeMessagingManifestPath();
    if (!fs.existsSync(manifestPath)) {
      logger.errorWithConsole(chalk.red('❌ Native messaging manifest not installed'));
      logger.logWithConsole(chalk.yellow('Please run the installation script first'));
      return false;
    }

    return true;
  }

  getNativeMessagingManifestPath() {
    const platform = os.platform();
    const homeDir = os.homedir();
    
    if (platform === 'darwin') {
      return path.join(homeDir, 'Library/Application Support/Google/Chrome/NativeMessagingHosts/com.echopilot.host.json');
    } else if (platform === 'linux') {
      return path.join(homeDir, '.config/google-chrome/NativeMessagingHosts/com.echopilot.host.json');
    } else if (platform === 'win32') {
      // Windows uses registry, but we'll check a common location
      return path.join(homeDir, 'AppData/Local/Google/Chrome/User Data/NativeMessagingHosts/com.echopilot.host.json');
    }
    
    return null;
  }
}

// CLI Commands
program
  .name('echo-replay')
  .description('Replay browser actions recorded by Echo Pilot Chrome extension')
  .version('2.0.0');

program
  .command('replay <session>')
  .description('Replay a recorded session by tag name')
  .action(async (session) => {
    const cli = new EchoReplayNativeCLI();
    
    if (!cli.checkInstallation()) {
      process.exit(1);
    }
    
    try {
      await cli.replaySession(session);
    } catch (error) {
      process.exit(1);
    }
  });

program
  .command('list')
  .alias('ls')
  .description('List all recorded sessions')
  .action(async () => {
    const cli = new EchoReplayNativeCLI();
    
    if (!cli.checkInstallation()) {
      process.exit(1);
    }
    
    try {
      await cli.listSessions();
    } catch (error) {
      process.exit(1);
    }
  });

program
  .command('delete <session>')
  .alias('rm')
  .description('Delete a recorded session')
  .action(async (session) => {
    const cli = new EchoReplayNativeCLI();
    
    if (!cli.checkInstallation()) {
      process.exit(1);
    }
    
    try {
      await cli.deleteSession(session);
    } catch (error) {
      process.exit(1);
    }
  });

program
  .command('install')
  .description('Install native messaging host')
  .action(async () => {
    const cli = new EchoReplayNativeCLI();
    
    try {
      logger.logWithConsole(chalk.blue('Installing native messaging host...'));
      
      // Create manifest with correct path
      const manifestContent = {
        name: 'com.echopilot.host',
        description: 'Echo Pilot Native Messaging Host',
        path: path.resolve(cli.nativeHostPath),
        type: 'stdio',
        allowed_origins: [
          'chrome-extension://*/'
        ]
      };
      
      const manifestPath = cli.getNativeMessagingManifestPath();
      if (!manifestPath) {
        throw new Error('Unsupported platform');
      }
      
      // Create directory if it doesn't exist
      const manifestDir = path.dirname(manifestPath);
      if (!fs.existsSync(manifestDir)) {
        fs.mkdirSync(manifestDir, { recursive: true });
      }
      
      // Write manifest
      fs.writeFileSync(manifestPath, JSON.stringify(manifestContent, null, 2));
      
      // Make native host executable
      fs.chmodSync(cli.nativeHostPath, '755');
      
      logger.logWithConsole(chalk.green('✓ Native messaging host installed'));
      logger.logWithConsole(chalk.yellow('Please restart Chrome and reload the extension'));
      
    } catch (error) {
      logger.errorWithConsole(chalk.red('Installation failed:'), error.message);
      process.exit(1);
    }
  });

// Default command (replay)
program
  .argument('[session]', 'Session tag to replay')
  .action(async (session) => {
    if (!session) {
      program.help();
      return;
    }
    
    // Run replay command
    await program.commands.find(cmd => cmd.name() === 'replay').action(session);
  });

// Error handling
program.exitOverride();

try {
  program.parse();
} catch (error) {
  if (error.code !== 'commander.help' && error.code !== 'commander.helpDisplayed') {
    logger.errorWithConsole(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}
