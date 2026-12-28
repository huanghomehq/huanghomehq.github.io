"""Record every line Kiwi Play says in its two voices (Google Cloud Text-to-Speech, Chirp 3 HD):
  a = Sulafat (warm), f = Puck (upbeat)
Reads kiwi-play-tools/voice/lines.json (the app's spoken lines; no child's name in it).
Writes kiwi-play/voice/v1/{a,f}/<id>.mp3 and kiwi-play/voice/v1/manifest.json ({line: id}).
Already-recorded lines are skipped, so re-running only records new lines.
Runs in GitHub Actions with the GOOGLE_TTS_KEY secret.
"""
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

KEY = os.environ.get("GOOGLE_TTS_KEY", "").strip()
if not KEY:
    sys.exit("GOOGLE_TTS_KEY is not set")

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "kiwi-play", "voice", "v1")
VOICES = {"a": "en-US-Chirp3-HD-Sulafat", "f": "en-US-Chirp3-HD-Puck"}
RATE = 0.95


def clip_key(s):
    """Must match clipKey() in kiwi-play/app.js."""
    s = s.replace("\u2014", ", ").replace("\u2026", ". ")
    s = re.sub("[\u2019\u2018]", "'", s)
    s = re.sub("[\u201c\u201d]", '"', s)
    return re.sub(r"\s+", " ", s).strip()


def clip_id(s):
    """FNV-1a 32-bit of the UTF-8 line, as 8 hex digits."""
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return "%08x" % h


def synth(text, voice):
    body = {"input": {"text": text},
            "voice": {"languageCode": "en-US", "name": voice},
            "audioConfig": {"audioEncoding": "MP3", "sampleRateHertz": 24000, "speakingRate": RATE}}
    for attempt in range(6):
        req = urllib.request.Request(
            "https://texttospeech.googleapis.com/v1/text:synthesize?key=" + KEY,
            data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return base64.b64decode(json.load(r)["audioContent"])
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:200]
            if e.code in (429, 500, 503) and attempt < 5:
                time.sleep(2 + attempt * 3)
                continue
            print("FAIL", voice, repr(text), e.code, msg)
            return None
        except Exception as e:
            if attempt < 5:
                time.sleep(2 + attempt * 3)
                continue
            print("FAIL", voice, repr(text), str(e)[:200])
            return None


lines = json.load(open(os.path.join(HERE, "lines.json")))
clips = {}
for line in lines:
    k = clip_key(line)
    if k:
        clips[k] = clip_id(k)

made = skipped = failed = chars = 0
for v, voice in VOICES.items():
    os.makedirs(os.path.join(OUT, v), exist_ok=True)
for k, cid in sorted(clips.items()):
    for v, voice in VOICES.items():
        path = os.path.join(OUT, v, cid + ".mp3")
        if os.path.exists(path) and os.path.getsize(path) > 0:
            skipped += 1
            continue
        audio = synth(k, voice)
        if audio:
            with open(path, "wb") as f:
                f.write(audio)
            made += 1
            chars += len(k)
        else:
            failed += 1
        time.sleep(0.12)

# Only list lines that exist in both voices, so the app never asks for a missing file.
ok = {k: cid for k, cid in clips.items()
      if all(os.path.exists(os.path.join(OUT, v, cid + ".mp3")) for v in VOICES)}
manifest = {"version": time.strftime("%Y-%m-%d %H:%M"), "voices": {"a": "Sulafat", "f": "Puck"}, "clips": ok}
with open(os.path.join(OUT, "manifest.json"), "w") as f:
    json.dump(manifest, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
print("lines %d | recorded now %d (%d characters) | already had %d | failed %d | in manifest %d"
      % (len(clips), made, chars, skipped, failed, len(ok)))
if not ok:
    sys.exit("Nothing recorded")
