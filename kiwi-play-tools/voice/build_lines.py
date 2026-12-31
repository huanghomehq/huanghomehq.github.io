"""Build lines.json: every sentence (as the app splits it for speaking) that Kiwi Play can say.
Reads the app's own word lists from kiwi-play/games.js and lessons.json, so new content is picked up.
Never includes a child's name (that is typed on the tablet and falls back to the tablet voice).
Run:  python3 kiwi-play-tools/voice/build_lines.py
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, "..", "..", "kiwi-play")
games = open(os.path.join(APP, "games.js"), encoding="utf-8").read()
lessons = json.load(open(os.path.join(APP, "lessons.json"), encoding="utf-8"))

LETTERS = [chr(c) for c in range(65, 91)]
DIGITS = [str(d) for d in range(10)]
NUMW = re.search(r"const NUMW = \[([^\]]*)\]", games).group(1)
NUMW = [w.strip().strip("'") for w in NUMW.split(",")]


def chunks(t):
    """Same as speechChunks() in app.js."""
    t = t.replace("\u2014", ", ").replace("\u2026", ". ").replace("\u2019", "'")
    t = re.sub(r"\s+", " ", t).strip()
    return [c.strip() for c in re.findall(r"[^.!?]+[.!?]*", t) if c.strip()]


lines = set()


def say(t, pieces=False):
    for c in chunks(t):
        lines.add(c)
        if pieces and "," in c:
            for p in re.split(r",\s*", c):
                if p.strip():
                    lines.add(p.strip())


def win(t):
    say(t + " Tap the arrow.")


cap = lambda s: s[:1].upper() + s[1:]

# ---- general screens
for t in ["Hi! Pick a picture, or tap the star.", "Pick a game.", "Green button to keep playing. House to go home.",
          "All done! Go show a grown-up what you learned. Green button to play more. House to go home.",
          "All done! Green button to play more. House to go home.", "All done! Tap the house.",
          "Rest time! Great playing today. See you tomorrow.", "Draw, color a picture, or color by number?",
          "Hi! Let's trace the letter U together. Start on the yellow dot.", "Hi! The voice is working.", "Yes!"]:
    say(t)

# ---- tracing (letters and numbers)
stroke_words = set(re.findall(r"say: '([^']+)'", games))
for w in stroke_words:
    say(w + ".")
for n in range(2, 6):
    say("Good! Now line %d." % n)
say("Start on the yellow dot.")
say("Keep going from the yellow dot.")
for L in LETTERS:
    say("Trace big %s. Start on the yellow dot." % L)
    win("You traced %s!" % L)
for d in DIGITS:
    say("Trace the number %s. Start on the yellow dot." % d)
    win("You traced the number %s!" % d)

# ---- My name (letters are said one by one; the name itself is never recorded)
say("I can write my name!")
say("Ask a grown-up to type your name.")
win("You wrote your name!")
for L in LETTERS:
    lines.add(L)
    lines.add(L + ".")
    say("Start with %s." % L)
    say("Now %s." % L)

# ---- How many?
single = {"hero": "superhero", "firetruck": "fire truck", "dumptruck": "dump truck"}
plural_map = dict(re.findall(r"(\w+): '([^']+)'", re.search(r"const plural = \(t\) => \(\{(.*?)\}\[t\]", games).group(1)))
plural = lambda t: plural_map.get(t, t + "s")
things = set(lessons.get("countThings", [])) | {"apple", "acorn", "leaf"}
for th in things:
    say("How many %s? Touch each one and count." % plural(th))
    for n in range(1, 21):
        win("I see %s %s!" % (NUMW[n], single.get(th, th) if n == 1 else plural(th)))
for n in range(1, 21):
    lines.add(str(n))
say("Let's count together. Touch each one.")

# ---- Color by number / letter
s = games.index("const PICS = {")
for m in re.finditer(r"\n    (\w+): \{ name: '([^']+)',(.*?)keys: \[(\[.*?\])\]", games[s:s + 80000]):
    name, letters = m.group(2), "letters: true" in m.group(3)
    keys = re.findall(r"\['([^']+)', [^,\]]+, '([^']+)'\]", m.group(4))
    say("Color the %s. Pick a crayon, then find its %s" % (name, "letter." if letters else "number."))
    for lab, cname in keys:
        say("%s is %s" % (lab, cname) if letters else cname)
    win("Your %s is done! It's in your pictures." % name)
# picture maker (cbn.js): every picture name it can make, every crayon, and letter + crayon pairs
cbn = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "kiwi-play", "cbn.js")).read()
cnames = re.findall(r"'?([a-z][a-z ]*?)'?: '#[0-9A-F]{6}'", cbn[cbn.index("const C = {"):cbn.index("};", cbn.index("const C = {"))])
pnames = sorted(set(re.findall(r"name: '([^']+)'", cbn)))
assert len(cnames) == 11 and len(pnames) >= 20, (cnames, pnames)
for name in pnames:
    for kind in ("letter.", "number."):
        say("Color the %s. Pick a crayon, then find its %s" % (name, kind))
    win("Your %s is done! It's in your pictures." % name)
for c in cnames:
    say(c)
    for L in "ABCDEFGHIJKLMNOPQRSTUVWXYZ":
        say("%s is %s" % (L, c))
# jigsaw puzzle
say("Make the picture! Drag the pieces into the puzzle.")
say("It fits!")
say("Try another spot.")
win("You did the puzzle!")
# animal shape puzzles
for a in ("whale", "fish", "turtle", "elephant", "dinosaur"):
    say("Make the %s! Drag the pieces into the shape." % a)
    win("You made the %s!" % a)
say("Hmm, look at the letter again.")
say("Hmm, look at the number again.")

# ---- I spy / Find the number
for T in LETTERS + DIGITS:
    noun = "number" if T in DIGITS else "letter"
    say("I spy the %s %s! Find all the %s's." % (noun, T, T))
    win("You found all the %s's!" % T)
    for ch in (DIGITS if noun == "number" else LETTERS):
        art = ch if noun == "number" else (("an " if re.match(r"[AEFHILMNORSX]", ch) else "a ") + ch)
        say("That's %s. Look for %s." % (art, T))
for n in range(1, 13):
    lines.add(str(n))

# ---- Hidden pictures
obj = re.search(r"const OBJ = \{([\s\S]*?)\n  \};", games).group(1)
names = re.findall(r"(\w+): \['([^']+)'", obj)
said = lambda w: ("an " if re.match(r"[aeiou]", w) else "a ") + w
targets = [said(w) for _, w in names] + ["the letter " + L for L in LETTERS]
say("Find the hidden pictures!")
win("You found them all!")
for t in targets:
    lines.add("Look for " + t)
    lines.add(t)
    lines.add("and " + t + ".")
    say("You found %s!" % t)
    say("Look here for %s." % t)

# ---- Look and look again
for k in range(2, 6):
    say("Look and look again! These pictures are almost the same. Find %s things that are different." % NUMW[k])
for w in ["One!", "Two!", "Three!", "Four!", "Five!"]:
    say(w + " Keep looking.")
say("Look here, in both pictures.")
win("You found all the differences!")

out = sorted(lines)
json.dump(out, open(os.path.join(HERE, "lines.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(len(out), "lines,", sum(len(x) for x in out), "characters per voice")
