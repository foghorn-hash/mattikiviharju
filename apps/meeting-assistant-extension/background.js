/**
 * Background Service Worker for i4ware Meeting Assistant Extension (Manifest V3)
 * - Maintains auto-reconnecting WebSocket connection to Windows Desktop App (127.0.0.1:41793)
 * - Relays LiveAvatar TTS audio, visemes, portrait image, and AI suggestions to Meet/Teams tabs
 * - Manages offscreen document for real tab audio capture + VAD chunks
 */

const LOOPBACK_WS_URL = 'ws://127.0.0.1:41793';
const LOOPBACK_HTTP_URL = 'http://127.0.0.1:41793';

let ws = null;
let sessionToken = null;
let isConnectedToDesktop = false;
let activeMeetingTabId = null;
let isListening = false;
let avatarSpeaking = false;
let reconnectTimer = null;
let latestAvatarImage = '';

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (!isConnectedToDesktop) {
      connectToDesktopApp();
    }
  }, 4000);
}

async function connectToDesktopApp() {
  try {
    if (ws && ws.readyState === WebSocket.OPEN) {
      return true;
    }

    const res = await fetch(`${LOOPBACK_HTTP_URL}/api/handshake`);
    if (!res.ok) throw new Error('Desktop app handshake failed');
    const data = await res.json();
    sessionToken = data.sessionToken;

    ws = new WebSocket(LOOPBACK_WS_URL);

    ws.onopen = () => {
      isConnectedToDesktop = true;
      console.log('[i4ware Extension] Connected to Windows app via loopback.');
      broadcastToTabs({
        type: 'DESKTOP_CONNECTION_STATUS',
        connected: true,
      });

      sendToDesktop({
        type: 'HANDSHAKE',
        token: sessionToken,
      });
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);

        if (msg.type === 'AVATAR_SPEAKING_STATE') {
          avatarSpeaking = !!msg.speaking;
          broadcastToTabs(msg);
          chrome.runtime.sendMessage({
            target: 'offscreen',
            type: 'AVATAR_SPEAKING_STATE',
            speaking: avatarSpeaking,
          }).catch(() => {});
        } else if (msg.type === 'AVATAR_IMAGE') {
          latestAvatarImage = msg.dataUrl || '';
          broadcastToTabs(msg);
        } else if (
          msg.type === 'AVATAR_VISEME' ||
          msg.type === 'AVATAR_AUDIO_PLAY' ||
          msg.type === 'AVATAR_AUDIO_STOP' ||
          msg.type === 'AI_SUGGESTION' ||
          msg.type === 'LISTENING_CONTROL'
        ) {
          broadcastToTabs(msg);
        }
      } catch (err) {
        console.error('[i4ware Extension] Error parsing desktop message:', err);
      }
    };

    ws.onclose = () => {
      isConnectedToDesktop = false;
      ws = null;
      broadcastToTabs({
        type: 'DESKTOP_CONNECTION_STATUS',
        connected: false,
      });
      scheduleReconnect();
    };

    ws.onerror = () => {
      isConnectedToDesktop = false;
    };

    return true;
  } catch (err) {
    isConnectedToDesktop = false;
    scheduleReconnect();
    return false;
  }
}

function sendToDesktop(msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastToTabs(msg) {
  chrome.tabs.query(
    { url: ['https://teams.microsoft.com/*', 'https://teams.live.com/*', 'https://meet.google.com/*'] },
    (tabs) => {
      tabs.forEach((tab) => {
        if (tab.id) {
          chrome.tabs.sendMessage(tab.id, msg).catch(() => {});
        }
      });
    }
  );
}

async function ensureOffscreenDocument() {
  if (await chrome.offscreen.hasDocument()) {
    return;
  }
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['USER_MEDIA'],
    justification: 'Kokousäänen turvallinen käsittely ja Whisper-transkriptio',
  });
}

async function closeOffscreenDocument() {
  if (await chrome.offscreen.hasDocument()) {
    await chrome.offscreen.closeDocument();
  }
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'CHECK_STATUS') {
    if (!isConnectedToDesktop) connectToDesktopApp();
    sendResponse({
      connected: isConnectedToDesktop,
      isListening: isListening,
      avatarSpeaking: avatarSpeaking,
      avatarImage: latestAvatarImage,
    });
    return true;
  }

  if (request.action === 'CONNECT_DESKTOP') {
    connectToDesktopApp().then((ok) => {
      sendResponse({ success: ok, connected: isConnectedToDesktop });
    });
    return true;
  }

  if (request.action === 'START_LISTENING') {
    isListening = true;
    const targetTabId = sender?.tab?.id || activeMeetingTabId;
    activeMeetingTabId = targetTabId;

    sendResponse({ success: true, isListening: true });

    connectToDesktopApp().then(async () => {
      sendToDesktop({
        type: 'LISTENING_STATE',
        isListening: true,
        platform: request.platform || 'meet_web',
      });

      if (request.captureTabAudio && targetTabId && chrome.tabCapture?.getMediaStreamId) {
        try {
          await ensureOffscreenDocument();
          chrome.tabCapture.getMediaStreamId({ targetTabId }, (streamId) => {
            if (streamId && !chrome.runtime.lastError) {
              chrome.runtime.sendMessage({
                type: 'START_TAB_AUDIO_STREAM',
                target: 'offscreen',
                streamId: streamId,
              }).catch(() => {});
            } else if (chrome.runtime.lastError) {
              console.warn('[i4ware Extension] tabCapture warning:', chrome.runtime.lastError.message);
            }
          });
        } catch (e) {
          console.warn('[i4ware Extension] Tab audio capture error:', e);
        }
      }
    });
    return true;
  }

  if (request.action === 'STOP_LISTENING') {
    isListening = false;
    sendToDesktop({
      type: 'LISTENING_STATE',
      isListening: false,
    });
    closeOffscreenDocument().catch(() => {});
    sendResponse({ success: true, isListening: false });
    return true;
  }

  if (request.action === 'SEND_TRANSCRIPT') {
    if (avatarSpeaking) {
      sendResponse({ dropped: true });
      return true;
    }
    sendToDesktop({
      type: 'TRANSCRIPT',
      text: request.text,
      speaker: request.speaker || 'interviewer',
      isFinal: request.isFinal !== false,
      timestamp: Date.now(),
    });
    sendResponse({ sent: true });
    return true;
  }

  if (request.action === 'SEND_AUDIO_CHUNK') {
    if (avatarSpeaking) {
      sendResponse({ dropped: true });
      return true;
    }
    sendToDesktop({
      type: 'AUDIO_CHUNK',
      audioBase64: request.audioBase64,
      mimeType: request.mimeType || 'audio/webm',
      speaker: 'remote_participant',
      timestamp: Date.now(),
    });
    sendResponse({ sent: true });
    return true;
  }

  if (request.action === 'REQUEST_SPEAK') {
    sendToDesktop({ type: 'REQUEST_SPEAK' });
    sendResponse({ sent: true });
    return true;
  }

  if (request.action === 'REQUEST_STOP_SPEAK') {
    sendToDesktop({ type: 'REQUEST_STOP_SPEAK' });
    sendResponse({ sent: true });
    return true;
  }

  if (request.action === 'AVATAR_BRIDGE_STATUS') {
    sendToDesktop({
      type: 'AVATAR_BRIDGE_STATUS',
      avatarCamEnabled: !!request.avatarCamEnabled,
      avatarMicEnabled: !!request.avatarMicEnabled,
    });
    sendResponse({ sent: true });
    return true;
  }

  if (request.action === 'MEETING_DETECTED') {
    activeMeetingTabId = sender?.tab?.id;
    connectToDesktopApp().then(() => {
      sendToDesktop({
        type: 'MEETING_DETECTED',
        platform: request.platform,
        meetingTitle: request.title,
      });
    });
    sendResponse({ acknowledged: true });
    return true;
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === activeMeetingTabId) {
    activeMeetingTabId = null;
    isListening = false;
    sendToDesktop({
      type: 'DISCONNECT',
      reason: 'Meeting tab closed',
    });
    closeOffscreenDocument().catch(() => {});
  }
});

// Initial connect
connectToDesktopApp();
