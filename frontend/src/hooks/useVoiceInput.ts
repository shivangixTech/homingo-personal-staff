import { useCallback, useEffect, useRef, useState } from 'react';
import { apiService, USE_REAL_BACKEND } from '../services/api';

const MAX_RECORDING_MS = 8000;

/**
 * Voice input.
 * - Backend mode with a microphone: records up to 8 s and sends the audio to
 *   POST /voice/transcribe (a stub today that returns sample text).
 * - Mock mode or no microphone: returns the same sample text, so the demo
 *   flow still works. The UI should say that voice is a stub.
 */
export function useVoiceInput(onText: (text: string) => void, onError?: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const onTextRef = useRef(onText);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTextRef.current = onText;
    onErrorRef.current = onError;
  }, [onText, onError]);

  const stop = useCallback(() => {
    window.clearTimeout(timerRef.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  const start = useCallback(async () => {
    const canRecord =
      USE_REAL_BACKEND && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
    setListening(true);
    if (!canRecord) {
      try {
        onTextRef.current(await apiService.transcribeAudio(new Blob()));
      } finally {
        setListening(false);
      }
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        recorderRef.current = null;
        try {
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          onTextRef.current(await apiService.transcribeAudio(blob));
        } catch (err) {
          onErrorRef.current?.(err instanceof Error ? err.message : 'Could not transcribe audio.');
        } finally {
          setListening(false);
        }
      };
      recorder.start();
      recorderRef.current = recorder;
      timerRef.current = window.setTimeout(stop, MAX_RECORDING_MS);
    } catch {
      setListening(false);
      onErrorRef.current?.('Microphone permission was denied or no microphone was found.');
    }
  }, [stop]);

  useEffect(() => stop, [stop]);

  const toggle = useCallback(() => (listening ? stop() : start()), [listening, start, stop]);
  return { listening, toggle };
}
