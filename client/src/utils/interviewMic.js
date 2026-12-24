// Web Speech recognition owns microphone access; no parallel audio stream is opened.
export function createInterviewMic(browser, { onListening, onError, onTranscript }) {
  const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition;
  if (!Recognition) return null;
  const recognition = new Recognition();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = false;
  let wanted = false, active = false, starting = false, disposed = false, retry;
  const clearRetry = () => browser.clearTimeout(retry);
  const start = () => {
    if (!wanted || active || starting || disposed) return;
    starting = true;
    try { recognition.start(); }
    catch {
      starting = false;
      wanted = false;
      onListening(false);
      onError("The microphone could not start. Try again or type your answer.");
    }
  };
  recognition.onstart = () => {
    starting = false; active = true;
    if (!wanted || disposed) { try { recognition.stop(); } catch { /* already stopped */ } return; }
    onListening(true);
  };
  recognition.onresult = event => {
    if (!wanted || disposed) return;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (event.results[i].isFinal) onTranscript(event.results[i][0].transcript);
    }
  };
  recognition.onerror = event => {
    if (disposed) return;
    if (event.error === "aborted" || event.error === "no-speech") return;
    wanted = false; clearRetry(); onListening(false);
    const messages = {
      "not-allowed": "Microphone permission was denied. Allow microphone access for this website in your browser settings, then try again.",
      "service-not-allowed": "Speech recognition is blocked by your browser. Try Chrome or type your answer.",
      "audio-capture": "No accessible microphone was found. Check your input device and microphone permissions.",
      network: "The browser's speech recognition service is unavailable. Check your connection or type your answer.",
      "language-not-supported": "Speech recognition does not support this language in your browser."
    };
    onError(messages[event.error] || "Speech recognition failed. Try again or type your answer.");
  };
  recognition.onend = () => {
    starting = false; active = false;
    if (disposed) return;
    onListening(false);
    if (wanted) { clearRetry(); retry = browser.setTimeout(start, 200); }
  };
  const stop = () => {
    wanted = false; clearRetry();
    if (active || starting) { try { recognition.abort(); } catch { /* already stopped */ } }
    onListening(false);
  };
  return {
    start() { wanted = true; start(); },
    stop,
    dispose() { disposed = true; wanted = false; clearRetry(); try { recognition.abort(); } catch { /* already stopped */ } }
  };
}
