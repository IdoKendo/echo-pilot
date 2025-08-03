// Browser-compatible logger for Chrome extension
class ExtensionLogger {
  constructor() {
    this.logQueue = [];
    this.isProcessing = false;
  }

  formatMessage(level, message, ...args) {
    const timestamp = new Date().toISOString();
    const formattedArgs = args.length > 0 ? ' ' + args.map(arg => 
      typeof arg === 'object' ? JSON.stringify(arg) : String(arg)
    ).join(' ') : '';
    return `[${timestamp}] [${level}] ${message}${formattedArgs}\n`;
  }

  async writeToFile(content) {
    try {
      // Send message to background script to handle file writing via native messaging
      if (typeof chrome !== 'undefined' && chrome.runtime) {
        chrome.runtime.sendMessage({
          type: 'LOG_MESSAGE',
          content: content
        });
      }
    } catch (error) {
      // Fallback - store in extension storage
      try {
        const result = await chrome.storage.local.get(['logBuffer']);
        const logBuffer = result.logBuffer || '';
        await chrome.storage.local.set({
          logBuffer: logBuffer + content
        });
      } catch (storageError) {
        // Ultimate fallback to console
        console.log('[LOG]', content.trim());
      }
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
}

// Create a singleton instance
const logger = new ExtensionLogger();

// Make it available globally in the extension context
if (typeof window !== 'undefined') {
  window.logger = logger;
}
