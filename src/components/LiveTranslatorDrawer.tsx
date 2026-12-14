import { useCallback, useEffect, useRef, useState } from 'react';
import { Languages, Mic, MicOff, Volume2, X, Trash2 } from 'lucide-react';
import { auth } from '../lib/firebase';

interface LiveTranslatorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TranscriptEntry {
  id: string;
  role: 'speaker' | 'translated';
  text: string;
  timestamp: string;
}

const LANGUAGES = [
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'zh', label: 'Mandarin (中文)' },
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'ar', label: 'Arabic (العربية)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'ko', label: 'Korean (한국어)' },
  { code: 'it', label: 'Italian (Italiano)' },
  { code: 'pt', label: 'Portuguese (Português)' },
  { code: 'en', label: 'English' },
];

const PRESET_VOICES = [
  { id: 'mirror', label: 'Mirror Speaker Voice (Default)' },
  { id: 'Kore', label: 'Kore (Clear Warm)' },
  { id: 'Zephyr', label: 'Zephyr (Crisp Studio)' },
  { id: 'Puck', label: 'Puck (Bright Natural)' },
  { id: 'Charon', label: 'Charon (Deep Calm)' },
  { id: 'Fenrir', label: 'Fenrir (Bold Direct)' },
];

function pcmToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 0x8000;
  }
  return float32;
}

export function LiveTranslatorDrawer({ isOpen, onClose }: LiveTranslatorDrawerProps) {
  const [targetLang, setTargetLang] = useState('es');
  const [voice, setVoice] = useState('mirror');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const stopSession = useCallback(() => {
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current.clear();

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    nextStartTimeRef.current = 0;
    setStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  const schedulePlayback = useCallback((base64Audio: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const samples = base64ToFloat32(base64Audio);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  }, []);

  const appendTranscript = useCallback((role: 'speaker' | 'translated', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role && Date.now() - Number(last.id.split('-')[0]) < 3500) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.trim(),
        };
        return updated;
      }
      return [
        ...prev.slice(-30),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role,
          text: clean,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
      ];
    });
  }, []);

  const startSession = async () => {
    setErrorMessage(null);
    setStatus('connecting');

    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) {
        throw new Error('Please sign in first to use Live Counter Translation.');
      }
      const token = await user.getIdToken();

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const wsProto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const wsUrl = `${wsProto}://${window.location.host}/ws/translate?token=${encodeURIComponent(token)}&targetLang=${encodeURIComponent(targetLang)}&voice=${encodeURIComponent(voice)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          if (wsRef.current?.readyState !== WebSocket.OPEN) return;
          const channelData = event.inputBuffer.getChannelData(0);
          const base64 = pcmToBase64(channelData);
          wsRef.current.send(JSON.stringify({ audio: base64 }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.ready) {
          setStatus('live');
        } else if (msg.error) {
          setErrorMessage(msg.error);
          setStatus('error');
          stopSession();
        } else if (msg.inputTranscript) {
          appendTranscript('speaker', msg.inputTranscript);
        } else if (msg.outputTranscript) {
          appendTranscript('translated', msg.outputTranscript);
        } else if (msg.audio) {
          schedulePlayback(msg.audio);
        } else if (msg.interrupted) {
          for (const src of activeSourcesRef.current) {
            try {
              src.stop();
            } catch {
              // ignore
            }
          }
          activeSourcesRef.current.clear();
          if (outputCtxRef.current) {
            nextStartTimeRef.current = outputCtxRef.current.currentTime;
          }
        }
      };

      ws.onerror = () => {
        setErrorMessage('WebSocket connection error during live translation.');
        setStatus('error');
        stopSession();
      };

      ws.onclose = () => {
        setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
      };
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Microphone or translation connection failed');
      setStatus('error');
      stopSession();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <aside className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0A1120] text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#D4AF37]">
              <Languages className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-xl font-semibold text-white">Live Counter Translator</h2>
              <p className="text-xs text-slate-400">Real-time speech-to-speech guest assistance</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopSession();
              onClose();
            }}
            aria-label="Close live translator"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 text-slate-400 transition-colors hover:border-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 border-b border-slate-800 p-6">
          <div className="grid grid-cols-1 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">
                Translate Spoken Audio Into
              </span>
              <select
                value={targetLang}
                disabled={status === 'live' || status === 'connecting'}
                onChange={(e) => setTargetLang(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-slate-100 outline-none focus:border-[#D4AF37] disabled:opacity-60"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-slate-300">
                Output Voice Profile
              </span>
              <select
                value={voice}
                disabled={status === 'live' || status === 'connecting'}
                onChange={(e) => setVoice(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-800 bg-[#0F182D] px-3 text-sm text-slate-100 outline-none focus:border-[#D4AF37] disabled:opacity-60"
              >
                {PRESET_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-3 pt-1">
            {status === 'live' || status === 'connecting' ? (
              <button
                type="button"
                onClick={stopSession}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-4 text-sm font-medium text-rose-200 transition-colors hover:bg-rose-500/25 whitespace-nowrap"
              >
                <MicOff className="h-4 w-4" />
                <span>{status === 'connecting' ? 'Connecting...' : 'Stop Live Mic'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startSession}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 text-sm font-semibold text-[#070C17] transition-colors hover:bg-[#E5C158] whitespace-nowrap"
              >
                <Mic className="h-4 w-4" />
                <span>Start Counter Translation</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTranscripts([])}
              title="Clear transcript"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-800 text-slate-400 transition-colors hover:border-slate-700 hover:text-white"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          {status === 'live' && (
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Microphone streaming at 16 kHz · Output playback at 24 kHz</span>
            </div>
          )}

          {errorMessage && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-6">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Bilingual Counter Transcript</span>
            <span className="flex items-center gap-1">
              <Volume2 className="h-3.5 w-3.5 text-[#D4AF37]" />
              <span>Audio active</span>
            </span>
          </div>

          {transcripts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs leading-relaxed text-slate-400">
              Speak naturally to translate orders, dietary requests, or billing totals at the counter. Your voice and translated audio transcripts will appear here in real time.
            </div>
          ) : (
            <div className="space-y-3">
              {transcripts.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border px-3.5 py-2.5 text-sm ${
                    entry.role === 'translated'
                      ? 'border-[#D4AF37]/30 bg-[#D4AF37]/10 text-amber-50'
                      : 'border-slate-800 bg-[#0F182D] text-slate-200'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span>{entry.role === 'translated' ? 'Translated Speech' : 'Spoken Input'}</span>
                    <span className="font-mono-tabular">{entry.timestamp}</span>
                  </div>
                  <p className="leading-relaxed">{entry.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
