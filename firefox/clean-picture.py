#!/usr/bin/python3
"""Keeps Firefox's own buttons and timeline off its picture-in-picture while the pop-out is around it (Firefox shows them whenever the video is paused).
They still appear when the mouse is on the picture itself, so picture-in-picture without the pop-out works as usual. Takes effect when Firefox starts again.
"clean-picture.py remove" takes it out."""
import configparser, os, re, sys
MARK = ("/* pop-out: no controls on the picture unless the mouse is on it */", "/* pop-out end */")
RULE = f"""{MARK[0]}
@-moz-document url("chrome://global/content/pictureinpicture/player.xhtml") {{ body:not(:hover) #controls {{ display: none !important; }} }}
{MARK[1]}
"""
PREF = 'user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);'
def profiles():
    for root in ("~/.config/mozilla/firefox", "~/.mozilla/firefox", "~/snap/firefox/common/.mozilla/firefox", "~/.var/app/org.mozilla.firefox/.mozilla/firefox"):
        root = os.path.expanduser(root); c = configparser.RawConfigParser()
        c.read([os.path.join(root, "installs.ini")])
        for p in dict.fromkeys(c.get(s, "Default", fallback="") for s in c.sections()):
            if p and os.path.isdir(os.path.join(root, p)): yield os.path.join(root, p)
def read(f):
    try: return open(f, encoding="utf-8").read()
    except FileNotFoundError: return ""
def write(f, text):
    with open(f + ".new", "w", encoding="utf-8") as o: o.write(text)
    os.replace(f + ".new", os.path.realpath(f))
for p in profiles():
    f = os.path.join(p, "chrome", "userChrome.css"); old = read(f); new = re.sub(re.escape(MARK[0]) + ".*?" + re.escape(MARK[1]) + r"\n?", "", old, flags=re.S)
    if sys.argv[1:] != ["remove"]:
        new = (new.rstrip("\n") + "\n\n" if new.strip() else "") + RULE; os.makedirs(os.path.dirname(f), exist_ok=True); js = os.path.join(p, "user.js"); text = read(js)
        if PREF not in text: write(js, (text.rstrip("\n") + "\n" if text else "") + PREF + "\n")
    if new != old: write(f, new); print("Firefox's controls stay off the picture from the next time Firefox starts" if sys.argv[1:] != ["remove"] else "Firefox's controls are back from the next time Firefox starts")
