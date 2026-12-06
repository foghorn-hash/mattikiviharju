import { contextBridge, ipcRenderer } from 'electron';
import { AppConfig, ExtensionMessage, InterviewPreparation } from './types';

contextBridge.exposeInMainWorld('api', {
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke('get-config'),
  saveConfig: (cfg: Partial<AppConfig>): Promise<AppConfig> => ipcRenderer.invoke('save-config', cfg),

  pairWithWordPress: (serverUrl: string, code: string) =>
    ipcRenderer.invoke('pair-wordpress', serverUrl, code),

  fetchPreparation: (): Promise<any> => ipcRenderer.invoke('fetch-preparation'),
  savePreparation: (prep: Partial<InterviewPreparation>): Promise<any> =>
    ipcRenderer.invoke('save-preparation', prep),

  suggestAnswer: (question: string, mode: string, history: any[]): Promise<any> =>
    ipcRenderer.invoke('suggest-answer', question, mode, history),

  transcribeAudio: (audioBase64: string, mimeType: string, language?: string): Promise<any> =>
    ipcRenderer.invoke('transcribe-audio', audioBase64, mimeType, language),

  synthesizeSpeech: (text: string, voice?: string, speed?: number, language?: string): Promise<any> =>
    ipcRenderer.invoke('synthesize-speech', text, voice, speed, language),

  saveTranscript: (transcripts: any[], explicitConsent: boolean): Promise<any> =>
    ipcRenderer.invoke('save-transcript', transcripts, explicitConsent),

  selectAvatarImage: (): Promise<{ success: boolean; dataUrl?: string }> =>
    ipcRenderer.invoke('select-avatar-image'),

  setAlwaysOnTop: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke('set-always-on-top', enabled),

  sendToExtension: (payload: Record<string, any>) => ipcRenderer.send('send-to-extension', payload),

  setAvatarSpeaking: (speaking: boolean) => ipcRenderer.send('set-avatar-speaking', speaking),
  sendAvatarVisemeUpdate: (data: any) => ipcRenderer.send('avatar-viseme-update', data),
  sendAvatarImageUpdate: (dataUrl: string) => ipcRenderer.send('avatar-image-update', dataUrl),
  toggleAvatarPopout: () => ipcRenderer.send('toggle-avatar-popout'),

  // Listeners
  onExtensionMessage: (callback: (msg: ExtensionMessage) => void) => {
    ipcRenderer.on('extension-message', (_event, msg) => callback(msg));
  },
  onExtensionConnectionChanged: (callback: (connected: boolean) => void) => {
    ipcRenderer.on('extension-connection-changed', (_event, connected) => callback(connected));
  },
  onAvatarPopoutStatus: (callback: (open: boolean) => void) => {
    ipcRenderer.on('avatar-popout-status', (_event, open) => callback(open));
  },
  onAvatarSpeakingState: (callback: (speaking: boolean) => void) => {
    ipcRenderer.on('avatar-speaking-state', (_event, speaking) => callback(speaking));
  },
  onAvatarVisemeUpdate: (callback: (data: any) => void) => {
    ipcRenderer.on('avatar-viseme-update', (_event, data) => callback(data));
  },
  onAvatarImageUpdate: (callback: (dataUrl: string) => void) => {
    ipcRenderer.on('avatar-image-update', (_event, dataUrl) => callback(dataUrl));
  },
  onGlobalHotkey: (callback: (action: 'speak' | 'stop' | 'toggle-listen') => void) => {
    ipcRenderer.on('global-hotkey', (_event, action) => callback(action));
  },

  // Window controls
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  maximizeWindow: () => ipcRenderer.send('maximize-window'),
  closeWindow: () => ipcRenderer.send('close-window'),
});
