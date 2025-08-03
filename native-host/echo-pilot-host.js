#!/usr/bin/env node

// Native messaging host for Echo Pilot
// Enables direct communication between CLI and Chrome extension

const fs = require("fs");
const path = require("path");
const logger = require('../shared/logger');

class EchoPilotNativeHost {
  constructor() {
    this.sessions = new Map();
    this.setupMessageHandling();
  }

  setupMessageHandling() {
    // Read messages from Chrome extension via stdin
    process.stdin.on("readable", () => {
      let input = process.stdin.read();
      if (input) {
        try {
          // Chrome sends messages with 4-byte length prefix
          let messageLength = input.readUInt32LE(0);
          let messageContent = input.slice(4, 4 + messageLength).toString();
          let message = JSON.parse(messageContent);

          this.handleMessage(message);
        } catch (error) {
          this.sendError(`Failed to parse message: ${error.message}`);
        }
      }
    });

    process.stdin.on("end", () => {
      process.exit(0);
    });
  }

  sendMessage(message) {
    let messageStr = JSON.stringify(message);
    let messageBuffer = Buffer.from(messageStr);
    let lengthBuffer = Buffer.alloc(4);
    lengthBuffer.writeUInt32LE(messageBuffer.length, 0);

    process.stdout.write(lengthBuffer);
    process.stdout.write(messageBuffer);
  }

  sendError(error) {
    this.sendMessage({ type: "ERROR", error });
  }

  async handleMessage(message) {
    try {
      switch (message.type) {
        case "SAVE_SESSION":
          await this.saveSession(message.data);
          break;
        case "GET_SESSION":
          await this.getSession(message.tag);
          break;
        case "LIST_SESSIONS":
          await this.listSessions();
          break;
        case "DELETE_SESSION":
          await this.deleteSession(message.tag);
          break;
        case "REPLAY_SESSION":
          await this.replaySession(message.tag);
          break;
        case "LOG_MESSAGE":
          this.handleLogMessage(message.content);
          break;
        default:
          this.sendError(`Unknown message type: ${message.type}`);
      }
    } catch (error) {
      this.sendError(error.message);
    }
  }

  handleLogMessage(content) {
    // Write log message to file using the shared logger
    try {
      // The content is already formatted, just write it directly
      const fs = require('fs');
      const path = require('path');
      const os = require('os');
      
      const logDir = path.join(os.homedir(), '.local', 'share', 'echo-pilot');
      const logFile = path.join(logDir, 'events.log');
      
      // Ensure directory exists
      if (!fs.existsSync(logDir)) {
        fs.mkdirSync(logDir, { recursive: true });
      }
      
      // Append to log file
      fs.appendFileSync(logFile, content);
    } catch (error) {
      // Fallback - ignore logging errors to avoid infinite loops
      console.error('Failed to write extension log:', error.message);
    }
  }

  async saveSession(sessionData) {
    const { tag, url, startTime, endTime, actions } = sessionData;

    // Store session in memory and persist to file
    const session = {
      tag,
      url,
      startTime,
      endTime,
      duration: endTime - startTime,
      actions,
      actionsCount: actions.length,
      createdAt: new Date().toISOString(),
    };

    this.sessions.set(tag, session);
    await this.persistSessions();

    this.sendMessage({
      type: "SESSION_SAVED",
      tag,
      success: true,
    });
  }

  async getSession(tag) {
    await this.loadSessions();
    const session = this.sessions.get(tag);

    if (session) {
      this.sendMessage({
        type: "SESSION_DATA",
        tag,
        session,
      });
    } else {
      this.sendMessage({
        type: "SESSION_NOT_FOUND",
        tag,
      });
    }
  }

  async listSessions() {
    await this.loadSessions();
    const sessionsList = Array.from(this.sessions.values()).map((session) => ({
      tag: session.tag,
      url: session.url,
      duration: session.duration,
      actionsCount: session.actionsCount,
      createdAt: session.createdAt,
    }));

    this.sendMessage({
      type: "SESSIONS_LIST",
      sessions: sessionsList,
    });
  }

  async deleteSession(tag) {
    await this.loadSessions();

    if (this.sessions.has(tag)) {
      this.sessions.delete(tag);
      await this.persistSessions();
      this.sendMessage({
        type: "SESSION_DELETED",
        tag,
      });
    } else {
      this.sendError(`Session '${tag}' not found`);
    }
  }

  async replaySession(tag) {
    await this.loadSessions();
    const session = this.sessions.get(tag);

    if (session) {
      this.sendMessage({
        type: "REPLAY_SESSION_DATA",
        tag,
        session,
      });
    } else {
      this.sendError(`Session '${tag}' not found`);
    }
  }

  getSessionsFilePath() {
    const homeDir = require("os").homedir();
    const echoDir = path.join(homeDir, ".echo-pilot");

    if (!fs.existsSync(echoDir)) {
      fs.mkdirSync(echoDir, { recursive: true });
    }

    return path.join(echoDir, "sessions.json");
  }

  async persistSessions() {
    const filePath = this.getSessionsFilePath();
    const sessionsObj = Object.fromEntries(this.sessions);

    return new Promise((resolve, reject) => {
      fs.writeFile(filePath, JSON.stringify(sessionsObj, null, 2), (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  async loadSessions() {
    const filePath = this.getSessionsFilePath();

    return new Promise((resolve) => {
      fs.readFile(filePath, "utf8", (err, data) => {
        if (err) {
          // File doesn't exist yet, start with empty sessions
          this.sessions.clear();
        } else {
          try {
            const sessionsObj = JSON.parse(data);
            this.sessions.clear();
            for (const [tag, session] of Object.entries(sessionsObj)) {
              this.sessions.set(tag, session);
            }
          } catch (parseErr) {
            // Invalid JSON, start fresh
            this.sessions.clear();
          }
        }
        resolve();
      });
    });
  }
}

// Start the native host
new EchoPilotNativeHost();
