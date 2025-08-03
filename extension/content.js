// Import logger (injected via manifest)
if (typeof logger === 'undefined') {
  // Fallback if logger is not available
  window.logger = {
    log: console.log.bind(console),
    error: console.error.bind(console),
    warn: console.warn.bind(console),
    debug: console.debug.bind(console)
  };
}

// Content script for Echo Pilot Chrome extension
// Runs on all web pages to capture user interactions

class EchoPilotRecorder {
  constructor() {
    this.isRecording = false;
    this.startTime = null;
    this.lastScrollTime = 0;
    this.scrollThrottle = 100; // ms
    
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Navigation events
    window.addEventListener('beforeunload', () => {
      if (this.isRecording) {
        this.recordAction('navigate', { url: window.location.href });
      }
    });

    // Click events
    document.addEventListener('click', (event) => {
      if (this.isRecording) {
        this.recordClick(event);
      }
    }, true);

    // Scroll events (throttled)
    document.addEventListener('scroll', (event) => {
      if (this.isRecording) {
        this.recordScroll(event);
      }
    }, { passive: true });

    // Input events
    document.addEventListener('input', (event) => {
      if (this.isRecording) {
        this.recordInput(event);
      }
    }, true);

    // Form submission
    document.addEventListener('submit', (event) => {
      if (this.isRecording) {
        this.recordSubmit(event);
      }
    }, true);

    // Select changes
    document.addEventListener('change', (event) => {
      if (this.isRecording && event.target.tagName === 'SELECT') {
        this.recordSelect(event);
      }
    }, true);
  }

  startRecording() {
    this.isRecording = true;
    this.startTime = Date.now();
    
    // Record initial page load
    this.recordAction('navigate', { url: window.location.href });
    
    logger.log('Content script: Recording started on', window.location.href);
  }

  stopRecording() {
    this.isRecording = false;
    logger.log('Content script: Recording stopped');
  }

  recordAction(type, data) {
    if (!this.isRecording) return;

    const action = {
      type,
      data,
      timestamp: Date.now() - this.startTime,
      url: window.location.href
    };

    // Send to background script
    chrome.runtime.sendMessage({
      type: 'ADD_ACTION',
      action
    });
  }

  recordClick(event) {
    const element = event.target;
    const selector = this.getSelector(element);
    
    this.recordAction('click', {
      selector,
      tagName: element.tagName,
      text: element.textContent?.trim().substring(0, 100),
      x: event.clientX,
      y: event.clientY
    });
  }

  recordScroll(event) {
    const now = Date.now();
    if (now - this.lastScrollTime < this.scrollThrottle) return;
    this.lastScrollTime = now;

    this.recordAction('scroll', {
      x: window.scrollX,
      y: window.scrollY
    });
  }

  recordInput(event) {
    const element = event.target;
    if (element.type === 'password') return; // Don't record passwords
    
    const selector = this.getSelector(element);
    
    this.recordAction('type', {
      selector,
      text: element.value,
      tagName: element.tagName,
      type: element.type
    });
  }

  recordSubmit(event) {
    const form = event.target;
    const selector = this.getSelector(form);
    
    this.recordAction('submit', {
      selector,
      action: form.action,
      method: form.method
    });
  }

  recordSelect(event) {
    const element = event.target;
    const selector = this.getSelector(element);
    
    this.recordAction('select', {
      selector,
      value: element.value,
      selectedText: element.options[element.selectedIndex]?.text
    });
  }

  getSelector(element) {
    // Generate a robust selector for the element
    if (element.id) {
      return `#${element.id}`;
    }
    
    // Try data attributes
    if (element.dataset && Object.keys(element.dataset).length > 0) {
      const dataAttr = Object.keys(element.dataset)[0];
      return `[data-${dataAttr}="${element.dataset[dataAttr]}"]`;
    }
    
    // Try class names (use first meaningful class)
    if (element.className && typeof element.className === 'string') {
      const classes = element.className.split(' ')
        .filter(c => c.trim() && !c.startsWith('_') && c.length > 2);
      if (classes.length > 0) {
        return `.${classes[0]}`;
      }
    }
    
    // Try name attribute
    if (element.name) {
      return `[name="${element.name}"]`;
    }
    
    // Try aria-label
    if (element.getAttribute('aria-label')) {
      return `[aria-label="${element.getAttribute('aria-label')}"]`;
    }
    
    // Try placeholder
    if (element.placeholder) {
      return `[placeholder="${element.placeholder}"]`;
    }
    
    // Fallback to tag with nth-child
    const parent = element.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children).filter(
        child => child.tagName === element.tagName
      );
      const index = siblings.indexOf(element) + 1;
      const parentSelector = this.getParentSelector(parent);
      return `${parentSelector} > ${element.tagName.toLowerCase()}:nth-of-type(${index})`;
    }
    
    return element.tagName.toLowerCase();
  }

  getParentSelector(element) {
    if (element.id) return `#${element.id}`;
    if (element.tagName === 'BODY') return 'body';
    if (element.tagName === 'HTML') return 'html';
    
    const classes = element.className && typeof element.className === 'string' 
      ? element.className.split(' ').filter(c => c.trim() && !c.startsWith('_'))
      : [];
    
    if (classes.length > 0) {
      return `.${classes[0]}`;
    }
    
    return element.tagName.toLowerCase();
  }

  // Replay functionality
  async replayActions(actions) {
    logger.log('Starting replay of', actions.length, 'actions');
    
    try {
      for (let i = 0; i < actions.length; i++) {
        const action = actions[i];
        await this.replayAction(action);
        
        // Wait for next action based on timestamp difference
        if (i < actions.length - 1) {
          const delay = actions[i + 1].timestamp - action.timestamp;
          if (delay > 0) {
            await this.wait(Math.min(delay, 3000)); // Cap at 3 seconds
          }
        }
      }
      
      logger.log('Replay completed successfully');
      chrome.runtime.sendMessage({ type: 'REPLAY_COMPLETE' });
    } catch (error) {
      logger.error('Replay error:', error);
      chrome.runtime.sendMessage({ type: 'REPLAY_ERROR', error: error.message });
    }
  }

  async replayAction(action) {
    logger.log('Replaying action:', action.type, action.data);
    
    switch (action.type) {
      case 'navigate':
        if (action.data.url !== window.location.href) {
          window.location.href = action.data.url;
          await this.waitForLoad();
        }
        break;
      case 'click':
        await this.replayClick(action.data);
        break;
      case 'scroll':
        await this.replayScroll(action.data);
        break;
      case 'type':
        await this.replayType(action.data);
        break;
      case 'submit':
        await this.replaySubmit(action.data);
        break;
      case 'select':
        await this.replaySelect(action.data);
        break;
      case 'wait':
        await this.wait(action.data.duration);
        break;
    }
  }

  async replayClick(data) {
    const element = await this.waitForElement(data.selector);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await this.wait(200);
      element.click();
      await this.wait(100);
    } else {
      logger.warn('Click element not found:', data.selector);
    }
  }

  async replayScroll(data) {
    window.scrollTo({ left: data.x, top: data.y, behavior: 'smooth' });
    await this.wait(200);
  }

  async replayType(data) {
    const element = await this.waitForElement(data.selector);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await this.wait(200);
      
      element.focus();
      element.value = '';
      
      // Type character by character for more realistic input
      for (const char of data.text) {
        element.value += char;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        await this.wait(50);
      }
      
      element.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      logger.warn('Type element not found:', data.selector);
    }
  }

  async replaySubmit(data) {
    const element = await this.waitForElement(data.selector);
    if (element) {
      if (element.tagName === 'FORM') {
        element.submit();
      } else {
        element.click();
      }
    } else {
      logger.warn('Submit element not found:', data.selector);
    }
  }

  async replaySelect(data) {
    const element = await this.waitForElement(data.selector);
    if (element && element.tagName === 'SELECT') {
      element.value = data.value;
      element.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      logger.warn('Select element not found:', data.selector);
    }
  }

  waitForElement(selector, timeout = 5000) {
    return new Promise((resolve) => {
      const element = document.querySelector(selector);
      if (element) {
        resolve(element);
        return;
      }

      const observer = new MutationObserver(() => {
        const element = document.querySelector(selector);
        if (element) {
          observer.disconnect();
          resolve(element);
        }
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true
      });

      setTimeout(() => {
        observer.disconnect();
        resolve(null);
      }, timeout);
    });
  }

  wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  waitForLoad() {
    return new Promise(resolve => {
      if (document.readyState === 'complete') {
        resolve();
      } else {
        window.addEventListener('load', resolve, { once: true });
      }
    });
  }
}

// Initialize recorder
const recorder = new EchoPilotRecorder();

// Listen for messages from background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'START_RECORDING':
      recorder.startRecording();
      break;
    case 'STOP_RECORDING':
      recorder.stopRecording();
      break;
    case 'REPLAY_ACTIONS':
      recorder.replayActions(message.actions);
      break;
  }
});
