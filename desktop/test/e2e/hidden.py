#!/usr/bin/python3
"""hidden.py W H cmd...: run cmd inside Xephyr whose parent window is never mapped, with metacity and a private D-Bus."""
import ctypes, os, shutil, subprocess, sys, tempfile, time, signal
W, H = int(sys.argv[1]), int(sys.argv[2]); cmd = sys.argv[3:]
x = ctypes.CDLL("libX11.so.6"); x.XOpenDisplay.restype = ctypes.c_void_p; x.XDefaultRootWindow.restype = ctypes.c_ulong; x.XCreateSimpleWindow.restype = ctypes.c_ulong
d = ctypes.c_void_p(x.XOpenDisplay(None)); w = x.XCreateSimpleWindow(d, ctypes.c_ulong(x.XDefaultRootWindow(d)), 0, 0, W, H, 0, ctypes.c_ulong(0), ctypes.c_ulong(0)); x.XSync(d, 0)
n = next(i for i in range(60, 99) if not os.path.exists(f"/tmp/.X11-unix/X{i}"))
s = subprocess.Popen(["Xephyr", f":{n}", "-parent", str(w), "-screen", f"{W}x{H}", "-nolisten", "tcp", "-noreset"], stderr=subprocess.DEVNULL)
for _ in range(50):
    if os.path.exists(f"/tmp/.X11-unix/X{n}"): break
    time.sleep(.1)
env = {**os.environ, "DISPLAY": f":{n}", "GDK_BACKEND": "x11", "XDG_SESSION_TYPE": "x11", "GVFS_DISABLE_FUSE": "1", "GIO_USE_VFS": "local", "NO_AT_BRIDGE": "1", "GTK_A11Y": "none"}; env.pop("XAUTHORITY", None); env.pop("WAYLAND_DISPLAY", None)
# its own runtime folder: the portals this bus starts would otherwise unmount the desktop's /run/user/UID/doc
real = os.environ.get("XDG_RUNTIME_DIR", f"/run/user/{os.getuid()}"); own = tempfile.mkdtemp(prefix="hidden-", dir=real)
env["XDG_RUNTIME_DIR"] = own; env.setdefault("PULSE_SERVER", f"unix:{real}/pulse/native"); env.setdefault("PIPEWIRE_RUNTIME_DIR", real)
p = subprocess.Popen(["nice", "-n", "19", "dbus-run-session", "--", "sh", "-c", 'metacity 2>/dev/null & m=$!; sleep 1; "$@"; r=$?; kill $m; exit $r', "sh", *cmd], env=env, start_new_session=True)
def stop(*_):
    try: os.killpg(p.pid, signal.SIGTERM)
    except OSError: pass
signal.signal(signal.SIGTERM, stop); signal.signal(signal.SIGINT, stop)
try: r = p.wait()
finally:
    stop(); s.terminate(); s.wait()
    if os.path.ismount(own + "/doc"): time.sleep(.5); subprocess.run(["fusermount3", "-uz", own + "/doc"], stderr=subprocess.DEVNULL)
    if not os.path.ismount(own + "/doc"): shutil.rmtree(own, ignore_errors=True)
sys.exit(r)
