#!/usr/bin/env python3
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "scorecard-threshold.json"


def evaluate(result, config):
    problems = []
    score = result.get("score")
    if not isinstance(score, (int, float)):
        return ["scorecard result has no numeric score"]
    if score < config["minimum"]:
        problems.append(f"aggregate score {score} is below {config['minimum']}")
    by_name = {c.get("name"): c.get("score") for c in result.get("checks", [])}
    for name, minimum in config.get("checks", {}).items():
        got = by_name.get(name)
        if got is None:
            problems.append(f"check {name} missing from the result")
        elif got < minimum:
            problems.append(f"check {name} scored {got}, below {minimum}")
    return problems


def main(argv):
    if not argv:
        print("usage: scorecard-gate.py <scorecard.json>")
        return 2
    result = json.loads(Path(argv[0]).read_text(encoding="utf-8"))
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    problems = evaluate(result, config)
    for p in problems:
        print(f"scorecard-gate: {p}")
    if problems:
        return 1
    print(f"scorecard-gate: ok, score {result['score']}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
