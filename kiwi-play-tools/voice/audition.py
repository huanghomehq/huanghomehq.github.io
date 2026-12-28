"""Make the Kiwi Play voice audition: the same short script in several warm, kid-friendly
Google Cloud Text-to-Speech voices, saved as MP3s with a simple page to compare them.

Runs in GitHub Actions with the GOOGLE_TTS_KEY secret. Writes kiwi-play/voice-audition/.
"""
import base64
import html
import json
import os
import sys
import urllib.error
import urllib.request

KEY = os.environ.get("GOOGLE_TTS_KEY", "").strip()
if not KEY:
    sys.exit("GOOGLE_TTS_KEY is not set")

OUT = os.path.join(os.path.dirname(__file__), "..", "..", "kiwi-play", "voice-audition")
os.makedirs(OUT, exist_ok=True)

SCRIPT = ("Hi! Let's trace the letter U together. Start on the yellow dot. "
          "Big line, turn, big line. "
          "Great job! How many fire trucks? Let's count. One, two, three! "
          "You wrote your name!")

TEACHER = ("Read this aloud to a four-year-old like a warm, gentle preschool teacher: "
           "kind, calm and encouraging, a little slower than normal, with a smile in your voice.")
CHEERY = ("Read this aloud to a four-year-old like a cheerful, playful children's TV host: "
          "bright and friendly but never loud, unhurried, with clear words.")

# (id, label, description, request voice, audio config extras, style prompt or None)
OPTIONS = [
    ("a", "Sulafat", "Warm (Chirp 3 HD)", {"languageCode": "en-US", "name": "en-US-Chirp3-HD-Sulafat"}, {"speakingRate": 0.95}, None),
    ("b", "Achernar", "Soft (Chirp 3 HD)", {"languageCode": "en-US", "name": "en-US-Chirp3-HD-Achernar"}, {"speakingRate": 0.95}, None),
    ("c", "Vindemiatrix", "Gentle (Chirp 3 HD)", {"languageCode": "en-US", "name": "en-US-Chirp3-HD-Vindemiatrix"}, {"speakingRate": 0.95}, None),
    ("d", "Achird", "Friendly (Chirp 3 HD)", {"languageCode": "en-US", "name": "en-US-Chirp3-HD-Achird"}, {"speakingRate": 0.95}, None),
    ("e", "Leda", "Youthful (Chirp 3 HD)", {"languageCode": "en-US", "name": "en-US-Chirp3-HD-Leda"}, {"speakingRate": 0.95}, None),
    ("f", "Puck", "Upbeat, male (Chirp 3 HD)", {"languageCode": "en-US", "name": "en-US-Chirp3-HD-Puck"}, {"speakingRate": 0.95}, None),
    ("g", "Kore — preschool teacher", "Gemini voice told to be a warm, gentle preschool teacher", {"languageCode": "en-US", "name": "Kore", "modelName": "gemini-2.5-flash-tts"}, {}, TEACHER),
    ("h", "Sulafat — cheerful host", "Gemini voice told to be a cheerful, playful kids' TV host", {"languageCode": "en-US", "name": "Sulafat", "modelName": "gemini-2.5-flash-tts"}, {}, CHEERY),
]


def synth(voice, extra, prompt):
    body = {
        "input": {"text": SCRIPT},
        "voice": voice,
        "audioConfig": dict({"audioEncoding": "MP3", "sampleRateHertz": 24000}, **extra),
    }
    if prompt:
        body["input"]["prompt"] = prompt
    last = None
    for version in ("v1", "v1beta1"):
        req = urllib.request.Request(
            "https://texttospeech.googleapis.com/%s/text:synthesize?key=%s" % (version, KEY),
            data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return base64.b64decode(json.load(r)["audioContent"]), None
        except urllib.error.HTTPError as e:
            last = "%s %s" % (e.code, e.read().decode(errors="replace")[:300])
        except Exception as e:  # network etc.
            last = str(e)[:300]
    return None, last


cards, ok = [], 0
for oid, label, desc, voice, extra, prompt in OPTIONS:
    audio, err = synth(voice, extra, prompt)
    if audio:
        with open(os.path.join(OUT, oid + ".mp3"), "wb") as f:
            f.write(audio)
        ok += 1
        cards.append('<div class="c"><div class="t"><span class="k">%s</span> %s</div><div class="d">%s</div>'
                     '<audio controls preload="none" src="%s.mp3"></audio></div>' % (oid.upper(), html.escape(label), html.escape(desc), oid))
        print("ok  ", oid, label)
    else:
        cards.append('<div class="c off"><div class="t"><span class="k">%s</span> %s</div><div class="d">Not available: %s</div></div>'
                     % (oid.upper(), html.escape(label), html.escape(err or "unknown error")))
        print("FAIL", oid, label, err)

page = """<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kiwi Play voice audition</title><style>
body{font-family:system-ui,sans-serif;background:#F3F7F5;color:#1F3B39;margin:0;padding:24px}
h1{font-size:24px;margin:0 0 6px}.s{color:#55615F;margin:0 0 18px;line-height:1.4}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px}
.c{background:#fff;border-radius:16px;padding:16px;box-shadow:0 2px 0 #D5DED9}.c.off{opacity:.55}
.t{font-weight:700;font-size:18px}.k{display:inline-block;background:#2F6F6A;color:#fff;border-radius:8px;padding:2px 9px;margin-right:6px}
.d{color:#55615F;font-size:14px;margin:6px 0 10px}audio{width:100%}
</style></head><body><h1>Kiwi Play voice audition</h1>
<p class="s">Same words in each voice: “""" + html.escape(SCRIPT) + """”<br>Play a few, then tell Claude the letter you like best.</p>
<div class="g">""" + "".join(cards) + "</div></body></html>"
with open(os.path.join(OUT, "index.html"), "w") as f:
    f.write(page)
print("%d of %d voices made" % (ok, len(OPTIONS)))
if ok == 0:
    sys.exit("No voices could be made; see errors above")
