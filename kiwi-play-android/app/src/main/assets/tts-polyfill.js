// Android's built-in web view has no speechSynthesis, so this gives Kiwi Play the standard
// speechSynthesis / SpeechSynthesisUtterance API, backed by the tablet's own text-to-speech engine
// (window.KiwiTTS, provided by MainActivity). The web app's speech code runs unchanged.
(function () {
  if (!window.KiwiTTS || window.__kiwiTtsReady) return;
  window.__kiwiTtsReady = true;
  window.KiwiApp = true;

  var waiting = {}, seq = 0, pending = 0, speaking = false;

  function Utterance(text) {
    this.text = text || ''; this.lang = 'en-US'; this.voice = null;
    this.rate = 1; this.pitch = 1; this.volume = 1;
    this.onstart = null; this.onend = null; this.onerror = null; this.onboundary = null; this.onpause = null; this.onresume = null;
  }
  Utterance.prototype.addEventListener = function (type, fn) { this['on' + type] = fn; };

  function readVoices() {
    try {
      return JSON.parse(window.KiwiTTS.getVoices()).map(function (v) {
        return { name: v.name, lang: v.lang, localService: !!v.local, default: !!v.isDefault, voiceURI: v.name };
      });
    } catch (e) { return []; }
  }

  var synth = {
    paused: false,
    onvoiceschanged: null,
    get speaking() { return speaking || pending > 0; },
    get pending() { return pending > 0; },
    getVoices: readVoices,
    speak: function (u) {
      if (!u) return;
      var id = 'k' + (++seq);
      waiting[id] = u; pending++;
      try {
        window.KiwiTTS.speak(id, String(u.text || ''), Number(u.rate) || 1, Number(u.pitch) || 1, u.voice && u.voice.name ? u.voice.name : '');
      } catch (e) { done('error', id); }
    },
    cancel: function () {
      try { window.KiwiTTS.stop(); } catch (e) {}
      waiting = {}; pending = 0; speaking = false;
    },
    pause: function () {}, resume: function () {},
    addEventListener: function (type, fn) { if (type === 'voiceschanged') synth.onvoiceschanged = fn; }
  };

  function done(type, id) {
    var u = waiting[id];
    if (!u) return;
    delete waiting[id]; pending = Math.max(0, pending - 1); speaking = pending > 0;
    var f = type === 'end' ? u.onend : u.onerror;
    if (typeof f === 'function') { try { f({ type: type, utterance: u, error: type === 'error' ? 'synthesis-failed' : undefined }); } catch (e) {} }
  }

  // Called from Java.
  window.__kiwiTtsEvent = function (type, id) {
    if (type === 'start') {
      var u = waiting[id]; speaking = true;
      if (u && typeof u.onstart === 'function') { try { u.onstart({ type: 'start', utterance: u }); } catch (e) {} }
    } else done(type, id);
  };
  window.__kiwiTtsVoicesChanged = function () {
    if (typeof synth.onvoiceschanged === 'function') { try { synth.onvoiceschanged({ type: 'voiceschanged' }); } catch (e) {} }
  };

  window.SpeechSynthesisUtterance = Utterance;
  try { Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true }); }
  catch (e) { window.speechSynthesis = synth; }
})();
