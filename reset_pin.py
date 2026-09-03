"""
PIN Recovery Tool
==================
Run this directly on the machine the app is installed on if you get locked
out of a PIN-protected action (or the app itself) and don't remember the PIN.

This does NOT go through the web app or its API -- it edits
user_preferences.json directly. That's intentional: it only works for
someone who already has file access to the installation folder, which is
the same trust boundary the app already relies on (it's a single-user
desktop app bound to 127.0.0.1). Being able to reset your own PIN in that
scenario is a feature, not a bypass.

Usage:
    python reset_pin.py                 -> clears the PIN for "Admin"
    python reset_pin.py "Encoder Name"  -> clears the PIN for a specific encoder
    python reset_pin.py --list          -> lists all encoders and their names

After running this, the encoder's PIN is cleared (no PIN required) and the
app is force-unlocked. Open the app, go to Settings, and set a new PIN for
that encoder right away -- an empty PIN means anyone can act as that
encoder until you do.
"""
import json
import os
import sys

PREFS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "user_preferences.json")


def load_prefs() -> dict:
    if not os.path.exists(PREFS_PATH):
        print(f"No preferences file found at {PREFS_PATH}.")
        print("Nothing to reset -- the app will run with no PIN protection until one is set.")
        sys.exit(0)
    with open(PREFS_PATH, "r") as f:
        return json.load(f)


def save_prefs(prefs: dict):
    with open(PREFS_PATH, "w") as f:
        json.dump(prefs, f, indent=2)


def list_encoders(prefs: dict):
    encoders = prefs.get("encoders", [])
    if not encoders:
        print("No encoders are configured.")
        return
    print("Configured encoders:")
    for e in encoders:
        has_pin = "PIN set" if e.get("pin_hash") else "no PIN"
        print(f"  - {e.get('name')} ({e.get('role', 'Unknown role')}) -- {has_pin}")


def reset_pin(prefs: dict, name: str):
    encoders = prefs.get("encoders", [])
    encoder = next((e for e in encoders if isinstance(e, dict) and e.get("name") == name), None)

    if not encoder:
        print(f'No encoder named "{name}" was found.')
        list_encoders(prefs)
        sys.exit(1)

    encoder["pin_hash"] = ""
    prefs["is_locked"] = False
    save_prefs(prefs)

    print(f'PIN cleared for "{name}".')
    print("The app is also unlocked. Open it, go to Settings, and set a new PIN")
    print(f'for "{name}" right away.')


def main():
    args = sys.argv[1:]
    prefs = load_prefs()

    if args and args[0] in ("--list", "-l"):
        list_encoders(prefs)
        return

    name = args[0] if args else "Admin"
    reset_pin(prefs, name)


if __name__ == "__main__":
    main()
