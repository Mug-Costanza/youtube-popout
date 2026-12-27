#!/usr/bin/python3
"""Makes the icon files from ../icons/music-overlay.svg. Only needed after changing the drawing; the results are committed."""
import os, struct, gi
gi.require_version("GdkPixbuf", "2.0")
from gi.repository import GdkPixbuf
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
def png(size): return bytes(GdkPixbuf.Pixbuf.new_from_file_at_size("../icons/music-overlay.svg", size, size).save_to_bufferv("png", [], [])[1])
def write(name, data):
    os.makedirs(os.path.dirname(name), exist_ok=True)
    with open(name, "wb") as f: f.write(data)
write("assets/icon.png", png(256))
sizes = (16, 24, 32, 48, 64, 128, 256); images = [png(s) for s in sizes]; at = 6 + 16 * len(sizes); head = struct.pack("<HHH", 0, 1, len(sizes))
for s, i in zip(sizes, images): head += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(i), at); at += len(i)
write("build/icon.ico", head + b"".join(images))
