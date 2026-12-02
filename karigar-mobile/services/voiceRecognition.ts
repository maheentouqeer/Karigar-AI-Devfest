import { Platform } from 'react-native';
import type {
  SpeechResultsEvent,
  SpeechErrorEvent,
} from '@react-native-voice/voice';

type Callbacks = {
  onResult: (text: string) => void;
  onError: (error: string) => void;
  onStart?: () => void;
  onEnd?: () => void;
};

interface WebSpeechRecognitionResultItem {
  transcript?: string;
}

interface WebSpeechRecognitionEvent {
  results?: ArrayLike<ArrayLike<WebSpeechRecognitionResultItem>>;
}

interface WebSpeechRecognitionErrorEvent {
  error?: string;
}

interface WebSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: WebSpeechRecognitionEvent) => void) | null;
  onerror: ((event: WebSpeechRecognitionErrorEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type WebSpeechRecognitionConstructor = new () => WebSpeechRecognition;

type NativeVoiceModule = {
  onSpeechStart?: () => void;
  onSpeechEnd?: () => void;
  onSpeechResults?: (e: SpeechResultsEvent) => void;
  onSpeechError?: (e: SpeechErrorEvent) => void;
  start: (locale: string) => Promise<void>;
  stop: () => Promise<void>;
  destroy: () => Promise<void>;
};

let callbacks: Callbacks | null = null;
let webRecognition: WebSpeechRecognition | null = null;

function getNativeVoice(): NativeVoiceModule | null {
  if (Platform.OS === 'web') return null;
  // Lazy-require native module only on iOS/Android to avoid web runtime crashes.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('@react-native-voice/voice') as { default?: NativeVoiceModule };
  return mod?.default ?? (mod as unknown as NativeVoiceModule);
}

const nativeVoice = getNativeVoice();
if (nativeVoice) {
  nativeVoice.onSpeechStart = () => {
    callbacks?.onStart?.();
  };

  nativeVoice.onSpeechEnd = () => {
    callbacks?.onEnd?.();
  };

  nativeVoice.onSpeechResults = (e: SpeechResultsEvent) => {
    if (e.value && e.value.length > 0) {
      const text = e.value[0];
      if (text) callbacks?.onResult(text);
    }
  };

  nativeVoice.onSpeechError = (e: SpeechErrorEvent) => {
    callbacks?.onError(e.error?.message ?? 'Voice error');
  };
}

function getWebSpeechConstructor(): WebSpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: WebSpeechRecognitionConstructor;
    webkitSpeechRecognition?: WebSpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/** Start speech recognition using native Voice on mobile or Web Speech API on web. */
export const startListening = async (cb: Callbacks, language = 'ur-PK'): Promise<void> => {
  callbacks = cb;

  if (Platform.OS === 'web') {
    const SpeechRec = getWebSpeechConstructor();
    if (!SpeechRec) {
      cb.onError('Browser speech recognition is unavailable. Please type your message.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = language;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => cb.onStart?.();
      rec.onend = () => cb.onEnd?.();
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) cb.onResult(transcript);
      };
      rec.onerror = (event) => {
        cb.onError(event.error || 'Browser voice recognition error');
      };
      webRecognition = rec;
      rec.start();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Voice recognition failed in browser';
      cb.onError(msg);
    }
    return;
  }

  try {
    if (!nativeVoice) {
      cb.onError('Voice recognition module unavailable.');
      return;
    }
    await nativeVoice.start(language);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Voice error';
    cb.onError(msg);
  }
};

/** Stop active speech recognition. */
export const stopListening = async (): Promise<void> => {
  if (Platform.OS === 'web') {
    try {
      webRecognition?.stop();
    } catch {}
    return;
  }
  try {
    await nativeVoice?.stop();
  } catch {}
};

/** Destroy speech recognition instance and clear callbacks. */
export const destroyVoice = async (): Promise<void> => {
  if (Platform.OS === 'web') {
    try {
      webRecognition?.abort();
      webRecognition = null;
      callbacks = null;
    } catch {}
    return;
  }
  try {
    await nativeVoice?.destroy();
    callbacks = null;
  } catch {}
};
