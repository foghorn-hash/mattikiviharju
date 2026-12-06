"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('api', {
    getConfig: () => electron_1.ipcRenderer.invoke('get-config'),
    saveConfig: (cfg) => electron_1.ipcRenderer.invoke('save-config', cfg),
    pairWithWordPress: (serverUrl, code) => electron_1.ipcRenderer.invoke('pair-wordpress', serverUrl, code),
    fetchPreparation: () => electron_1.ipcRenderer.invoke('fetch-preparation'),
    savePreparation: (prep) => electron_1.ipcRenderer.invoke('save-preparation', prep),
    suggestAnswer: (question, mode, history) => electron_1.ipcRenderer.invoke('suggest-answer', question, mode, history),
    transcribeAudio: (audioBase64, mimeType, language) => electron_1.ipcRenderer.invoke('transcribe-audio', audioBase64, mimeType, language),
    synthesizeSpeech: (text, voice, speed, language) => electron_1.ipcRenderer.invoke('synthesize-speech', text, voice, speed, language),
    saveTranscript: (transcripts, explicitConsent) => electron_1.ipcRenderer.invoke('save-transcript', transcripts, explicitConsent),
    selectAvatarImage: () => electron_1.ipcRenderer.invoke('select-avatar-image'),
    setAlwaysOnTop: (enabled) => electron_1.ipcRenderer.invoke('set-always-on-top', enabled),
    sendToExtension: (payload) => electron_1.ipcRenderer.send('send-to-extension', payload),
    setAvatarSpeaking: (speaking) => electron_1.ipcRenderer.send('set-avatar-speaking', speaking),
    sendAvatarVisemeUpdate: (data) => electron_1.ipcRenderer.send('avatar-viseme-update', data),
    sendAvatarImageUpdate: (dataUrl) => electron_1.ipcRenderer.send('avatar-image-update', dataUrl),
    toggleAvatarPopout: () => electron_1.ipcRenderer.send('toggle-avatar-popout'),
    // Listeners
    onExtensionMessage: (callback) => {
        electron_1.ipcRenderer.on('extension-message', (_event, msg) => callback(msg));
    },
    onExtensionConnectionChanged: (callback) => {
        electron_1.ipcRenderer.on('extension-connection-changed', (_event, connected) => callback(connected));
    },
    onAvatarPopoutStatus: (callback) => {
        electron_1.ipcRenderer.on('avatar-popout-status', (_event, open) => callback(open));
    },
    onAvatarSpeakingState: (callback) => {
        electron_1.ipcRenderer.on('avatar-speaking-state', (_event, speaking) => callback(speaking));
    },
    onAvatarVisemeUpdate: (callback) => {
        electron_1.ipcRenderer.on('avatar-viseme-update', (_event, data) => callback(data));
    },
    onAvatarImageUpdate: (callback) => {
        electron_1.ipcRenderer.on('avatar-image-update', (_event, dataUrl) => callback(dataUrl));
    },
    onGlobalHotkey: (callback) => {
        electron_1.ipcRenderer.on('global-hotkey', (_event, action) => callback(action));
    },
    // Window controls
    minimizeWindow: () => electron_1.ipcRenderer.send('minimize-window'),
    maximizeWindow: () => electron_1.ipcRenderer.send('maximize-window'),
    closeWindow: () => electron_1.ipcRenderer.send('close-window'),
});
