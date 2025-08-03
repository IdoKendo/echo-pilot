// Popup script for Echo Pilot Chrome extension

document.addEventListener('DOMContentLoaded', async () => {
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const tagInput = document.getElementById('tagInput');
  const sessionTag = document.getElementById('sessionTag');
  const saveBtn = document.getElementById('saveBtn');
  const cancelBtn = document.getElementById('cancelBtn');
  const status = document.getElementById('status');
  const sessionsList = document.getElementById('sessionsList');

  let isRecording = false;

  // Check initial recording status
  chrome.runtime.sendMessage({ type: 'GET_RECORDING_STATUS' }, (response) => {
    if (response && response.isRecording) {
      setRecordingState(true);
    }
  });

  // Load saved sessions
  loadSessions();

  // Event listeners
  startBtn.addEventListener('click', startRecording);
  stopBtn.addEventListener('click', showTagInput);
  saveBtn.addEventListener('click', saveSession);
  cancelBtn.addEventListener('click', cancelSave);
  
  sessionTag.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      saveSession();
    }
  });

  function startRecording() {
    chrome.runtime.sendMessage({ type: 'START_RECORDING' }, (response) => {
      if (response && response.success) {
        setRecordingState(true);
      }
    });
  }

  function showTagInput() {
    stopBtn.style.display = 'none';
    tagInput.style.display = 'block';
    sessionTag.focus();
  }

  function saveSession() {
    const tag = sessionTag.value.trim();
    if (!tag) {
      alert('Please enter a session name');
      return;
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(tag)) {
      alert('Session name can only contain letters, numbers, hyphens, and underscores');
      return;
    }

    chrome.runtime.sendMessage({ 
      type: 'STOP_RECORDING', 
      tag: tag 
    }, (response) => {
      if (response && response.success) {
        setRecordingState(false);
        sessionTag.value = '';
        tagInput.style.display = 'none';
        startBtn.style.display = 'block';
        loadSessions();
      }
    });
  }

  function cancelSave() {
    // Continue recording
    tagInput.style.display = 'none';
    stopBtn.style.display = 'block';
  }

  function setRecordingState(recording) {
    isRecording = recording;
    
    if (recording) {
      status.textContent = '🔴 Recording in progress...';
      status.className = 'status recording';
      startBtn.style.display = 'none';
      stopBtn.style.display = 'block';
    } else {
      status.textContent = '✅ Ready to record';
      status.className = 'status idle';
      startBtn.style.display = 'block';
      stopBtn.style.display = 'none';
    }
  }

  function loadSessions() {
    // Request sessions list from server via background script
    chrome.runtime.sendMessage({ type: 'GET_SESSIONS_LIST' }, (response) => {
      if (response && response.sessions) {
        displaySessions(response.sessions);
      } else {
        sessionsList.innerHTML = '<div class="empty-state">No sessions saved yet</div>';
      }
    });
  }

  function displaySessions(sessions) {
    if (sessions.length === 0) {
      sessionsList.innerHTML = '<div class="empty-state">No sessions saved yet</div>';
      return;
    }

    sessionsList.innerHTML = sessions.map(session => {
      const duration = Math.round(session.duration / 1000);
      const hostname = session.url ? new URL(session.url).hostname : 'Unknown';
      
      return `
        <div class="session-item">
          <div>
            <div class="session-name">${session.tag}</div>
            <div class="session-info">${session.actionsCount} actions • ${duration}s • ${hostname}</div>
          </div>
          <button class="delete-btn" onclick="deleteSession('${session.tag}')">×</button>
        </div>
      `;
    }).join('');
  }

  // Make deleteSession available globally
  window.deleteSession = function(tag) {
    if (confirm(`Delete session "${tag}"?`)) {
      chrome.storage.local.get(['sessions'], (result) => {
        const sessions = result.sessions || {};
        delete sessions[tag];
        chrome.storage.local.set({ sessions }, () => {
          loadSessions();
        });
      });
    }
  };
});
