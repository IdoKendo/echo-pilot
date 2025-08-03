# Echo Pilot - Chrome Action Recorder & CLI Replayer

A Chrome extension that records browser actions and allows replaying them from the command line using native messaging (no server required).

## Features

- Record browser actions (navigation, scrolling, clicking, typing)
- Tag and save recorded sessions to local JSON storage
- Replay actions from terminal using CLI tool
- Direct communication between extension and CLI via native messaging
- No separate server process required

## Project Structure

```
echo-pilot/
├── extension/          # Chrome extension files
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   ├── popup.html
│   ├── popup.js
│   └── popup.css
├── cli/               # Command line tool
│   ├── echo-replay-native.js
│   └── package.json
└── native-host/       # Native messaging host
    ├── echo-pilot-host.js
    └── com.echopilot.host.json
```

## Installation

### 1. Install CLI Dependencies
```bash
cd cli
npm install
```

### 2. Install Native Messaging Host
```bash
./cli/echo-replay-native.js install
```

### 3. Install Chrome Extension
1. Open Chrome and go to `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" and select the `extension/` folder
4. Note the extension ID from the extension card
5. Restart Chrome

## Usage

1. Open Chrome with the extension installed
2. Click the extension icon to start recording
3. Perform actions in the browser (navigate, click, scroll, type)
4. Stop recording and give your session a name (e.g., "login-flow")
5. From terminal: `./cli/echo-replay-native.js replay login-flow`

## Supported Actions

- Page navigation
- Scrolling
- Clicking elements
- Text input
- Form submission
- Waiting/delays
