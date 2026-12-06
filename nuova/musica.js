/* Salmastro - vista MUSICA
 * Le melodie dell'ora (le stesse degli spartiti gregoriani, in GABC) scritte in note moderne,
 * in chiave di violino, per accompagnarle all'organo; ogni melodia si traspone per conto suo.
 * Conversione GABC -> ABC qui sotto; pentagramma disegnato da abcjs (nuova/abcjs-basic-min.js, licenza MIT).
 * Niente viene salvato: cambiando ora la trasposizione torna a 0. */
(function (glob) {
  'use strict';

  // ================================================================ conversione GABC -> note
  var LETTERE = 'abcdefghijklm';
  var NOMI = 'CDEFGABC';
  var SEMI = [0, 2, 4, 5, 7, 9, 11];
  var RE_CHIAVE = /^([cf])(b?)([1-4])$/;

  function puro(t) {
    return String(t).replace(/<[^>]*>/g, '').replace(/&nbsp;| /g, ' ').replace(/&amp;/g, '&');
  }

  // legge il gabc: un elenco di sillabe (con le loro note) e di barre
  function analizza(gabc) {
    var el = [], re = /([^()]*)\(([^)]*)\)/g, m;
    var doIdx = 9, chiaveBem = false;          // do sulla 4a riga se manca la chiave
    var alt = {};                               // alterazioni della parola in corso: grado -> -1 | 0 | 1
    var primo = true;
    while ((m = re.exec(gabc))) {
      var txt = puro(m[1]), mus = m[2].split('|')[0];   // dopo | c'è la notazione neumatica: non serve
      var ch = RE_CHIAVE.exec(mus.trim());
      if (ch) {
        var riga = 1 + 2 * parseInt(ch[3], 10);
        doIdx = ch[1] === 'c' ? riga : riga - 3;
        chiaveBem = ch[2] === 'b';
        alt = {};
        continue;
      }
      var inizio = primo || /^\s/.test(txt);
      if (inizio) alt = {};
      var sil = { t: 's', testo: txt.replace(/\s+/g, ' ').trim(), inizio: inizio, note: [] };
      var dopo = [];                             // barre scritte nello stesso gruppo delle note
      var s = mus, i = 0;
      while (i < s.length) {
        var c = s.charAt(i), lc = c.toLowerCase(), k = LETTERE.indexOf(lc);
        if (k >= 0 && c !== ' ') {
          var grado = k - doIdx;
          var a = s.charAt(i + 1);
          if (a === 'x' || a === 'y' || a === '#') {     // alterazione: vale fino alla fine della parola
            alt[grado] = a === 'x' ? -1 : a === '#' ? 1 : 0;
            i += 2; continue;
          }
          var n = { g: grado, d: 1, ten: false, liq: false, q: false };
          n.a = alt[grado] != null ? alt[grado] : (chiaveBem && ((grado % 7) + 7) % 7 === 6 ? -1 : 0);
          i++;
          while (i < s.length && /[.'_~<>wvVsSoOrR0-9@\-]/.test(s.charAt(i))) {
            var x = s.charAt(i);
            if (x === '.') n.d = 2;
            else if (x === '_') n.ten = true;
            else if (x === '~' || x === '<' || x === '>') n.liq = true;
            else if (x === 'w') n.q = true;
            else if (x === '\'' || /[0-9]/.test(x)) { /* ictus e varianti: niente */ }
            i++;
          }
          if (n.q && sil.note.length) sil.note[sil.note.length - 1].ten = true;   // la nota prima del quilisma si allunga
          sil.note.push(n);
          continue;
        }
        if (c === ':' && s.charAt(i + 1) === ':') { dopo.push('::'); i += 2; continue; }
        if (c === ':' || c === ';' || c === ',' || c === '`') { dopo.push(c === '`' ? ',' : c); i++; continue; }
        i++;
      }
      if (sil.note.length) {
        // la prima parola nel gregoriano è in maiuscolo (CHri-ste): qui basta la maiuscola iniziale
        if (primo) sil.testo = sil.testo.charAt(0) + sil.testo.slice(1).toLowerCase();
        else if (!sil.inizio && el.length && el[el.length - 1].maiu) sil.testo = sil.testo.toLowerCase();
        sil.maiu = primo || (!sil.inizio && el.length && el[el.length - 1].maiu);
        el.push(sil); primo = false;
      }
      else if (sil.testo && /[℣℟]|^[VR]\/?\.$/.test(sil.testo)) el.push({ t: 'pre', testo: sil.testo.replace(/[*†]/g, '').trim() });
      dopo.forEach(function (b) { el.push({ t: 'b', k: b }); alt = {}; });
    }
    return el;
  }

  // nota -> ABC (il do della chiave è il Do5, "c" in ABC) e altezza MIDI
  function nomeAbc(g) {
    var ott = Math.floor(g / 7), gr = ((g % 7) + 7) % 7, nome = NOMI.charAt(gr);
    if (ott >= 0) return nome.toLowerCase() + new Array(ott + 1).join('\'');
    return nome + new Array(-ott).join(',');
  }
  function midi(n) { var ott = Math.floor(n.g / 7), gr = ((n.g % 7) + 7) % 7; return 72 + 12 * ott + SEMI[gr] + n.a; }
  function sillabaAbc(t) {
    return t.replace(/[*†|_]/g, '').replace(/-/g, '').replace(/\s+/g, '~').replace(/^~+|~+$/g, '') || '~';
  }

  // le sillabe diventano "unità": note ABC, sillabe per la riga w:, larghezza stimata
  function unita(el, misure) {
    var u = [], acc = {}, grazia = null, pre = '', respiro = false;
    var NW = misure.nota, CW = misure.car;
    function scriviNota(n, ornamento) {
      var nome = nomeAbc(n.g), sc = acc[nome] != null ? acc[nome] : 0, segno = '';
      if (n.a !== sc) { segno = n.a < 0 ? '_' : n.a > 0 ? '^' : '='; acc[nome] = n.a; }
      if (ornamento) return segno + nome;
      return (n.ten ? '!tenuto!' : '') + segno + nome + (n.d === 2 ? '2' : '');
    }
    function ultimaSillaba() { for (var k = u.length - 1; k >= 0; k--) if (u[k].sil) return u[k]; return null; }
    // una liquescente in fondo alla sillaba diventa una nota piccola davanti alla nota seguente;
    // se dopo viene una barra (o niente) resta una nota vera della sua sillaba
    function scaricaGrazia() {
      if (!grazia) return;
      var ul = ultimaSillaba();
      if (ul) { ul.parti.push(scriviNota(grazia)); ul.nn++; ul.lyr.push('_'); ul.w += NW; }
      grazia = null;
    }
    for (var i = 0; i < el.length; i++) {
      var e = el[i];
      if (e.t === 'pre') { pre += (pre ? ' ' : '') + e.testo; continue; }
      if (e.t === 'b') {
        scaricaGrazia();
        if (e.k === ',') { respiro = true; continue; }   // quarto di barra: respiro, segnato sulla nota seguente
        acc = {};
        u.push({ b: e.k, abc: e.k === ';' ? '|' : e.k === ':' ? '||' : '|]', w: 16 });
        continue;
      }
      var parti = [], vere = 0, n0 = e.note.length;
      for (var j = 0; j < n0; j++) {
        var n = e.note[j];
        if (n.liq && j > 0 && j === n0 - 1) continue;
        if (n.liq && j > 0) { parti.push('{' + scriviNota(n, true) + '}'); continue; }
        if (j === 0 && grazia) { parti.push('{' + scriviNota(grazia, true) + '}'); grazia = null; }
        parti.push(scriviNota(n)); vere++;
      }
      if (n0 > 1 && e.note[n0 - 1].liq) grazia = e.note[n0 - 1];
      var testo = sillabaAbc((pre ? pre + ' ' : '') + e.testo);
      pre = '';
      var lyr = [testo];
      for (var z = 1; z < vere; z++) lyr.push('_');
      var lun = e.note.reduce(function (s, x) { return s + (x.d === 2 ? 1.3 : 1); }, 0);
      u.push({ sil: true, inizio: e.inizio, parti: parti, nn: vere, lyr: lyr, respiro: respiro,
        w: Math.max(lun * NW, testo.replace(/~/g, ' ').length * CW + 10) });
      respiro = false;
    }
    scaricaGrazia();
    // ABC di ogni sillaba, con la legatura se ha più note; trattino tra le sillabe della stessa parola
    var sil = u.filter(function (x) { return x.sil; });
    sil.forEach(function (x, k) {
      var c = (x.respiro ? '!breath!' : '') + x.parti.join('');
      if (x.nn > 1) c = '(' + c + ')';
      x.abc = c;
      if (sil[k + 1] && !sil[k + 1].inizio) x.lyr[0] += '-';
    });
    return u;
  }

  // righe: si va a capo dopo una barra o all'inizio di una parola
  function righe(u, larghezza, primaRiga) {
    var out = [], cur = [], w = primaRiga;
    u.forEach(function (x) {
      cur.push(x); w += x.w;
      if (w <= larghezza || cur.length < 2) return;
      var pos = [], acc = 0, bestBar = -1, best = -1;
      for (var i = 0; i < cur.length; i++) { pos.push(acc); acc += cur[i].w; }
      for (var j = cur.length - 1; j > 0; j--) {
        if (bestBar < 0 && cur[j - 1].b && pos[j] > larghezza * 0.55) bestBar = j;
        if (best < 0 && cur[j].sil && cur[j].inizio) best = j;
      }
      var taglio = bestBar > 0 ? bestBar : best > 0 ? best : cur.length - 1;
      out.push(cur.slice(0, taglio));
      cur = cur.slice(taglio);
      w = 40 + cur.reduce(function (s, y) { return s + y.w; }, 0);
    });
    if (cur.length) out.push(cur);
    // una riga fatta solo di barre si unisce alla precedente
    return out.reduce(function (r, x) {
      if (r.length && !x.some(function (y) { return y.sil; })) r[r.length - 1] = r[r.length - 1].concat(x); else r.push(x);
      return r;
    }, []);
  }

  function abc(gabc, opz) {
    opz = opz || {};
    var el = analizza(gabc);
    var u = unita(el, { nota: opz.nota || 26, car: opz.car || 9 });
    var rr = righe(u, opz.larghezza || 700, 70);
    var testo = 'X:1\nM:none\nL:1/8\nK:C clef=treble\n';
    rr.forEach(function (r) {
      testo += r.map(function (x) { return x.abc; }).join(' ') + '\n' +
        'w: ' + r.filter(function (x) { return x.sil; }).map(function (x) { return x.lyr.join(' '); }).join(' ') + '\n';
    });
    var prima = null;
    for (var i = 0; i < el.length && !prima; i++) if (el[i].t === 's') prima = el[i].note[0];
    return { abc: testo, prima: prima ? midi(prima) : null };
  }

  // ================================================================ nomi delle note
  var NOME_IT = ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
  function nomeNota(m) { return NOME_IT[((m % 12) + 12) % 12]; }

  var API = { abc: abc, analizza: analizza, nomeNota: nomeNota };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  // ================================================================ vista nella pagina
  var doc = glob.document, root = doc.documentElement;
  var $ = function (id) { return doc.getElementById(id); };
  var vista = 'testo';          // non si salva: ogni volta si riparte dal testo
  var pezzi = [];

  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function testo(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }

  var lib = null;
  function caricaAbcjs() {
    if (!lib) lib = new Promise(function (ok, ko) {
      if (glob.ABCJS) { ok(glob.ABCJS); return; }
      var s = doc.createElement('script'); s.src = 'nuova/abcjs-basic-min.js?v=6.7.3';
      s.onload = function () { if (glob.ABCJS) ok(glob.ABCJS); else { lib = null; ko(); } };
      s.onerror = function () { lib = null; ko(); };
      doc.head.appendChild(s);
    });
    return lib;
  }

  var NOMI_TIPO = { ant: 'Antifona', inno: 'Inno', resp: 'Responsorio', pn: 'Pater noster', dia: 'Deus in adiutorium', ben: 'Benedicamus Domino' };

  // le melodie dell'ora, nell'ordine della pagina (solo quelle visibili tra le scelte del cantico o dell'antifona mariana)
  function raccogli(t) {
    var out = [];
    t.querySelectorAll('.greg').forEach(function (g) {
      if (g.closest('.altblk[hidden], .bvmblk[hidden]')) return;
      var tipo = g.getAttribute('data-tipo') || 'ant';
      var sec = g.closest('section'), h2 = sec && sec.querySelector(':scope > h2');
      var dove = h2 ? testo(h2.childNodes[0] || h2) : '';
      if (tipo === 'ant') {
        var blk = g.closest('.gblk'), pn = blk && blk.querySelector('h3.ps .pn');
        if (pn) dove = (dove ? dove + ' · ' : '') + testo(pn);
      }
      var eu = g.nextElementSibling && g.nextElementSibling.matches('.geuw') ? g.nextElementSibling : null;
      var bott = g.querySelectorAll('.gsc button');
      g.querySelectorAll('.gv').forEach(function (v, i) {
        var sp = v.querySelector('.spart'); if (!sp) return;
        var gabc = sp.getAttribute('data-gabc') || '';
        var e = eu && eu.querySelector('.geu[data-i="' + v.dataset.i + '"] .spart');
        if (e) gabc += ' ' + (e.getAttribute('data-gabc') || '').replace(/^\s*\([cf]b?[1-4]\)/, '');
        var sig = v.querySelector('.gsig b');
        out.push({
          tipo: tipo, nome: NOMI_TIPO[tipo] || 'Canto', dove: dove, sigla: sig ? testo(sig) : '',
          alt: bott.length > 1 ? testo(bott[i]).replace(/^oppure\s*/, '') : '', oppure: i > 0,
          gabc: gabc, strofe: Array.prototype.map.call(v.querySelectorAll('.gst'), testo), tr: 0
        });
      });
    });
    return out;
  }
  function incipit(p) {
    var el = analizza(p.gabc), parole = [], w = '';
    for (var i = 0; i < el.length && parole.length < 5; i++) {
      var e = el[i];
      if (e.t !== 's') { if (e.t === 'b' && parole.length >= 2) break; continue; }
      if (e.inizio && w) { parole.push(w); w = ''; }
      w += e.testo.replace(/[*†℣℟]/g, '');
    }
    if (w && parole.length < 5) parole.push(w);
    return parole.join(' ').replace(/\s+/g, ' ').replace(/[\s,.:;!?]+$/, '');
  }

  function interruttore(testa) {
    var vecchio = testa.querySelector('.vista'); if (vecchio) vecchio.remove();
    if (root.classList.contains('no-greg') || !pezzi.length) { imposta('testo'); return; }
    var bar = doc.createElement('div'); bar.className = 'vista';
    var tit = testa.querySelector(':scope > .ora-tit');
    bar.innerHTML = '<div class="seg" role="group" aria-label="Vista"><button type="button" data-v="testo">Testo</button><button type="button" data-v="musica">Musica</button></div>';
    if (tit) { tit.before(bar); bar.prepend(tit); } else testa.prepend(bar);
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-v]'); if (!b) return;
      imposta(b.dataset.v);
      if (vista === 'musica') { var m = $('musica-vista'); if (m && m.getBoundingClientRect().top < 0) glob.scrollTo({ top: 0 }); }
    });
    aggiornaBottoni();
  }
  function aggiornaBottoni() {
    doc.querySelectorAll('.vista button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === vista ? 'true' : 'false'); });
  }
  function imposta(v) {
    vista = v;
    root.classList.toggle('vista-musica', v === 'musica');
    var t = $('testo'), m = contenitore();
    t.hidden = v === 'musica';
    m.hidden = v !== 'musica';
    aggiornaBottoni();
    if (v === 'musica') disegnaTutto();
  }
  var esterno = null;          // pagina di controllo (prova-musica.php): le schede vanno in un altro contenitore
  function contenitore() {
    if (esterno) return esterno;
    var m = $('musica-vista');
    if (!m) {
      m = doc.createElement('main'); m.id = 'musica-vista'; m.className = 'musica-vista'; m.hidden = true; m.setAttribute('lang', 'la');
      $('testo').after(m);
    }
    return m;
  }

  function schede() {
    var m = contenitore();
    if (!pezzi.length) { m.innerHTML = '<p class="stato">Quest’ora non ha melodie latine.</p>'; return; }
    m.innerHTML = '<p class="mus-nota">Melodie dell’Antifonale monastico in chiave di violino. Ogni brano si traspone per conto suo; il do della chiave gregoriana è il Do.</p>' +
      pezzi.map(function (p, i) {
        return '<article class="mus" data-i="' + i + '">' +
          '<header><div class="mus-dove">' + esc(p.dove || p.nome) + '</div>' +
          '<h3>' + (p.oppure ? '<small>oppure</small> ' : '') + esc(p.nome) + (p.sigla ? ' · <b>' + esc(p.sigla) + '</b>' : '') +
          '<span class="mus-inc">' + esc(p.alt || incipit(p)) + '</span></h3></header>' +
          '<div class="mus-ctl" role="group" aria-label="Trasposizione">' +
          '<span class="mus-et">Tono</span>' +
          '<button type="button" class="mus-b" data-d="-1" aria-label="Un semitono più basso">−</button>' +
          '<output class="mus-tr" aria-live="polite">0</output>' +
          '<button type="button" class="mus-b" data-d="1" aria-label="Un semitono più alto">+</button>' +
          '<button type="button" class="mus-zero" hidden>Originale</button>' +
          '<span class="mus-parte"></span></div>' +
          (p.prova ? '<div class="mus-prova">' + esc(p.prova) + '</div><div class="spart" data-gabc="' + esc(p.gabc) + '"></div>' : '') +
          '<div class="mus-pent"></div>' +
          p.strofe.map(function (s) { return '<p class="gst">' + esc(s) + '</p>'; }).join('') +
          '</article>';
      }).join('');
  }
  m_click();
  function m_click() {
    doc.addEventListener('click', function (e) {
      var b = e.target.closest('.mus .mus-b, .mus .mus-zero'); if (!b) return;
      var a = b.closest('.mus'), p = pezzi[+a.dataset.i]; if (!p) return;
      if (b.classList.contains('mus-zero')) p.tr = 0;
      else p.tr = Math.max(-12, Math.min(12, p.tr + parseInt(b.dataset.d, 10)));
      disegna(a, p, true);
    });
  }

  function disegnaTutto() {
    var m = contenitore();
    if (!m.querySelector('.mus') && pezzi.length) schede();
    if (!pezzi.length) { schede(); return; }
    caricaAbcjs().then(function () {
      m.querySelectorAll('.mus').forEach(function (a) { disegna(a, pezzi[+a.dataset.i], false); });
    }).catch(function () {
      m.querySelectorAll('.mus-pent').forEach(function (d) { if (!d.firstChild) d.innerHTML = '<span class="nota">Il pentagramma non si è caricato. Controlla la connessione.</span>'; });
    });
  }

  function disegna(a, p, forza) {
    var d = a.querySelector('.mus-pent');
    var cs = glob.getComputedStyle(d), w = Math.floor(d.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
    var scala = parseFloat(glob.getComputedStyle(root).getPropertyValue('--scala')) || 1;
    var firma = w + '|' + p.tr + '|' + scala;
    if (!w || (!forza && d.dataset.w === firma)) return;
    d.dataset.w = firma;
    // abcjs disegna su una larghezza "virtuale", poi il disegno si adatta alla scheda (sul telefono un po' più piccolo)
    var sc = Math.max(0.7, Math.min(1.15, (w < 520 ? 0.82 : 1) * scala));
    var larg = Math.floor(w / sc) - 12;
    sc = w / (larg + 12);
    var stima = larg - 20 - Math.abs(p.tr) * 3, r;
    a.querySelector('.mus-tr').textContent = p.tr > 0 ? '+' + p.tr : String(p.tr);
    a.querySelector('.mus-zero').hidden = p.tr === 0;
    try {
      // se il testo sotto le note esce dal rigo, si va a capo prima e si ridisegna (al massimo tre volte)
      for (var giro = 0; giro < 3; giro++) {
        r = abc(p.gabc, { larghezza: stima });
        glob.ABCJS.renderAbc(d, r.abc, {
          staffwidth: larg, responsive: 'resize', visualTranspose: p.tr, paddingleft: 0, paddingright: 0, paddingtop: 4, paddingbottom: 4,
          foregroundColor: 'currentColor', add_classes: true,
          format: { vocalfont: 'Literata 14', annotationfont: 'Lato 12' }
        });
        var fuori = sporge(d, sc);
        if (fuori <= 0) break;
        stima = Math.floor(stima * larg / (larg + fuori + 10));
      }
      a.querySelector('.mus-parte').textContent = r.prima != null ? 'parte da ' + nomeNota(r.prima + p.tr) : '';
      var svg = d.querySelector('svg'); if (svg) svg.setAttribute('aria-label', 'Pentagramma: ' + (p.alt || incipit(p)));
    } catch (e) {
      d.innerHTML = '<span class="nota">Questa melodia non si riesce a scrivere in note moderne.</span>';
      if (glob.console) console.warn('musica', e, p.gabc);
    }
  }

  // di quanto il testo o le note escono a destra dallo spazio della scheda (in unità di abcjs)
  function sporge(d, sc) {
    var svg = d.querySelector('svg'); if (!svg) return 0;
    var dx = d.getBoundingClientRect().right, max = -1e9;
    svg.querySelectorAll('.abcjs-lyric, .abcjs-note').forEach(function (e) { max = Math.max(max, e.getBoundingClientRect().right); });
    return (max - dx) / sc;
  }

  var rafLarg = 0;
  glob.addEventListener('resize', function () {
    if (vista !== 'musica' || rafLarg) return;
    rafLarg = glob.requestAnimationFrame(function () { rafLarg = 0; disegnaTutto(); });
  });

  // chiamata da app.js ogni volta che il testo di un'ora è pronto
  function prepara(t, testa) {
    pezzi = raccogli(t);
    var m = contenitore(); m.innerHTML = '';
    interruttore(testa);
    if (vista === 'musica') imposta('musica');
  }
  // si richiama quando cambia l'opzione dell'antifonale o la scala del testo
  function aggiorna() {
    var testa = $('testa-ora');
    if (testa) interruttore(testa);
    if (vista === 'musica') { contenitore().innerHTML = ''; disegnaTutto(); }
  }
  API.prepara = prepara; API.aggiorna = aggiorna;
  // per la pagina di controllo: mostra un elenco di melodie già pronto
  API.mostra = function (el, lista) {
    esterno = el; vista = 'musica';
    pezzi = lista.map(function (p) { return Object.assign({ tipo: 'ant', nome: 'Antifona', dove: '', sigla: '', alt: '', oppure: false, strofe: [], tr: 0 }, p); });
    schede(); disegnaTutto();
  };
  API.ridisegna = function () { if (vista === 'musica') disegnaTutto(); };
  glob.SalmastroMusica = API;
})(typeof window !== 'undefined' ? window : this);
