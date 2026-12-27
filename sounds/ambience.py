"""Background sounds for the YouTube pop-out: two rows, each a drop-down of recordings with a volume. They play while something else does; with the switch "Play without music" on, always,
also while the pop-out is hidden. A button beside the title (sound bars with a cross) then stops them.
Recordings: "library" next to this file, one folder per group (sources in CREDITS.txt). Your own: put ogg, opus, mp3, flac or wav files in Music/Background sounds.
The list unfolds inside the pop-out instead of in a menu window, because a menu takes the keyboard and the mouse away from everything else.
The sound itself is made by ambience-player; what you chose is kept in ~/.config/music-overlay-ambience.json."""
import json, os, subprocess
from gi.repository import Gdk, GdkPixbuf, GLib, Gtk, Pango
HERE = os.path.dirname(os.path.abspath(__file__)); LIBRARY = os.path.join(HERE, "library"); PLAYER = os.path.join(HERE, "ambience-player")
MINE = os.path.join(GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_MUSIC) or os.path.expanduser("~/Music"), "Background sounds")
CHOICE = os.path.expanduser("~/.config/music-overlay-ambience.json"); OLD = os.path.expanduser("~/.config/music-overlay.json")
TALL = 236                                                               # the list scrolls when it is longer than this
CSS = b"#sounds { background: rgba(255,255,255,.05); border-radius: 8px; padding: 4px; } #sounds #chosen { background: rgba(255,255,255,.14); } #sounds button { padding: 3px 6px; border-radius: 6px; } #keep { background: #444; border: none; box-shadow: none; border-radius: 99px; padding: 2px; margin: 0; min-width: 0; min-height: 0; } #keep:checked { background: #ccc; } #keep slider { background: #eee; border: none; box-shadow: none; border-radius: 99px; min-width: 12px; min-height: 12px; margin: 0; } #keep:checked slider { background: #333; } #keep image { color: transparent; -gtk-icon-shadow: none; }"
LINGER = 6                                                               # seconds they go on after a pause, so they don't stop between songs
KINDS = (".ogg", ".oga", ".opus", ".mp3", ".flac", ".wav"); NOISE = [("white", "White noise"), ("pink", "Pink noise"), ("brown", "Brown noise")]; ORDER = ["Rain", "Water", "Nature", "Places"]
LINE = '<g fill="none" stroke="#ccc" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{}</g>'
ART = {"Rain": LINE.format('<path d="M7 14a4 4 0 0 1 .3-8 5.500 5.500 0 0 1 10.400 1.500A3.300 3.300 0 0 1 17.500 14ZM8.500 17.500l-1 3M12.700 17.500l-1 3M17 17.500l-1 3"/>'),
       "Water": LINE.format('<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0"/>'), "Nature": LINE.format('<path d="M5 19C4 9 10 4 20 4c0 10-5 16-15 15ZM5 19 13 11"/>'),
       "Places": LINE.format('<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM16 10.500h1.500a2.300 2.300 0 0 1 0 4.600H16M8.500 3v2.500M12.500 3v2.500"/>'), "Noise": LINE.format('<path d="M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4"/>'),
       "My sounds": LINE.format('<path d="M9 17.500V5l10-2v12.500"/><circle cx="6.500" cy="17.500" r="2.500"/><circle cx="16.500" cy="15.500" r="2.500"/>'), "": LINE.format('<path d="M7 12h10"/>'), "fold": LINE.format('<path d="M7 10l5 5 5-5"/>'), "stop": LINE.format('<path d="M3.500 10v4M7.500 6v12M11.500 9v6M15.500 9.500l5 5M20.500 9.500l-5 5"/>')}
def art(name, size=16):
    l = GdkPixbuf.PixbufLoader.new_with_type("svg"); l.set_size(size, size); l.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 24 24">{ART.get(name, ART["Places"])}</svg>'.encode()); l.close(); return Gtk.Image.new_from_pixbuf(l.get_pixbuf())
def files(folder):
    try: return [f for f in sorted(os.listdir(folder), key=str.casefold) if f.lower().endswith(KINDS) and f[0] != "." and f.isprintable()]
    except OSError: return []
def sounds():
    """[(group, [(id, name)])], read anew every time the list opens."""
    try: groups = [g for g in os.listdir(LIBRARY) if files(os.path.join(LIBRARY, g))]
    except OSError: groups = []
    out = [(g, [(f"{g}/{f}", os.path.splitext(f)[0]) for f in files(os.path.join(LIBRARY, g))]) for g in sorted(groups, key=lambda g: (ORDER.index(g) if g in ORDER else 99, g))]
    own = [(os.path.join(MINE, f), os.path.splitext(f)[0]) for f in files(MINE)]; return out + [("Noise", NOISE)] + ([("My sounds", own)] if own else [])
def group_of(i): return "Noise" if i in dict(NOISE) else "My sounds" if i.startswith("/") else i.split("/")[0]
def name_of(i): return dict(NOISE).get(i) or os.path.splitext(os.path.basename(i))[0] or "None"
def saved():
    """[[sound, level 0-10], ...]. The first time, from the old Rain and Noise sliders."""
    try: rows = [[str(s), max(0, min(int(v), 10))] for s, v in json.load(open(CHOICE))["sounds"]][:2]
    except (OSError, ValueError, TypeError, KeyError):
        try: m = json.load(open(OLD))["mix"]; old = [(s, max(0, min(round(float(m.get(k, 0))), 10))) for k, s in (("rain", "Rain/Soft rain.ogg"), ("noise", "white"))]
        except (OSError, ValueError, TypeError, KeyError, AttributeError): old = []
        rows = [[s, v] for s, v in old if v]
    return rows + [["", 5] for _ in range(2 - len(rows))]

def kept():
    """The switch: do they play without music too?"""
    try: return json.load(open(CHOICE)).get("without_music") is True
    except (OSError, ValueError, AttributeError): return False

class Ambience:
    def __init__(self, app):
        self.app = app; self.rows = saved(); self.keep = kept(); self.player = None; self.said = ""; self.watching = 0; self.heard_at = self.preview = -1e9; self.open = None; self.home = self.moved = None
        css = Gtk.CssProvider(); css.load_from_data(CSS); Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), css, Gtk.STYLE_PROVIDER_PRIORITY_USER)
        try: os.makedirs(MINE, exist_ok=True)
        except OSError: pass
        self.box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=3); self.box.add(Gtk.Separator(margin_top=4, margin_bottom=4)); self.box.connect("unmap", lambda *_: self.open is not None and GLib.idle_add(lambda: self.fold() and False)); self.parts = []
        for n in range(2):
            row = Gtk.Box(spacing=8); b = Gtk.Button(name="preset", valign=Gtk.Align.CENTER); b.set_can_focus(False); b.set_size_request(180, -1); b.connect("clicked", lambda _b, n=n: self.unfold(n)); b.set_tooltip_text("Background sound"); face = Gtk.Box(spacing=6); b.add(face)
            s = Gtk.Scale.new_with_range(Gtk.Orientation.HORIZONTAL, 0, 10, 1); s.set_draw_value(False); s.set_can_focus(False); s.connect("change-value", lambda _s, _t, x, n=n: self.set(n, level=max(0, min(round(x), 10))) or True); v = Gtk.Label(name="small", xalign=1, width_chars=3)
            row.pack_start(b, False, False, 0); row.pack_start(s, True, True, 0); row.pack_start(v, False, False, 0); self.box.add(row)
            roll = Gtk.ScrolledWindow(hscrollbar_policy=Gtk.PolicyType.NEVER, name="sounds", margin_top=4, margin_bottom=6, no_show_all=True); self.box.add(roll); self.parts.append((face, s, v, roll))
        row = Gtk.Box(spacing=8, margin_top=3); tip = "On: the sounds go on with no video or song playing, also while this window is hidden"; row.pack_start(Gtk.Label(label="Play without music", name="small2", xalign=0, tooltip_text=tip), True, True, 0)
        s = self.switch = Gtk.Switch(name="keep", active=self.keep, valign=Gtk.Align.CENTER, tooltip_text=tip); s.set_can_focus(False); s.connect("notify::active", lambda *_: self.always(s.get_active())); row.pack_end(s, False, False, 0); self.box.add(row)
        b = self.stop = Gtk.Button(image=art("stop", 18), always_show_image=True, valign=Gtk.Align.CENTER, no_show_all=True, tooltip_text="Stop the background sounds"); b.set_can_focus(False); b.connect("clicked", lambda *_: s.set_active(False)); app.eq.get_parent().pack_end(b, False, False, 0)
        self.show(); self.save(); self.play()
    def always(self, on):
        self.keep = on
        if not on: self.heard_at = self.preview = -1e9                    # nothing playing: stop now, without the wait after a pause
        self.play(); self.save()
    def show(self):
        for (sound, level), (face, s, v, _) in zip(self.rows, self.parts):
            [face.remove(c) for c in face.get_children()]; face.pack_start(art(group_of(sound) if sound else ""), False, False, 0); face.pack_start(Gtk.Label(label=name_of(sound), name="small2", xalign=0, ellipsize=Pango.EllipsizeMode.END, max_width_chars=1), True, True, 0); face.pack_end(art("fold", 14), False, False, 0); face.show_all()
            s.set_value(level); s.set_sensitive(bool(sound)); s.set_opacity(1 if sound else .35); v.set_text((str(level) if level else "off") if sound else "")
    def unfold(self, n):
        if self.open == n: self.fold(); return
        was = self.open; self.open = n; roll = self.parts[n][3]
        if was is None: self.home = self.app.home
        else: self.parts[was][3].hide()
        [roll.remove(c) for c in roll.get_children()]; g = Gtk.Grid(column_homogeneous=True, column_spacing=4, margin_end=8); y = 0
        def item(i, name, x, y, group):
            b = Gtk.Button(name="chosen" if i == self.rows[n][0] else "item"); b.set_can_focus(False); r = Gtk.Box(spacing=6); r.add(art(group)); r.pack_start(Gtk.Label(label=name, name="small2", xalign=0, ellipsize=Pango.EllipsizeMode.END), True, True, 0); b.add(r)
            if len(name) > 20: b.set_tooltip_text(name)
            b.connect("clicked", lambda _b: (self.set(n, i), self.fold())); g.attach(b, x, y, 1, 1)
        item("", "None", 0, y, ""); y += 1
        for group, found in sounds():
            found = [f for f in found if f[0] != self.rows[1 - n][0]]         # not the one the other row already plays
            if not found: continue
            g.attach(Gtk.Label(label=group, name="small", xalign=0, margin_top=4, margin_start=4), 0, y, 2, 1); y += 1
            for k, (i, name) in enumerate(found): item(i, name, k % 2, y + k // 2, group)
            y += -(-len(found) // 2)
        roll.add(g); g.show_all(); roll.set_min_content_height(min(g.get_preferred_height()[1], TALL)); roll.get_vadjustment().set_value(0); roll.show(); self.app.touch(); GLib.timeout_add(80, self.keep_on_screen)
    def keep_on_screen(self):
        if self.open is not None: self.app.onscreen(); self.moved = self.app.home
        return False
    def fold(self):
        if self.open is None: return
        self.parts[self.open][3].hide(); self.open = None
        if self.home and self.moved == self.app.home: self.app.home = self.home       # it had to make room for the list: back to where it was
        self.home = self.moved = None; self.app.shrink()
    def set(self, n, sound=None, level=None):
        r = self.rows[n]
        if sound is not None: r[0] = sound; r[1] = r[1] or 5
        if level is not None: r[1] = level
        self.show(); self.preview = GLib.get_monotonic_time() / 1e6 + LINGER; self.play(); self.save()
    def quiet(self): [r.__setitem__(1, 0) for r in self.rows]; self.show(); self.play(); self.save()       # the Normal button
    def save(self):
        try:
            with open(CHOICE + ".new", "w") as f: json.dump({"sounds": self.rows, "without_music": self.keep}, f)
            os.replace(CHOICE + ".new", CHOICE)
        except OSError: pass
    def wanted(self):
        out = []
        for i, level in self.rows:
            path = i if i in dict(NOISE) or i.startswith("/") else os.path.join(LIBRARY, i)
            if i and level and (group_of(i) == "Noise" or os.path.isfile(path)): out += [f"{2.9 * (level / 10) ** 1.6:.4f}", "level" if i.startswith("/") else "asis", path]
        return "\t".join(out)
    def somebody_plays(self):
        """True while any player (a browser tab, for example) plays something."""
        ask = self.app.ask; path = "/org/mpris/MediaPlayer2"; names = (ask("org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "ListNames") or [[]])[0]
        return any((ask(n, path, "org.freedesktop.DBus.Properties", "Get", GLib.Variant("(ss)", ("org.mpris.MediaPlayer2.Player", "PlaybackStatus"))) or [0])[0] == "Playing" for n in names if n.startswith("org.mpris.MediaPlayer2."))
    def play(self):
        """On while anything plays or the switch is on, or for a moment after a change so you can hear it."""
        now = GLib.get_monotonic_time() / 1e6; line = self.wanted(); want = bool(line)
        if want and self.somebody_plays(): self.heard_at = now
        music = now < self.heard_at + LINGER; self.stop.set_visible(want and self.keep and not music)
        if not (self.keep or music or now < self.preview): line = ""
        if self.player and self.player.poll() is not None: self.player = None; self.said = ""
        try:
            if line and not self.player: self.player = subprocess.Popen([PLAYER], stdin=subprocess.PIPE, text=True, bufsize=1); self.said = ""
            if self.player and line != self.said: self.player.stdin.write(line + "\n"); self.player.stdin.flush(); self.said = line     # it ends by itself after fading to nothing
        except OSError: self.player = None
        if want and not self.watching: self.watching = GLib.timeout_add(1000, self.tick)
    def tick(self):
        if not self.wanted(): self.watching = 0; return False
        self.play(); return True
