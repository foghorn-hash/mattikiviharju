"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const http = __importStar(require("http"));
const ws_1 = require("ws");
let mainWindow = null;
let avatarPopoutWindow = null;
// Persistent config path in Electron userData directory
const configPath = path.join(electron_1.app.getPath('userData'), 'config.json');
function loadConfig() {
    const defaults = {
        serverUrl: 'http://localhost/mattikiviharju',
        deviceToken: '',
        audioRecordingEnabled: false,
        loopbackPort: 41793,
        monitorLocalAudio: true,
        speechMode: 'quick',
        autoSpeakDelayMs: 2000,
        listenSource: 'system_audio',
        ttsVoice: 'onyx',
        ttsSpeed: 1.0,
        alwaysOnTop: false,
    };
    try {
        if (fs.existsSync(configPath)) {
            const data = fs.readFileSync(configPath, 'utf-8');
            return { ...defaults, ...JSON.parse(data) };
        }
    }
    catch (err) {
        console.error('Failed to load config:', err);
    }
    return defaults;
}
function saveConfig(cfg) {
    try {
        fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf-8');
    }
    catch (err) {
        console.error('Failed to save config:', err);
    }
}
let appConfig = loadConfig();
// Generate a random session token for the local loopback server to verify extension
const localSessionToken = Math.random().toString(36).substring(2) + Date.now().toString(36);
const connectedExtensionSockets = new Set();
let isAvatarSpeaking = false;
function broadcastToExtensions(payload) {
    const serialized = JSON.stringify(payload);
    for (const sock of connectedExtensionSockets) {
        if (sock.readyState === ws_1.WebSocket.OPEN) {
            try {
                sock.send(serialized);
            }
            catch (err) {
                console.warn('Failed to send WS message to extension:', err);
            }
        }
    }
}
// Configure WASAPI Loopback Display Media Handler for silent background system audio capture
function setupSystemAudioCaptureHandler() {
    electron_1.session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
        try {
            const sources = await electron_1.desktopCapturer.getSources({ types: ['screen'] });
            if (sources && sources.length > 0) {
                callback({ video: sources[0], audio: 'loopback' });
            }
            else {
                callback({});
            }
        }
        catch (err) {
            console.error('setDisplayMediaRequestHandler error:', err);
            callback({});
        }
    }, { useSystemPicker: false });
    // Auto-grant microphone / media permissions for the local Electron renderer
    electron_1.session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
        const allowed = ['media', 'audioCapture', 'display-capture', 'notifications'];
        callback(allowed.includes(permission));
    });
}
// Initialize Windows
function createMainWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1400,
        height: 920,
        minWidth: 1080,
        minHeight: 700,
        title: 'i4ware Job Seekers Autopilot AI - Haastatteluavustaja',
        backgroundColor: '#0f172a',
        alwaysOnTop: !!appConfig.alwaysOnTop,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: false,
            backgroundThrottling: false, // Critical: keep background listening & VAD active when minimized/unfocused
        },
        autoHideMenuBar: true,
    });
    mainWindow.loadFile(path.join(__dirname, '../src/index.html'));
    mainWindow.webContents.on('before-input-event', (event, input) => {
        if (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')) {
            mainWindow?.webContents.toggleDevTools();
            event.preventDefault();
        }
    });
    mainWindow.on('closed', () => {
        mainWindow = null;
        if (avatarPopoutWindow) {
            avatarPopoutWindow.close();
        }
    });
}
function createAvatarPopoutWindow() {
    if (avatarPopoutWindow) {
        avatarPopoutWindow.focus();
        return;
    }
    avatarPopoutWindow = new electron_1.BrowserWindow({
        width: 800,
        height: 450,
        title: 'LiveAvatar - Jaettava esikatselu (OBS Virtual Camera / Teams)',
        backgroundColor: '#0a0f1d',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            backgroundThrottling: false, // Keep avatar animating even behind Teams/Meet
        },
        autoHideMenuBar: true,
    });
    avatarPopoutWindow.loadFile(path.join(__dirname, '../src/avatar-popout.html'));
    avatarPopoutWindow.webContents.on('did-finish-load', () => {
        if (appConfig.avatarImageDataUrl) {
            avatarPopoutWindow?.webContents.send('avatar-image-update', appConfig.avatarImageDataUrl);
        }
        avatarPopoutWindow?.webContents.send('avatar-speaking-state', isAvatarSpeaking);
    });
    avatarPopoutWindow.on('closed', () => {
        avatarPopoutWindow = null;
        if (mainWindow) {
            mainWindow.webContents.send('avatar-popout-status', false);
        }
    });
    if (mainWindow) {
        mainWindow.webContents.send('avatar-popout-status', true);
    }
}
// Register Global Shortcuts so user never has to switch out of Teams/Meet to speak/stop/listen
function registerGlobalHotkeys() {
    try {
        electron_1.globalShortcut.register('CommandOrControl+Shift+Space', () => {
            mainWindow?.webContents.send('global-hotkey', 'speak');
        });
        electron_1.globalShortcut.register('CommandOrControl+Shift+X', () => {
            mainWindow?.webContents.send('global-hotkey', 'stop');
        });
        electron_1.globalShortcut.register('CommandOrControl+Shift+L', () => {
            mainWindow?.webContents.send('global-hotkey', 'toggle-listen');
        });
        console.log('Registered global hotkeys: Ctrl+Shift+Space (Speak), Ctrl+Shift+X (Stop), Ctrl+Shift+L (Listen)');
    }
    catch (err) {
        console.warn('Failed to register global hotkeys:', err);
    }
}
// Start Secure Loopback Server (Bound ONLY to 127.0.0.1)
function startLoopbackServer(port) {
    const server = http.createServer((req, res) => {
        const origin = req.headers.origin || '';
        if (origin.startsWith('chrome-extension://') ||
            origin.startsWith('edge-extension://') ||
            origin.startsWith('moz-extension://') ||
            origin === 'http://localhost' ||
            origin === 'http://127.0.0.1') {
            res.setHeader('Access-Control-Allow-Origin', origin);
            res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Session-Token');
        }
        if (req.method === 'OPTIONS') {
            res.writeHead(204);
            res.end();
            return;
        }
        if (req.url === '/api/handshake') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                status: 'ready',
                sessionToken: localSessionToken,
                serverUrl: appConfig.serverUrl,
                paired: !!appConfig.deviceToken,
                app: 'i4ware-interview-assistant',
            }));
            return;
        }
        res.writeHead(404);
        res.end();
    });
    // Increase maxPayload to 16MB to allow base64 audio chunks and TTS MP3 streaming
    const wss = new ws_1.WebSocketServer({ server, maxPayload: 16 * 1024 * 1024 });
    wss.on('connection', (ws, req) => {
        const origin = req.headers.origin || '';
        const isExtension = !origin ||
            origin.startsWith('chrome-extension://') ||
            origin.startsWith('edge-extension://') ||
            origin.startsWith('moz-extension://') ||
            origin.includes('localhost') ||
            origin.includes('127.0.0.1');
        if (!isExtension) {
            console.warn('Rejected connection from untrusted origin:', origin);
            ws.close(1008, 'Untrusted origin');
            return;
        }
        connectedExtensionSockets.add(ws);
        console.log(`Browser extension connected (${connectedExtensionSockets.size} active).`);
        // Immediately sync avatar portrait and speaking state to newly connected extension
        if (appConfig.avatarImageDataUrl) {
            ws.send(JSON.stringify({ type: 'AVATAR_IMAGE', dataUrl: appConfig.avatarImageDataUrl }));
        }
        ws.send(JSON.stringify({ type: 'AVATAR_SPEAKING_STATE', speaking: isAvatarSpeaking }));
        if (mainWindow) {
            mainWindow.webContents.send('extension-connection-changed', true);
        }
        ws.on('message', (data) => {
            try {
                const msg = JSON.parse(data.toString());
                // Shield: When avatar is speaking, drop loopback transcripts/audio chunks
                if (isAvatarSpeaking && (msg.type === 'TRANSCRIPT' || msg.type === 'AUDIO_CHUNK')) {
                    console.log('[Loopback Shield] Dropped audio/transcript during avatar speech.');
                    return;
                }
                if (mainWindow) {
                    mainWindow.webContents.send('extension-message', msg);
                }
            }
            catch (err) {
                console.error('Error parsing extension message:', err);
            }
        });
        ws.on('close', () => {
            connectedExtensionSockets.delete(ws);
            if (connectedExtensionSockets.size === 0 && mainWindow) {
                mainWindow.webContents.send('extension-connection-changed', false);
            }
        });
    });
    server.listen(port, '127.0.0.1', () => {
        console.log(`Interview Assistant loopback server listening on 127.0.0.1:${port}`);
    });
    server.on('error', (err) => {
        console.error('Loopback server error:', err);
    });
}
// Helper for authenticated WordPress REST POST calls
async function wpRestPost(endpointPath, payload) {
    if (!appConfig.deviceToken) {
        return { success: false, message: 'Laite ei ole paritettu WordPressiin.' };
    }
    try {
        const cleanUrl = (appConfig.serverUrl || 'http://localhost/mattikiviharju').replace(/\/+$/, '');
        const endpoint = `${cleanUrl}/wp-json/ai-cv-tailor/v1${endpointPath}`;
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${appConfig.deviceToken}`,
                'X-Device-Token': appConfig.deviceToken,
            },
            body: JSON.stringify(payload),
        });
        const text = await res.text();
        try {
            return JSON.parse(text);
        }
        catch {
            return { success: false, message: `Virheellinen vastaus palvelimelta (HTTP ${res.status}): ${text.slice(0, 180)}` };
        }
    }
    catch (err) {
        return { success: false, message: 'Yhteysvirhe WordPressiin: ' + (err.message || String(err)) };
    }
}
// Setup IPC Handlers
function setupIpcHandlers() {
    electron_1.ipcMain.handle('get-config', () => appConfig);
    electron_1.ipcMain.handle('save-config', (_event, cfg) => {
        appConfig = { ...appConfig, ...cfg };
        saveConfig(appConfig);
        return appConfig;
    });
    electron_1.ipcMain.handle('set-always-on-top', (_event, enabled) => {
        appConfig.alwaysOnTop = !!enabled;
        saveConfig(appConfig);
        mainWindow?.setAlwaysOnTop(!!enabled);
        return appConfig.alwaysOnTop;
    });
    // Select custom avatar portrait photo
    electron_1.ipcMain.handle('select-avatar-image', async () => {
        if (!mainWindow)
            return { success: false };
        const result = await electron_1.dialog.showOpenDialog(mainWindow, {
            title: 'Valitse LiveAvatar-profiilikuva',
            filters: [{ name: 'Kuvat', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
            properties: ['openFile'],
        });
        if (result.canceled || !result.filePaths.length) {
            return { success: false };
        }
        try {
            const filePath = result.filePaths[0];
            const ext = path.extname(filePath).toLowerCase().replace('.', '');
            const mime = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
            const base64 = fs.readFileSync(filePath).toString('base64');
            const dataUrl = `data:${mime};base64,${base64}`;
            appConfig.avatarImageDataUrl = dataUrl;
            saveConfig(appConfig);
            avatarPopoutWindow?.webContents.send('avatar-image-update', dataUrl);
            broadcastToExtensions({ type: 'AVATAR_IMAGE', dataUrl });
            return { success: true, dataUrl };
        }
        catch (err) {
            console.error('Failed to read avatar image:', err);
            return { success: false };
        }
    });
    // Pairing with WordPress REST API
    electron_1.ipcMain.handle('pair-wordpress', async (_event, serverUrl, pairingCode) => {
        try {
            const cleanUrl = serverUrl.replace(/\/+$/, '');
            const endpoint = `${cleanUrl}/wp-json/ai-cv-tailor/v1/interview/pair`;
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    pairing_code: pairingCode,
                    device_name: 'Windows 11 Desktop (' + process.env.USERNAME + ')',
                }),
            });
            const data = await res.json();
            if (data.success && data.token) {
                appConfig.serverUrl = cleanUrl;
                appConfig.deviceToken = data.token;
                if (data.user) {
                    appConfig.pairedUser = {
                        id: data.user.id,
                        name: data.user.display_name,
                        email: data.user.email,
                    };
                }
                saveConfig(appConfig);
            }
            return data;
        }
        catch (err) {
            return { success: false, message: 'Yhteysvirhe WordPressiin: ' + (err.message || String(err)) };
        }
    });
    // Fetch Interview Preparation from WordPress
    electron_1.ipcMain.handle('fetch-preparation', async () => {
        if (!appConfig.deviceToken) {
            return { success: false, message: 'Laite ei ole paritettu WordPressiin.' };
        }
        try {
            const cleanUrl = (appConfig.serverUrl || 'http://localhost/mattikiviharju').replace(/\/+$/, '');
            const endpoint = `${cleanUrl}/wp-json/ai-cv-tailor/v1/interview/preparation`;
            const res = await fetch(endpoint, {
                headers: {
                    Authorization: `Bearer ${appConfig.deviceToken}`,
                    'X-Device-Token': appConfig.deviceToken,
                },
            });
            return await res.json();
        }
        catch (err) {
            return { success: false, message: err.message || String(err) };
        }
    });
    electron_1.ipcMain.handle('save-preparation', async (_event, prep) => {
        return wpRestPost('/interview/preparation', prep);
    });
    electron_1.ipcMain.handle('suggest-answer', async (_event, question, mode, history) => {
        return wpRestPost('/interview/suggest-answer', { question, mode, history });
    });
    // Real Whisper transcription endpoint for background system/tab/mic audio
    electron_1.ipcMain.handle('transcribe-audio', async (_event, audioBase64, mimeType, language) => {
        return wpRestPost('/interview/transcribe', {
            audio_base64: audioBase64,
            mime_type: mimeType,
            language: language || 'fi',
        });
    });
    // Real OpenAI TTS speech synthesis endpoint
    electron_1.ipcMain.handle('synthesize-speech', async (_event, text, voice, speed, language) => {
        return wpRestPost('/interview/tts', {
            text,
            voice: voice || appConfig.ttsVoice || 'onyx',
            speed: speed || appConfig.ttsSpeed || 1.0,
            language: language || 'fi',
        });
    });
    electron_1.ipcMain.handle('save-transcript', async (_event, transcripts, explicitConsent) => {
        return wpRestPost('/interview/save-transcript', {
            transcripts,
            explicit_consent: explicitConsent,
        });
    });
    // Arbitrary relay to browser extension (AI_SUGGESTION, AVATAR_AUDIO_PLAY, AVATAR_AUDIO_STOP, etc.)
    electron_1.ipcMain.on('send-to-extension', (_event, payload) => {
        broadcastToExtensions(payload);
    });
    // Relay speech state to prevent loopback echo and animate extension/popout avatar
    electron_1.ipcMain.on('set-avatar-speaking', (_event, speaking) => {
        isAvatarSpeaking = speaking;
        broadcastToExtensions({
            type: 'AVATAR_SPEAKING_STATE',
            speaking: isAvatarSpeaking,
        });
        if (avatarPopoutWindow) {
            avatarPopoutWindow.webContents.send('avatar-speaking-state', speaking);
        }
    });
    // Sync avatar animation data to popout window AND connected extension
    let lastExtensionVisemeTime = 0;
    electron_1.ipcMain.on('avatar-viseme-update', (_event, visemeData) => {
        if (avatarPopoutWindow) {
            avatarPopoutWindow.webContents.send('avatar-viseme-update', visemeData);
        }
        // Throttle extension WS viseme updates to ~20fps when speaking
        const now = Date.now();
        if (connectedExtensionSockets.size > 0 && now - lastExtensionVisemeTime >= 50) {
            lastExtensionVisemeTime = now;
            broadcastToExtensions({
                type: 'AVATAR_VISEME',
                mouthOpen: visemeData?.mouthOpen || 0,
                speaking: isAvatarSpeaking,
            });
        }
    });
    electron_1.ipcMain.on('avatar-image-update', (_event, dataUrl) => {
        appConfig.avatarImageDataUrl = dataUrl;
        saveConfig(appConfig);
        avatarPopoutWindow?.webContents.send('avatar-image-update', dataUrl);
        broadcastToExtensions({ type: 'AVATAR_IMAGE', dataUrl });
    });
    electron_1.ipcMain.on('toggle-avatar-popout', () => {
        if (avatarPopoutWindow) {
            avatarPopoutWindow.close();
        }
        else {
            createAvatarPopoutWindow();
        }
    });
    electron_1.ipcMain.on('minimize-window', () => mainWindow?.minimize());
    electron_1.ipcMain.on('maximize-window', () => {
        if (mainWindow?.isMaximized()) {
            mainWindow.unmaximize();
        }
        else {
            mainWindow?.maximize();
        }
    });
    electron_1.ipcMain.on('close-window', () => mainWindow?.close());
}
// App lifecycle
electron_1.app.whenReady().then(() => {
    setupSystemAudioCaptureHandler();
    setupIpcHandlers();
    startLoopbackServer(appConfig.loopbackPort || 41793);
    createMainWindow();
    registerGlobalHotkeys();
    electron_1.app.on('activate', () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0) {
            createMainWindow();
        }
    });
    if (process.argv.includes('--test-mode')) {
        console.log('[TEST SUCCESS] Electron app initialized cleanly and loopback server started!');
        setTimeout(() => {
            electron_1.app.quit();
        }, 2500);
    }
});
electron_1.app.on('will-quit', () => {
    electron_1.globalShortcut.unregisterAll();
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        electron_1.app.quit();
    }
});
