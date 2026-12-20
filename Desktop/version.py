"""Keep the editor badge, browser cache keys and Windows source version in sync."""
import argparse
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("action", choices=["check", "major", "minor", "patch"], default="check", nargs="?")
action = parser.parse_args().action
fields = [
    ("Desktop/poi_desktop.py", r'(?m)^VERSION = "([^"]+)"'),
    ("Desktop/README.txt", r"^Baron's POI Creator - Under the Sand Edition ([0-9.]+)"),
    ("index.html", r'class="app-version"[^>]*>v([^<]+)</span>'),
    ("index.html", r'web/app\.js\?rev=([^"]+)'),
    ("index.html", r'href="style\.css\?rev=([^"]+)'),
    ("web/app.js", r'"\?rev=([^"]+)"'),
]
files = {name: (root / name).read_bytes().decode() for name, _ in fields}
for name, pattern in fields:
    found = re.findall(pattern, files[name])
    if len(found) != 1:
        parser.error(f"Expected one version field in {name} matching {pattern}")
    if name == fields[0][0]:
        current = found[0]
        if not re.fullmatch(r'(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}', current):
            parser.error("Expected major.minor.patch")
    elif found[0] != current:
        parser.error(f"{name} has {found[0]}, expected {current}")

if action != "check":
    parts = list(map(int, current.split(".")))
    index = ["major", "minor", "patch"].index(action)
    parts[index] += 1
    parts[index+1:] = [0] * (2-index)
    current = ".".join(map(str, parts))
    for name, pattern in fields:
        start, end = re.search(pattern, files[name]).span(1)
        files[name] = files[name][:start] + current + files[name][end:]
    for name, content in files.items():
        (root / name).write_bytes(content.encode())
print("Baron's POI Creator - Under the Sand Edition v" + current)
