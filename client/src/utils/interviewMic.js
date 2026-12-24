const localOptions = {langs:["en-US"],processLocally:true,quality:"dictation"};
const recognitionConstructor = browser => browser.SpeechRecognition || browser.webkitSpeechRecognition;
export async function offlineRecognitionAvailability(browser) {
  const Recognition = recognitionConstructor(browser);
  if (!Recognition || !("processLocally" in Recognition.prototype) || !Recognition.available) return "unavailable";
  try {
    const state=await Recognition.available(localOptions);
    return ["available","downloadable","downloading"].includes(state)?state:"unavailable";
  } catch { return "unavailable"; }
}
export async function installOfflineRecognition(browser) {
  const Recognition = recognitionConstructor(browser);
  if (!Recognition?.install) return false;
  try { return (await Recognition.install(localOptions)) === true; } catch { return false; }
}

// Web Speech recognition owns microphone access; no parallel audio stream is opened.
export function createInterviewMic(browser, { onListening, onError, onTranscript }) {
  const Recognition = recognitionConstructor(browser);
  if (!Recognition) return null;
  const recognition = new Recognition();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = false;
  let wanted = false, active = false, starting = false, disposed = false, local = false, retry;
  const clearRetry = () => browser.clearTimeout(retry);
  const start = () => {
    if (!wanted || active || starting || disposed) return;
    starting = true;
    try {
      if ("processLocally" in recognition) recognition.processLocally = local;
      recognition.start();
    }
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
      network: local ? "Offline speech recognition is unavailable. Try again or type your answer." : "The browser’s online speech recognition service is unavailable. Use offline recognition if offered, or open the site directly in Chrome.",
      "language-not-supported": "Speech recognition does not support this language in your browser."
    };
    onError(messages[event.error] || "Speech recognition failed. Try again or type your answer.", event.error);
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
    useOffline() { local = true; },
    stop,
    dispose() { disposed = true; wanted = false; clearRetry(); try { recognition.abort(); } catch { /* already stopped */ } }
  };
}
