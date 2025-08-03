# Echo Pilot Demo - Complete Workflow

This document demonstrates the complete Echo Pilot workflow from installation to recording and replaying browser actions.

## 🎬 Demo Scenario

We'll record a common web interaction: searching on a website and then replay it automatically.

## Step 1: Installation & Setup

```bash
# 1. Install CLI dependencies
cd cli && npm install

# 2. Install native messaging host
./echo-replay-native.js install

# 3. Load Chrome extension
# - Go to chrome://extensions/
# - Enable Developer mode
# - Click "Load unpacked" and select the extension/ folder
# - Restart Chrome
```

## Step 2: Recording a Session

1. **Open Chrome** and navigate to any website (e.g., https://example.com)
2. **Click the Echo Pilot extension icon** in the toolbar
3. **Click "Start Recording"** - the status will show "🔴 Recording in progress..."
4. **Perform your actions**:
   - Navigate to a search page
   - Click on search input
   - Type a search query
   - Click search button
   - Scroll through results
5. **Stop recording**:
   - Click the extension icon again
   - Click "Stop Recording"
   - Enter a session name (e.g., "search-demo")
   - Click "Save Session"

## Step 3: Replay from Terminal

```bash
# List all recorded sessions
./cli/echo-replay-native.js list

# Replay the session
./cli/echo-replay-native.js replay search-demo

# The browser will automatically:
# - Open a new tab
# - Navigate to the recorded URL
# - Replay all your actions in sequence
```

## Step 4: Session Management

```bash
# List sessions with details
./cli/echo-replay-native.js list

# Delete a session
./cli/echo-replay-native.js delete search-demo

# Get help
./cli/echo-replay-native.js --help
```

## 🔧 Troubleshooting

### Extension Not Connecting
- Restart Chrome after installing native messaging host
- Check that extension ID matches in manifest
- Verify native host is executable: `chmod +x native-host/echo-pilot-host.js`

### CLI Commands Not Working
- Ensure native messaging host is installed: `./cli/echo-replay-native.js install`
- Check file permissions: `chmod +x cli/echo-replay-native.js`
- Verify Node.js is installed: `node --version`

### Recording Issues
- Make sure extension popup shows "Ready to record" status
- Check browser console for any errors (F12 → Console)
- Ensure you're on a real website (not chrome:// pages)

## 🎯 Supported Actions

Echo Pilot can record and replay:

- **Navigation**: Opening URLs, page refreshes
- **Clicking**: Buttons, links, form elements
- **Typing**: Text input, form filling
- **Scrolling**: Page and element scrolling
- **Form submission**: Submit buttons, Enter key
- **Select dropdowns**: Option selection

## 📁 Data Storage

Sessions are stored in: `~/.echo-pilot/sessions.json`

Each session contains:
- Session metadata (name, URL, duration, timestamp)
- Complete action sequence with timing
- Element selectors for reliable replay

## 🚀 Advanced Usage

### Batch Operations
```bash
# List and replay multiple sessions
for session in $(./cli/echo-replay-native.js list --json | jq -r '.[].tag'); do
  echo "Replaying: $session"
  ./cli/echo-replay-native.js replay "$session"
  sleep 5
done
```

### Integration with Scripts
```bash
#!/bin/bash
# Automated testing script
./cli/echo-replay-native.js replay "login-flow"
./cli/echo-replay-native.js replay "purchase-flow"
./cli/echo-replay-native.js replay "logout-flow"
```

## 🎉 Success!

You now have a fully functional browser automation system that:
- ✅ Records complex user interactions
- ✅ Stores sessions persistently
- ✅ Replays actions reliably
- ✅ Works without any server processes
- ✅ Integrates seamlessly with command line workflows
