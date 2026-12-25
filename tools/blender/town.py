"""Builds public/models/town.glb: a small storybook Bohemian town.

    blender.exe --background --factory-startup --python tools/blender/town.py -- [options]

Without options: builds everything and exports. Options (for work on single assets):
    only=house_a,cat   build just these and do not export
    export             export anyway
    verify             only check the exported file: names, pivots, budgets, openings
    check              list faces that are seen from behind
    review             contact sheets in .captures/models/town-<name>.png
    look=30,10,3,0,-6,8;...   close-ups: yaw, pitch, zoom, target x, y, z
"""

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import CAPTURES, MODELS, export, reset  # noqa: E402
import town_castle  # noqa: E402
import town_houses  # noqa: E402
import town_ironwork  # noqa: E402
import town_landmarks  # noqa: E402
import town_market  # noqa: E402

BUILDERS = {f.__name__: f for f in (*town_houses.HOUSES, *town_landmarks.LANDMARKS, town_castle.castle, *town_ironwork.IRONWORK, *town_market.MARKET)}


def publish(objs):
    """Exports next to the captures first, then moves the finished file into place."""
    os.makedirs(CAPTURES, exist_ok=True)
    draft = export(os.path.join(CAPTURES, "town.draft.glb"), objs)
    final = os.path.join(MODELS, "town.glb")
    os.makedirs(MODELS, exist_ok=True)
    os.replace(draft, final)
    print("PUBLISHED", final)


def main(args):
    options = dict(a.split("=", 1) if "=" in a else (a, True) for a in args)
    if "verify" in options:
        import town_check

        return town_check.verify(os.path.join(MODELS, "town.glb"))
    only = options["only"].split(",") if "only" in options else list(BUILDERS)
    reset()
    made = {}
    for name in only:
        start = time.time()
        made[name] = BUILDERS[name]()
        print(f"BUILT {name} in {time.time() - start:.1f} s")
    if "export" in options or "only" not in options:
        publish(list(made.values()))
    if "check" in options:
        import town_check

        for obj in made.values():
            town_check.back_faces(obj)
            town_check.openings(obj)
    if "review" in options:
        import town_preview

        for name, obj in made.items():
            town_preview.review(name, [obj])
    if "look" in options:
        import town_preview

        for name, obj in made.items():
            town_preview.look(name, [obj], options["look"])


if __name__ == "__main__":
    main(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
