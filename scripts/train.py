"""Train the IdentCloud classifier. Input rows must come from embed.mjs."""
import argparse
import base64
import json
from pathlib import Path
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import normalize

ROOT = Path(__file__).resolve().parents[1]
LABELS = dict(Ac="Altocumulus", As="Altostratus", Cc="Cirrocumulus",
              Cs="Cirrostratus", Ci="Cirrus", Ct="Contrail", Cb="Cumulonimbus",
              Cu="Cumulus", Ns="Nimbostratus", Sc="Stratocumulus", St="Stratus")
parser = argparse.ArgumentParser()
parser.add_argument("howard", type=Path)
parser.add_argument("ccsn", type=Path)
parser.add_argument("--out", type=Path, default=ROOT / "models" / "head.json")
parser.add_argument("--report", type=Path, default=Path("predictions.json"))
args = parser.parse_args()
skip = json.loads((ROOT / "scripts" / "exclude.json").read_text())
features, names, labels, hashes = [], [], [], []
for file, expected in [(args.howard, 1419), (args.ccsn, 2543)]:
    rows = sorted(json.loads(line) for line in file.read_text().splitlines() if line)
    if len(set(row[0] for row in rows)) != expected or len(rows) != expected:
        raise ValueError("Incomplete or duplicated input rows in " + str(file))
    for name, digest, _, mean in rows:
        source = name.split('/')[0] if file == args.howard else "ccsn"
        if name in skip[source]:
            continue
        label = name.split('/')[-2].replace("Cirroculumulus", "Cirrocumulus")
        label = LABELS.get(label, label)
        if label not in LABELS.values():
            raise ValueError(label)
        labels.append(label)
        hashes.append(digest)
        names.append(("ccsn/" if source == "ccsn" else "") + name)
        features.append(np.frombuffer(base64.b64decode(mean), dtype="<f4"))
X = np.asarray(features, dtype=np.float64)
y = np.asarray(labels)
if X.shape[1] != 768 or not np.all(np.isfinite(X)):
    raise ValueError("Unexpected shape or corrupt input")
ids = lambda group: np.array([i for i,n in enumerate(names) if n.startswith(group+"/")])
cc = ids('ccsn')
cc_train, cc_test = train_test_split(cc, test_size=0.2, random_state=2026, stratify=y[cc])
test = np.r_[ids('test'), cc_test]
train = np.r_[ids('train'), cc_train]
# Exact same pixel arrays must not cross the split.
seen = set(np.array(hashes)[test])
train = np.array([i for i in train if hashes[i] not in seen])
mean = X[train].mean(axis=0)
# Independent live-camera gate. No test examples enter its threshold.
similarity = normalize(X) @ normalize(mean[None, :])[0]
cutoff = np.percentile(similarity[train], 2.5)
print('live similarity cutoff', float(cutoff), 'held out by similarity alone',
      int((similarity[test] < cutoff).sum()), 'of', len(test))
V = normalize(X - mean)
classifier = LogisticRegression(alpha=0.1, max_iter=1000, class_weight="balanced")
classifier.fit(V[train], y[train])
weights = dict(labels=classifier.classes_.tolist(), center=mean.tolist(),
               weight=classifier.coef_.tolist(), bias=classifier.intercept_.tolist())
args.out.write_text(json.dumps(weights, separators=(',', ':')))
print('train', len(train), 'test', len(test), 'per label', dict(zip(*np.unique(y[train],return_counts=True))))
report = {}
for source, idx in [("Howard", ids("test")), ("CCSN", cc_test)]:
    scores = classifier.predict_proba(V[idx])
    pred = classifier.classes_[scores.argmax(axis=1)]
    correct = pred == y[idx]
    print(source, 'top-1', correct.sum(), '/', len(idx))
    for threshold in (0.45, 0.8):
        select = scores.max(axis=1) >= threshold
        print('threshold', threshold, 'correct', correct[select].sum(), 'answered', select.sum())
    for i, row in zip(idx, scores):
        report[names[i]] = [str(y[i]), dict(zip(classifier.classes_,row.tolist()))]
args.report.write_text(json.dumps(report, indent=1))
