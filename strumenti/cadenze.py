#!/usr/bin/env python3
"""Salmastro: da quale sillaba del secondo emistichio parte la finale del tono (Euouae).

Genera nuova/cadenze.json, letto da nuova/app.js per colorare la finale dei salmi italiani
secondo il tono dell'antifona latina. I testi dei salmi non vengono toccati.

- Regole dei toni: Antifonale monastico (Praglia 1988), "Toni dei salmi" pp. 5-9.
- Accenti delle parole: accento grafico, poi strumenti/cadenze-accenti.txt (correzioni a mano),
  poi il dizionario di pronuncia espeak-ng (apt-get install espeak-ng).
- Sillabe: regole ortografiche italiane; sinalefe tra parole (vocale finale + vocale iniziale).

Uso (dalla cartella del sito):  python3 strumenti/cadenze.py
"""
import re, json, subprocess, sys, os, glob

V = 'aeiouàèéìíòóùúAEIOUÀÈÉÌÒÙ'
ACC = 'àèéìíòóùú'
# monosillabi atoni (articoli, preposizioni, congiunzioni, pronomi clitici)
ATONI = set('il lo la i gli le l un uno una d di a da in con su per tra fra e ed o od ma se che ne ci vi mi ti si non col nel nei nella nelle nello negli al ai alla alle allo agli dal dai dalla dalle dallo dagli del dei della delle dello degli sul sui sulla sulle sullo sugli coi né ad li ce ve'.split())

# Toni dei salmi dell'Antifonale monastico (pp. 5-9): accenti e sillabe di preparazione della finale.
# chiave = famiglia della sigla; valore = (accenti, preparatorie)
TONI = {'I': (1, 2), 'II': (1, 1), 'III': (2, 0), 'IV': (1, 3), 'II*': (1, 3), 'D': (1, 3),
        'IV*': (1, 2), 'V': (2, 0), 'VI': (1, 2), 'VII': (2, 0), 'VIII': (1, 2), 'per.': (1, 1), 'E': (1, 2)}

# Toni dei cantici evangelici (Magnificat, Benedictus), pp. 10-12: I e VI, II IV V VIII con un accento
# e tre preparatorie, III e VII con due accenti. Gli altri toni come nei salmi.
TONI_CANTICI = dict(TONI, **{'I': (1, 3), 'VI': (1, 3), 'II': (1, 3), 'IV': (1, 3), 'V': (1, 3), 'VIII': (1, 3),
                             'III': (2, 0), 'VII': (2, 0)})

def tono(sigla):
    return TONI.get(sigla.split()[0])

_cache = {}
def espeak(words):
    todo = [w for w in words if w not in _cache]
    if todo:
        out = subprocess.run(['espeak-ng', '-v', 'it', '-q', '-x'], input='.\n'.join(todo) + '.',
                             capture_output=True, text=True).stdout.split('\n')
        out = [o.strip() for o in out if o.strip()]
        assert len(out) == len(todo), (len(out), len(todo))
        for w, o in zip(todo, out): _cache[w] = o
    return [_cache[w] for w in words]

def dopo_accento(ph):
    """numero di sillabe dopo quella accentata, dalla trascrizione di espeak"""
    if "'" not in ph: return None
    return nuclei_espeak("'" + ph[ph.rindex("'") + 1:]) - 1

def nuclei_espeak(ph):
    """numero di sillabe della parola secondo espeak (vocale accentata sempre nucleo, i/u atone vicino a vocale = semivocali)"""
    s = ph.replace('@-*', '').replace('@-', '').replace(':', '').replace(';', '').replace(',', '')
    n = 0; st = False; grp = []
    def chiudi(g):
        if not g: return 0
        if len(g) == 1: return 1
        return sum(1 for c, x in g if x or c not in 'iuIU') or 1
    for ch in s + '#':
        if ch == "'": st = True; continue
        if ch in 'aeiouEOAIU':
            grp.append((ch, st)); st = False
        else:
            n += chiudi(grp); grp = []
    return n

def sillabe(w, n_target=None):
    sy = _sillabe(w)
    if n_target and n_target > len(sy):
        # iati non visti dall'ortografia (pa-u-ra, a-iu-to, Ma-ri-a, mi-o): spezza i gruppi vocalici da destra
        for _ in range(n_target - len(sy)):
            for k in range(len(sy) - 1, -1, -1):
                m = re.search('[' + V + ']{2,}', sy[k])
                if m:
                    a = m.start() + 1
                    # 'ci','gi','sci','qu','gu' + vocale non fanno iato
                    if re.match(r'(sc|c|g)i[aeou]|[qg]u', sy[k][max(0, m.start()-2):].lower()) and sy[k][m.start()].lower() in 'iu' and m.start() > 0 and sy[k][m.start()-1].lower() in 'cgq':
                        continue
                    sy[k:k + 1] = [sy[k][:a], sy[k][a:]]
                    break
    return sy

def _sillabe(w):
    """divide una parola in sillabe (regole ortografiche italiane, approssimate)"""
    lw = w.lower()
    # nuclei vocalici: i/u semivocali tra consonante e vocale; 'ci','gi','sci','qu','gu' grafici
    sp = []  # (inizio, fine) dei nuclei
    i = 0
    while i < len(lw):
        if lw[i] in V.lower():
            j = i
            while j < len(lw) and lw[j] in V.lower(): j += 1
            g = lw[i:j]
            # spezza le vocali forti adiacenti (iato): a e o + a e o
            parts = []
            st = i
            for k in range(i + 1, j):
                a, b = lw[k - 1], lw[k]
                forte = 'aeoàèéòó'
                if (a in forte and b in forte) or (a in ACC and b in V.lower()) or (b in 'ìíùú' and a in V.lower()) \
                   or (a in 'iu' and b in forte and k - 1 > i):
                    parts.append((st, k)); st = k
            parts.append((st, j))
            sp += parts
            i = j
        else:
            i += 1
    if not sp: return [w]
    cuts = [0]
    for (a1, b1), (a2, b2) in zip(sp, sp[1:]):
        if b1 == a2: cuts.append(a2); continue
        cons = lw[b1:a2]
        if len(cons) == 1: c = b1
        elif cons[0] == cons[1]: c = b1 + 1
        elif cons[0] == 's': c = b1
        elif cons in ('ch', 'gh', 'gn', 'gl', 'sc', 'qu', 'gu') or (len(cons) == 2 and cons[0] in 'bcdfgptv' and cons[1] in 'lr'): c = b1
        elif cons[:3] in ('sch', 'scr', 'str', 'spr', 'spl', 'sgr'): c = b1
        elif len(cons) >= 3 and cons[1:] in ('ch', 'gh', 'gn', 'gl', 'qu') or (len(cons) == 3 and cons[1] in 'bcdfgptv' and cons[2] in 'lr') or (len(cons) >= 3 and cons[1] == 's'): c = b1 + 1
        else: c = b1 + 1
        # 'ci','gi','sci' + vocale: la i è grafica, appartiene alla sillaba successiva (già gestito dai nuclei)
        cuts.append(c)
    cuts.append(len(w))
    sy = [w[a:b] for a, b in zip(cuts, cuts[1:])]
    # unisci le sillabe senza vocale (non dovrebbe accadere)
    return sy

def grafico_iu(sy):
    """'cie', 'gia', 'scio', 'qua', 'gua': la i/u non fa sillaba -> già dentro i nuclei se attaccata a vocale"""
    return sy

ECCEZIONI = {}
def carica_eccezioni(path):
    if not os.path.exists(path): return
    for r in open(path, encoding='utf-8'):
        r = r.split('#')[0].strip()
        if r: ECCEZIONI[r.lower().translate(str.maketrans('àèéìíòóùú', 'aeeiioouu'))] = r

def analizza_parola(w):
    clean = re.sub(r"[^\w'’àèéìíòóùú]", '', w)
    core = re.sub(r"^.*['’]", '', clean)  # dopo l'apostrofo (d'Israele -> Israele)
    lw = core.lower()
    ph = espeak([lw])[0] if lw and lw not in ATONI else ''
    sy = sillabe(core, nuclei_espeak(ph) if ph and lw[-1] not in ACC else None) if core else []
    if not sy: return sy, None, 'vuota'
    if len(sy) == 1:
        if lw in ATONI: return sy, None, 'atono'
        return sy, 0, 'mono'
    if lw[-1] in ACC: return sy, len(sy) - 1, 'grafico'
    if lw in ECCEZIONI:
        e = ECCEZIONI[lw]
        m = re.search('[' + ACC + ']', e)
        if m:
            # sillaba che contiene la lettera accentata
            pos, n = m.start(), 0
            for k, x in enumerate(sy):
                if n <= pos < n + len(x): return sy, k, 'eccezione'
                n += len(x)
    k = dopo_accento(espeak([lw])[0])
    if k is None: return sy, len(sy) - 2, 'default'
    acc = len(sy) - 1 - k
    if acc < 0 or acc >= len(sy): return sy, len(sy) - 2, 'conflitto'
    return sy, acc, 'espeak' if k == 1 else 'espeak-sdr' if k >= 2 else 'espeak-tr'

def analizza_riga(testo, sinalefe=True):
    """restituisce la lista di sillabe [(parola_idx, testo, accentata)] della riga"""
    toks = [(m.start(), m.group(0)) for m in re.finditer(r"\S+", testo)]
    out = []
    for wi, (pos, t) in enumerate(toks):
        if not re.search('[' + V + ']', t): continue
        # prefisso con apostrofo (l', d', dell') -> sillaba unita alla parola
        sy, acc, fonte = analizza_parola(t)
        pre = ''
        m = re.match(r"^(.*?)(\w*['’])(?=\w)", t)
        lead = re.match(r"^[^\w]*", t).group(0)
        body = t[len(lead):]
        if "'" in body or '’' in body:
            p = re.split(r"['’]", body, maxsplit=1)
            pre = p[0] + body[len(p[0])]
        # ricostruisci le sillabe sul testo originale
        parts = []
        rest = t
        for k, s in enumerate(sy):
            idx = rest.lower().find(s.lower())
            if k == 0: s2 = rest[:idx + len(s)]
            else: s2 = rest[:idx + len(s)]
            parts.append(s2); rest = rest[idx + len(s):]
        if parts: parts[-1] += rest
        o = pos
        for k, s in enumerate(parts):
            out.append({'o': o, 'w0': wi, 'w': wi, 't': s, 'acc': k == acc, 'fonte': fonte, 'atono': acc is None}); o += len(s)
    # sinalefe: parola che finisce in vocale + parola che inizia per vocale (o h) -> una sillaba
    if sinalefe:
        merged = []
        for s in out:
            if merged and s['w'] != merged[-1]['w'] and re.search('[' + V + r'][^\w]*$', merged[-1]['t']) \
               and re.match(r'^[^\w]*h?[' + V + ']', s['t'], re.I) and not (merged[-1]['acc'] and s['acc']) \
               and not re.search(r'[.;:!?»]\s*$', merged[-1]['t']):
                prev = merged[-1]
                merged[-1] = {'o': prev['o'], 'w0': prev['w0'], 'w': s['w'], 't': prev['t'] + ' ' + s['t'], 'acc': prev['acc'] or s['acc'],
                              'fonte': s['fonte'], 'atono': False, 'unite': True}
                continue
            merged.append(dict(s))
        out = merged
    return out

def cadenza(syl, sigla):
    """indice della prima sillaba della finale e indici degli accenti"""
    tn = tono(sigla)
    if not tn: return None
    nacc, prep = tn
    accs = [i for i, s in enumerate(syl) if s['acc']]
    if not accs: return None
    a1 = accs[-1]
    acc_idx = [a1]
    if nacc == 2:
        # accento precedente: almeno una sillaba prima; se la parola è lunga, accento secondario due sillabe prima
        prev = [i for i in accs[:-1] if i <= a1 - 2]
        cand = a1 - 2
        same_word = cand >= 0 and syl[cand]['w'] == syl[a1]['w']
        if same_word: a0 = cand
        elif prev: a0 = prev[-1]
        else: a0 = max(cand, 0)
        acc_idx.insert(0, a0)
    start = max(acc_idx[0] - prep, 0)
    return start, acc_idx

def html(syl, start, accs):
    h = ''
    for i, s in enumerate(syl):
        sep = ' ' if i and syl[i - 1]['w'] != s['w0'] else ''
        t = s['t'].replace('<', '&lt;')
        cls = []
        if i >= start: cls.append('fin')
        if i in accs: cls.append('acc')
        h += sep + (f'<span class="{" ".join(cls)}">{t}</span>' if cls else t)
    return h

# combinazioni (accenti, preparatorie) dei toni, nell'ordine usato in nuova/cadenze.json
COMBO = [(1, 1), (1, 2), (1, 3), (2, 0)]
CODA = 12   # sillabe finali conservate per riga

def righe_sito(base):
    """tutte le righe del secondo emistichio ('2') dei salmi e dei cantici"""
    out = []
    files = sorted(glob.glob(os.path.join(base, 'salmi', '*.php'))) + [os.path.join(base, 'classi', f) for f in ('cantico.php', 'salmo.php')]
    for f in files:
        t = open(f, encoding='utf-8').read()
        for m in re.finditer(r"array\('[^']*',\s*'2',\s*(\"(?:[^\"\\]|\\.)*\"|'(?:[^'\\]|\\.)*')\)", t):
            x = m.group(1)[1:-1].replace("\\'", "'").replace('\\"', '"')
            out.append(' '.join(x.split()))
    return out

def voce(testo):
    syl = analizza_riga(testo)
    if not any(x['acc'] for x in syl): return None
    t0 = max(len(syl) - CODA, 0)
    b = [x['o'] for x in syl[t0:]]
    v = [b]
    for nacc, prep in COMBO:
        r = cadenza_n(syl, nacc, prep)
        if not r: v.append([]); continue
        st, accs = r
        # inizio delle sei sillabe dell'Euouae: 4 prima dell'accento (E-u-o-u-A-e), 2 prima del primo accento (E-u-O-u-A-e)
        e6 = max(accs[0] - (4 if nacc == 1 else 2), t0)
        v.append([max(st, t0) - t0] + [a - t0 for a in accs if a >= t0] + [min(e6, st) - t0])
    return v

def cadenza_n(syl, nacc, prep):
    tn = TONI
    k = next(f for f, x in TONI.items() if x == (nacc, prep))
    return cadenza(syl, k)

if __name__ == '__main__':
    base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    carica_eccezioni(os.path.join(base, 'strumenti', 'cadenze-accenti.txt'))
    righe = sorted(set(righe_sito(base)))
    # una sola chiamata a espeak per tutte le parole finali
    words = set()
    for s in righe:
        for t in re.findall(r"\S+", s)[-6:]:
            c = re.sub(r"[^\w'’àèéìíòóùú]", '', t); c = re.sub(r"^.*['’]", '', c).lower()
            if c and c not in ATONI and c[-1] not in ACC: words.add(c)
    espeak(sorted(words))
    dati = {}
    for s in righe:
        v = voce(s)
        if v: dati[s] = v
    dest = os.path.join(base, 'nuova', 'cadenze.json')
    with open(dest, 'w', encoding='utf-8') as f:
        f.write('{"toni":' + json.dumps({k: COMBO.index(v) for k, v in TONI.items()}, ensure_ascii=False) + ',\n')
        f.write('"cantici":' + json.dumps({k: COMBO.index(v) for k, v in TONI_CANTICI.items()}, ensure_ascii=False) + ',\n"righe":{\n')
        f.write(',\n'.join(json.dumps(k, ensure_ascii=False) + ':' + json.dumps(v, separators=(',', ':')) for k, v in dati.items()))
        f.write('\n}}\n')
    if '-v' in sys.argv:
        # elenco delle parole finali con l'accento trovato, per il controllo a mano
        for w in sorted(words):
            sy, acc, fonte = analizza_parola(w)
            if acc is not None and acc != len(sy) - 2:
                print(w, '-'.join(x.upper() if i == acc else x for i, x in enumerate(sy)), fonte)
    print(len(dati), 'righe ->', dest, file=sys.stderr)
