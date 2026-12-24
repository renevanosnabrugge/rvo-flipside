// To add an integration, implement the same shape (id, capabilities, create) and register it here.
import { localAudioProvider } from './localAudio.js';
import { tidalManualProvider } from './tidalManual.js';

export const providers = {
  [tidalManualProvider.id]: tidalManualProvider,
  [localAudioProvider.id]: localAudioProvider,
};
