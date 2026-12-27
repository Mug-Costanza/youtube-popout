#!/usr/bin/python3
"""for-firefox.py FOLDER: puts a copy of this extension there that Firefox takes. The code is the same; only the manifest names the background script differently, and Chrome shows a warning if it finds both."""
import json, os, shutil, sys
here = os.path.dirname(os.path.abspath(__file__)); to = sys.argv[1]
os.makedirs(to, exist_ok=True)
for f in os.listdir(here):
    if f.endswith((".js", ".png")): shutil.copy(os.path.join(here, f), to)
m = json.load(open(os.path.join(here, "manifest.json"))); m["background"] = {"scripts": ["background.js"]}; del m["key"], m["minimum_chrome_version"]
json.dump(m, open(os.path.join(to, "manifest.json"), "w"), indent=2)
