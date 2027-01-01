"""Trains the two small language readers and writes src/data/reader.ts.

python training/train.py

Every score is cross-validated by phrase: no wording in a test fold was seen in training, whatever its ink.
"""
import base64, json, pathlib, random, re, unicodedata
import numpy as np, torch
from torch import nn
ROOT = pathlib.Path(__file__).resolve().parent
CLASSES = ['change', 'keep', 'stop', 'pause', 'go', 'problem', 'talk']
CAUTION = [0, 1, 2, 3, 5]
BUCKETS, CHARS, DIM, FILTERS, WIDTHS, LONG = 4096, 256, 12, 48, (3, 5), 96
random.seed(7); np.random.seed(7); torch.manual_seed(7); torch.set_num_threads(4)

def clean(t):
    t = unicodedata.normalize('NFKC', t).lower().replace('’', "'")
    return ' ' + ' '.join(''.join(c if unicodedata.category(c)[0] in 'LMN' or c == "'" else ' ' for c in t).split()) + ' '
def fnv(s):
    h = 2166136261
    for c in s: h = ((h ^ ord(c)) * 16777619) & 0xffffffff
    return h ^ (h >> 15)
def grams(t):
    p = list(clean(t)); return {fnv(''.join(p[i:i + n])) % BUCKETS for n in (1, 2, 3, 4) for i in range(len(p) - n + 1)}
def codes(t):
    c = [1 + fnv(x) % (CHARS - 1) for x in clean(t)][:LONG]; return c + [0] * (LONG - len(c))

rows, lang, inks = [], '', []
for line in (ROOT / 'phrases.txt').read_text('utf-8').splitlines():
    if line.startswith('#') or not line.strip(): continue
    if line.startswith('@'): lang, c = line[1:].split('|'); inks = c.split(','); continue
    k, v = line.split(':', 1)
    for p in v.split(' / '): rows.append((lang, CLASSES.index(k), p.strip(), inks))
bare = lambda t: ''.join(c for c in unicodedata.normalize('NFD', t) if not unicodedata.combining(c) or ord(c) > 0x36f)
def forms(row, train):
    _, _, p, inks = row
    out = [p.replace('{c}', c) for c in (random.sample(inks, min(4, len(inks))) if train else inks[:1])] if '{c}' in p else [p]
    if train:
        out += [bare(x) for x in out if bare(x) != x]
        for x in list(out):
            if len(x) > 7:
                i = random.randrange(1, len(x) - 2)
                out.append(x[:i] + random.choice([x[i + 1:], x[i + 1] + x[i] + x[i + 2:], x[i] + x[i:]]))
    return out
def dense(texts):
    X = np.zeros((len(texts), BUCKETS), np.float32)
    for i, t in enumerate(texts):
        g = list(grams(t)); X[i, g] = 1 / np.sqrt(len(g))
    return torch.tensor(X)
class Cnn(nn.Module):
    def __init__(s):
        super().__init__(); s.e = nn.Embedding(CHARS, DIM, padding_idx=0); s.c = nn.ModuleList(nn.Conv1d(DIM, FILTERS, w) for w in WIDTHS); s.o = nn.Linear(FILTERS * len(WIDTHS), len(CLASSES)); s.d = nn.Dropout(.3)
    def forward(s, x):
        h = s.e(x).transpose(1, 2); return s.o(s.d(torch.cat([torch.relu(c(h)).amax(2) for c in s.c], 1)))
def fit(model, X, y, epochs, lr, decay):
    n = torch.bincount(y, minlength=len(CLASSES)).clamp(min=1).float(); w = 1 / n.sqrt(); calm = torch.tensor([c in (4, 6) for c in range(len(CLASSES))])
    w[calm] *= (w * n)[~calm].sum() / (w * n)[calm].sum(); w = w / w.mean()
    loss = nn.CrossEntropyLoss(weight=w, label_smoothing=.05); opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=decay)
    for _ in range(epochs):
        model.train(); order = torch.randperm(len(y))
        for i in range(0, len(y), 64):
            b = order[i:i + 64]; opt.zero_grad(); loss(model(X[b]), y[b]).backward(); opt.step()
    return model.eval()
def both(train):
    T = [(t, r[1]) for r in train for t in forms(r, True)]; y = torch.tensor([c for _, c in T]); t = [x for x, _ in T]
    return (fit(nn.Linear(BUCKETS, len(CLASSES)), dense(t), y, 30, .01, .02), fit(Cnn(), torch.tensor([codes(x) for x in t]), y, 30, .003, .01))
soft = lambda m, X: torch.softmax(m(X), 1).detach().numpy()
def score(folds):
    P, Q, Y, L = [], [], [], []
    for train, test in folds:
        a, b = both(train); t = [forms(r, False)[0] for r in test]
        P.append(soft(a, dense(t))); Q.append(soft(b, torch.tensor([codes(x) for x in t]))); Y += [r[1] for r in test]; L += [r[0] for r in test]
    return np.vstack(P), np.vstack(Q), np.array(Y), np.array(L)
CALM = [4, 6]
def worry(p): return 1 - p[:, CALM].sum(1)
def report(p, y, cut):
    w = worry(p) >= cut; need = np.isin(y, CAUTION)
    return dict(caught=round(float(w[need].mean()), 3), needless=round(float(w[~need & (y == 6)].mean()), 3), named=round(float((p.argmax(1) == y).mean()), 3))
def cut_for(p, y, recall):
    return float(np.quantile(worry(p)[np.isin(y, CAUTION)], 1 - recall))
idx = list(range(len(rows))); random.shuffle(idx)
P, Q, Y, L = score([([rows[i] for i in idx if i not in set(idx[k::5])], [rows[i] for i in idx[k::5]]) for k in range(5)])
M = (P + Q) / 2
for name, p in (('ngram', P), ('cnn', Q), ('both', M)):
    print(name, {r: (round(cut_for(p, Y, r), 3), report(p, Y, cut_for(p, Y, r))) for r in (.95, .9, .85, .8)}, flush=True)
# The same recall for every reader, so their needless pauses can be compared.
RECALL = .9
cut = round(cut_for(M, Y, RECALL), 3)
res = dict(phrases=len(rows), languages=len(set(L)), cut=cut, ngram=report(P, Y, cut_for(P, Y, RECALL)), cnn=report(Q, Y, cut_for(Q, Y, RECALL)), both=report(M, Y, cut))
need = np.isin(Y, CAUTION); tone = M[:, 5] >= .5
res['tone'] = dict(caught=round(float(tone[need].mean()), 3), needless=round(float(tone[Y == 6].mean()), 3))
res['byLanguage'] = {l: round(float((worry(M) >= cut)[need & (L == l)].mean()), 2) for l in sorted(set(L))}
print(json.dumps(res, indent=1), flush=True)
U = score([([r for r in rows if r[0] not in g], [r for r in rows if r[0] in g]) for g in (['pt', 'th', 'uk'], ['it', 'ms', 'ko'], ['sv', 'bn', 'he'], ['nl', 'ceb', 'ro'])])
res['unseen'] = report((U[0] + U[1]) / 2, U[2], cut); print('unseen languages', res['unseen'], flush=True)

lin, cnn = both(rows)
def pack(t):
    a = t.detach().numpy(); s = float(np.abs(a).max()) / 127 or 1; return dict(s=round(s, 8), d=base64.b64encode(np.round(a / s).astype(np.int8).tobytes()).decode())
model = dict(lin=pack(lin.weight), linBias=[round(float(x), 5) for x in lin.bias], emb=pack(cnn.e.weight), conv=[dict(w=w, k=pack(c.weight), b=[round(float(x), 5) for x in c.bias]) for w, c in zip(WIDTHS, cnn.c)], out=pack(cnn.o.weight), outBias=[round(float(x), 5) for x in cnn.o.bias])
tests = ['palitan ng navy', 'muchas gracias', '換成紅色', 'hindi ito ang order ko', 'انتظر لحظة', 'Danke, sieht toll aus', 'हाँ, छाप दो', 'make it navy please']
probe = [dict(text=t, p=[round(float(x), 3) for x in (soft(lin, dense([t]))[0] + soft(cnn, torch.tensor([codes(t)]))[0]) / 2]) for t in tests]
(ROOT.parent / 'src/data/reader.ts').write_text('// Made by training/train.py. Do not edit by hand.\n/* eslint-disable */\nexport const SCORES = ' + json.dumps(res) + ' as const;\nexport const MODEL = ' + json.dumps(model) + ';\nexport const PROBE = ' + json.dumps(probe, ensure_ascii=False) + ';\n', 'utf-8')
print('saved')
