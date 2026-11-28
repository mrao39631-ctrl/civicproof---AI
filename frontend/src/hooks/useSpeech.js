import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Speech-to-text for the fallback screen (PRD §6.3, OPEN-QUESTIONS #6).
 * Browser-native recognition; when the browser has no engine the mic is
 * disabled with a visible reason, and the option list remains usable.
 */
export function useSpeech({ lang = "en-IN", onTranscript } = {}) {
  const Recognition =
    typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
  const supported = Boolean(Recognition);

  const recognitionRef = useRef(null);
  const transcriptRef = useRef("");
  const callbackRef = useRef(onTranscript);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    callbackRef.current = onTranscript;
  }, [onTranscript]);

  const stop = useCallback(() => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    setListening(false);
  }, []);

  useEffect(() => () => recognitionRef.current?.abort(), []);

  const start = useCallback(() => {
    if (!Recognition) {
      setError("Voice input isn't available in this browser.");
      return;
    }
    setError(null);
    transcriptRef.current = "";

    const recognition = new Recognition();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = true;

    recognition.onresult = (event) => {
      let text = "";
      for (let index = 0; index < event.results.length; index += 1) {
        text += event.results[index][0].transcript;
      }
      transcriptRef.current = text.trim();
      callbackRef.current?.(transcriptRef.current);
    };
    recognition.onerror = (event) => {
      setError(
        event.error === "not-allowed"
          ? "Microphone permission is off."
          : "Voice input stopped. You can try again or pick an option.",
      );
      setListening(false);
    };
    recognition.onend = () => setListening(false);

    try {
      recognition.start();
      recognitionRef.current = recognition;
      setListening(true);
    } catch {
      setError("Voice input could not start. You can pick an option instead.");
      setListening(false);
    }
  }, [Recognition, lang]);

  return { supported, listening, error, start, stop };
}
