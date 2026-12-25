const LANG_MAP = {
  en: 'en-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
  te: 'te-IN',
};

export function canSpeak() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking() {
  if (canSpeak()) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(text, lang = 'en', onEnd) {
  if (!canSpeak() || !text) return false;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const targetLang = LANG_MAP[lang] || 'en-IN';
  utter.lang = targetLang;
  utter.rate = 0.94;
  utter.pitch = 1.0;

  const voices = window.speechSynthesis.getVoices();
  const match =
    voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase())) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en'));
  if (match) utter.voice = match;
  if (onEnd) utter.onend = onEnd;

  window.speechSynthesis.speak(utter);
  return true;
}
