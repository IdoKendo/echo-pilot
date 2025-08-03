// Background script for Echo Pilot extension
// Handles communication with native messaging host and manages recording state

// Import logger
importScripts('logger.js');

let nativePort = null;
let isRecording = false;
let currentSession = null;

// Connect to native messaging host
function connectToNativeHost() {
  try {
    logger.log("Connecting to native port...");

    nativePort = chrome.runtime.connectNative("com.echopilot.host");
    logger.log("Native port:", nativePort);

    nativePort.onMessage.addListener((message) => {
      logger.log("Received from native host:", message);
      handleNativeMessage(message);
    });

    nativePort.onDisconnect.addListener(() => {
      logger.log("Native host disconnected");
      if (chrome.runtime.lastError) {
        logger.error("Native host error:", chrome.runtime.lastError.message);
      }
      nativePort = null;
    });

    logger.log("Connected to native messaging host");
  } catch (error) {
    logger.error("Failed to connect to native host:", error);
  }
}

// Handle messages from the native host
function handleNativeMessage(message) {
  switch (message.type) {
    case "REPLAY_SESSION_DATA":
      handleReplaySessionData(message);
      break;
    case "SESSION_SAVED":
      logger.log(`Session '${message.tag}' saved successfully`);
      break;
    case "SESSION_DATA":
      handleSessionData(message);
      break;
    case "SESSION_NOT_FOUND":
      logger.error(`Session '${message.tag}' not found`);
      break;
    case "SESSIONS_LIST":
      handleSessionsList(message);
      break;
    case "SESSION_DELETED":
      logger.log(`Session '${message.tag}' deleted`);
      break;
    case "ERROR":
      logger.error("Native host error:", message.error);
      break;
  }
}

// Send message to native host
function sendToNativeHost(message) {
  if (nativePort) {
    nativePort.postMessage(message);
  } else {
    logger.error("Native host not connected");
  }
}

// Start recording session
function startRecording() {
  isRecording = true;
  currentSession = {
    id: Date.now().toString(),
    actions: [],
    startTime: Date.now(),
    url: null,
  };

  // Notify all tabs to start recording
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      chrome.tabs.sendMessage(tab.id, { type: "START_RECORDING" });
    });
  });

  logger.log("Recording started");
}

// Stop recording session
function stopRecording(tag) {
  if (!isRecording || !currentSession) return;

  isRecording = false;
  currentSession.endTime = Date.now();
  currentSession.tag = tag;

  // Save session via native messaging
  sendToNativeHost({
    type: "SAVE_SESSION",
    data: {
      tag: tag,
      url: currentSession.url,
      startTime: currentSession.startTime,
      endTime: currentSession.endTime,
      actions: currentSession.actions,
    },
  });

  // Notify all tabs to stop recording
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      chrome.tabs.sendMessage(tab.id, { type: "STOP_RECORDING" });
    });
  });

  logger.log("Recording stopped and saving as:", tag);
  currentSession = null;
}

// Add action to current recording session
function addAction(action) {
  if (isRecording && currentSession) {
    currentSession.actions.push(action);
    if (!currentSession.url) {
      currentSession.url = action.url;
    }
  }
}

// Handle replay session data from native host
async function handleReplaySessionData(message) {
  const { tag, session } = message;

  try {
    // Create new tab or use active tab
    const tab = await chrome.tabs.create({ url: session.url || "about:blank" });

    // Wait for tab to load
    await new Promise((resolve) => {
      chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
        if (tabId === tab.id && info.status === "complete") {
          chrome.tabs.onUpdated.removeListener(listener);
          resolve();
        }
      });
    });

    // Send replay command to content script
    chrome.tabs.sendMessage(tab.id, {
      type: "REPLAY_ACTIONS",
      actions: session.actions,
    });

    logger.log(`Replay started for session: ${tag}`);
  } catch (error) {
    logger.error(`Failed to replay session: ${error.message}`);
  }
}

// Handle session data received from native host
async function handleSessionData(message) {
  // This is used for other session data requests
  logger.log("Session data received:", message);
}

// Handle sessions list from native host
function handleSessionsList(message) {
  // Store sessions list for popup to access
  if (message.sessions) {
    chrome.storage.local.set({ sessionsList: message.sessions });
  }
}

// Listen for messages from content scripts and popup
chrome.runtime.onMessage.addListener((message, _, sendResponse) => {
  switch (message.type) {
    case "START_RECORDING":
      startRecording();
      sendResponse({ success: true });
      break;
    case "STOP_RECORDING":
      stopRecording(message.tag);
      sendResponse({ success: true });
      break;
    case "ADD_ACTION":
      addAction(message.action);
      break;
    case "GET_RECORDING_STATUS":
      sendResponse({ isRecording });
      break;
    case "GET_SESSIONS_LIST":
      getSessionsList(sendResponse);
      return true; // Keep message channel open for async response
    case "REPLAY_COMPLETE":
      sendToServer({ type: "REPLAY_COMPLETE", tag: message.tag });
      break;
    case "REPLAY_ERROR":
      sendToServer({ type: "REPLAY_ERROR", error: message.error });
      break;
  }
});

// Get sessions list from native host
function getSessionsList(sendResponse) {
  // Request sessions list from native host
  sendToNativeHost({ type: "LIST_SESSIONS" });

  // Check if we have cached sessions list
  chrome.storage.local.get(["sessionsList"], (result) => {
    sendResponse({ sessions: result.sessionsList || [] });
  });
}

// Initialize connection when extension starts
connectToNativeHost();
