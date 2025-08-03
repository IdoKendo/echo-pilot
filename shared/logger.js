const fs = require('fs');
const path = require('path');
const os = require('os');

class Logger {
  constructor() {
    this.logDir = path.join(os.homedir(), '.local', 'share', 'echo-pilot');
    this.logFile = path.join(this.logDir, 'events.log');
    this.ensureLogDirectory();
  }

  ensureLogDirectory() {
    try {
      if (!fs.existsSync(this.logDir)) {
        fs.mkdirSync(this.logDir, { recursive: true });
      }
    } catch (error) {
      // Fallback to console if we can't create the directory
      console.error('Failed to create log directory:', error.message);
    }
  }

  formatMessage(level, message, ...args) {
    const timestamp = new Date().toISOString();
    const formattedArgs = args.length > 0 ? ' ' + args.map(arg => 
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ') : '';
    return `[${timestamp}] [${level}] ${message}${formattedArgs}\n`;
  }

  writeToFile(content) {
    try {
      fs.appendFileSync(this.logFile, content);
    } catch (error) {
      // Fallback to console if we can't write to file
      console.error('Failed to write to log file:', error.message);
      console.log(content.trim());
    }
  }

  log(message, ...args) {
    const content = this.formatMessage('INFO', message, ...args);
    this.writeToFile(content);
  }

  error(message, ...args) {
    const content = this.formatMessage('ERROR', message, ...args);
    this.writeToFile(content);
  }

  warn(message, ...args) {
    const content = this.formatMessage('WARN', message, ...args);
    this.writeToFile(content);
  }

  debug(message, ...args) {
    const content = this.formatMessage('DEBUG', message, ...args);
    this.writeToFile(content);
  }

  // For CLI tools that need colored output, we'll still show in console but also log
  logWithConsole(message, ...args) {
    console.log(message, ...args);
    this.log(message, ...args);
  }

  errorWithConsole(message, ...args) {
    console.error(message, ...args);
    this.error(message, ...args);
  }

  warnWithConsole(message, ...args) {
    console.warn(message, ...args);
    this.warn(message, ...args);
  }
}

// Create a singleton instance
const logger = new Logger();

module.exports = logger;
