"""Summarize held-out predictions with the same cutoffs and image checks as the local UI."""
import json
from pathlib import Path
from collections import Counter
import sys

predictions, howard_rejections, ccsn_rejections = [json.loads(Path(p).read_text()) for p in sys.argv[1:4]]
baseline = dict(json.loads(line) for line in Path(sys.argv[4]).read_text().splitlines()) if len(sys.argv)>4 else {}
for prefix, bad in (("test/", howard_rejections), ("ccsn/", ccsn_rejections)):
    items = []
    for file, (answer, scores) in predictions.items():
        if not file.startswith(prefix) or answer == "Contrail":
            continue
        key = file[len(prefix):]
        best, runner, *_ = sorted(scores, key=scores.get, reverse=True)
        allowed = key not in bad and best != "Contrail"
        outcome = allowed and scores[best] >= .45 and scores[best]-scores[runner] >= .15
        items.append((answer, best, runner, outcome, outcome and scores[best]>=.8, baseline.get(key)))
    print(prefix, len(items))
    for label in ["All"] + sorted(set(r[0] for r in items)):
        chosen = [r for r in items if r[0]==label or label=="All"]
        hits = lambda index: sum(r[0]==r[index] for r in chosen)
        def report(i):
            accepted = [r for r in items if r[i] and (r[1]==label or label=="All")]
            tp = sum(r[1]==r[0] for r in accepted)
            return f"{tp}/{len(accepted)}"
        print(label,len(chosen),"top1",hits(1),"top2",hits(1)+hits(2),"UI",report(3),"strong",report(4),"old-correct",hits(5))
    if prefix=="test/" and baseline:
        print("legacy decisions",Counter(r[5] for r in items))
