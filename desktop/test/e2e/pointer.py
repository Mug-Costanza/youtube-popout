#!/usr/bin/python3
"""Real mouse and keys for the hidden test screen (XTest). Reads lines: move X Y | down | up | key NAME | shot FILE. Answers "ok"."""
import ctypes, sys, time
x = ctypes.CDLL("libX11.so.6"); t = ctypes.CDLL("libXtst.so.6")
x.XOpenDisplay.restype = ctypes.c_void_p; x.XStringToKeysym.restype = ctypes.c_ulong
d = ctypes.c_void_p(x.XOpenDisplay(None))
for line in sys.stdin:
    what, *rest = line.split()
    if what == "move": t.XTestFakeMotionEvent(d, -1, int(rest[0]), int(rest[1]), 0)
    elif what in ("down", "up"): t.XTestFakeButtonEvent(d, 1, what == "down", 0)
    elif what == "key":
        c = [x.XKeysymToKeycode(d, ctypes.c_ulong(x.XStringToKeysym(k.encode()))) for k in rest[0].split("+")]
        for k in c: t.XTestFakeKeyEvent(d, k, 1, 0)
        for k in reversed(c): t.XTestFakeKeyEvent(d, k, 0, 0)
    elif what == "shot":
        import gi
        gi.require_version("Gdk", "3.0")
        from gi.repository import Gdk
        r = Gdk.get_default_root_window(); Gdk.pixbuf_get_from_window(r, 0, 0, r.get_width(), r.get_height()).savev(rest[0], "png", [], [])
    x.XSync(d, 0); time.sleep(.02); print("ok", flush=True)
