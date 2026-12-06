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
  var NOME_B = ['Do', 'Re♭', 'Re', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
  var NOME_D = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
  // con i diesis in chiave la nota si chiama col diesis, come sul pentagramma
  function nomeNota(m, diesis) { return (diesis ? NOME_D : NOME_B)[((m % 12) + 12) % 12]; }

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
          gabc: gabc, strofe: Array.prototype.map.call(v.querySelectorAll('.gst'), testo), tr: 0, vel: 100, rip: false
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
    if (v !== 'musica') ferma();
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
    m.innerHTML = '<div class="mus-barra"><p class="mus-nota">Melodie dell’Antifonale monastico in chiave di violino. Ogni brano si traspone per conto suo; il do della chiave gregoriana è il Do.</p>' +
      '<button type="button" class="mus-stampa" data-az="stampa">' + ICONA_STAMPA + 'Stampa / PDF</button></div>' +
      intestazioneStampa() +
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
          '<div class="mus-ctl mus-play" role="group" aria-label="Ascolto">' +
          '<button type="button" class="mus-suona" data-az="suona">' + ICONA_PLAY + '<span>Ascolta</span></button>' +
          '<button type="button" class="mus-ferma" data-az="ferma" hidden>Ferma</button>' +
          '<button type="button" class="mus-nota1" data-az="nota">Nota di partenza</button>' +
          '<label class="mus-vel">Velocità <input type="range" min="50" max="160" step="10" value="' + p.vel + '" aria-label="Velocità"></label>' +
          '<button type="button" class="mus-rip" data-az="ripeti" aria-pressed="false">Ripeti</button>' +
          '<span class="mus-stato" aria-live="polite"></span></div>' +
          (p.prova ? '<div class="mus-prova">' + esc(p.prova) + '</div><div class="spart" data-gabc="' + esc(p.gabc) + '"></div>' : '') +
          '<div class="mus-trst"></div>' +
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
      ferma();
      if (b.classList.contains('mus-zero')) p.tr = 0;
      else p.tr = Math.max(-12, Math.min(12, p.tr + parseInt(b.dataset.d, 10)));
      disegna(a, p, true);
    });
  }

  doc.addEventListener('click', function (e) {
    var st = e.target.closest('.mus-stampa');
    if (st) { ferma(); glob.print(); return; }
    var b = e.target.closest('.mus [data-az]'); if (!b) return;
    var a = b.closest('.mus'), p = pezzi[+a.dataset.i]; if (!p) return;
    var az = b.dataset.az;
    if (az === 'suona') {
      if (player && player.p === p && player.stato === 'suona') pausa();
      else if (player && player.p === p && player.stato === 'pausa') riprendi();
      else suona(a, p, 0);
    } else if (az === 'ferma') ferma();
    else if (az === 'nota') notaPartenza(p);
    else if (az === 'ripeti') { p.rip = !p.rip; b.setAttribute('aria-pressed', p.rip ? 'true' : 'false'); }
  });
  doc.addEventListener('change', function (e) {
    var r = e.target.closest('.mus-vel input'); if (!r) return;
    var a = r.closest('.mus'), p = pezzi[+a.dataset.i]; if (!p) return;
    p.vel = +r.value;
    // a melodia in corso si riparte dallo stesso punto con la nuova velocità
    if (player && player.p === p && player.stato !== 'carica') {
      var ms = player.timer ? player.timer.currentMillisecond() * player.qpm / (p.vel / 2) : 0;
      var era = player.stato;
      suona(a, p, ms, era === 'pausa');
    }
  });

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
    var firma = w + '|' + p.tr + '|' + scala + '|' + stampa;
    if (!w || (!forza && d.dataset.w === firma)) return;
    d.dataset.w = firma;
    if (player && player.p === p) ferma();
    p.prima = null;
    // abcjs disegna su una larghezza "virtuale", poi il disegno si adatta alla scheda (sul telefono un po' più piccolo)
    var sc = Math.max(0.7, Math.min(1.15, (w < 520 ? 0.82 : 1) * scala));
    var larg = Math.floor(w / sc) - 12;
    if (stampa) larg = 860;      // sulla carta più note per riga, più piccole
    sc = w / (larg + 12);
    var stima = larg - 20 - Math.abs(p.tr) * 3, r;
    a.querySelector('.mus-tr').textContent = p.tr > 0 ? '+' + p.tr : String(p.tr);
    a.querySelector('.mus-zero').hidden = p.tr === 0;
    try {
      // se il testo sotto le note esce dal rigo, si va a capo prima e si ridisegna (al massimo tre volte)
      for (var giro = 0; giro < 3; giro++) {
        r = abc(p.gabc, { larghezza: stima });
        p.tune = glob.ABCJS.renderAbc(d, r.abc, {
          clickListener: function (el) { daNota(a, p, el); },
          staffwidth: larg, responsive: 'resize', visualTranspose: p.tr, paddingleft: 0, paddingright: 0, paddingtop: 4, paddingbottom: 4,
          foregroundColor: 'currentColor', selectionColor: 'currentColor', add_classes: true,
          format: { vocalfont: 'Literata 14', annotationfont: 'Lato 12' }
        })[0];
        var fuori = sporge(d, sc);
        if (fuori <= 0) break;
        stima = Math.floor(stima * larg / (larg + fuori + 10));
      }
      p.prima = r.prima;
      var ks = p.tune && p.tune.getKeySignature ? p.tune.getKeySignature() : null;
      var diesis = !!(ks && ks.accidentals && ks.accidentals.length && ks.accidentals[0].acc === 'sharp');
      a.querySelector('.mus-parte').textContent = r.prima != null ? 'parte da ' + nomeNota(r.prima + p.tr, diesis) : '';
      // sulla carta stampata, al posto dei comandi
      a.querySelector('.mus-trst').textContent = (p.tr ? 'Trasposto di ' + (p.tr > 0 ? '+' : '−') + Math.abs(p.tr) + (Math.abs(p.tr) === 1 ? ' semitono' : ' semitoni') + ' · ' : '') +
        (r.prima != null ? 'parte da ' + nomeNota(r.prima + p.tr, diesis) : '');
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

  // intestazione che si vede solo stampando: ora, giorno, celebrazione
  var ICONA_STAMPA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/></svg>';
  function intestazioneStampa() {
    var ora = doc.querySelector('#testa-ora .ora-tit'), sel = doc.querySelector('#testa-ora .varianti button[aria-pressed="true"]');
    var nomeOra = sel ? testo(sel) : ora ? testo(ora) : '';
    var giorno = testo($('giorno-txt')), tit = testo($('giornata'));
    if (!nomeOra && !giorno && !tit) return '';
    return '<div class="mus-intesta"><div class="mus-i-ora">' + esc(nomeOra) + '</div>' +
      '<div class="mus-i-giorno">' + esc([giorno, tit].filter(Boolean).join(' · ')) + '</div></div>';
  }

  // ================================================================ ascolto (suono d'organo, campioni in nuova/organo/)
  var ICONA_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  var ICONA_PAUSA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  var SUONI = 'nuova/organo/', ORGANO = 19;    // General MIDI: Church organ
  var player = null;          // la melodia che suona: una sola alla volta

  function contesto() {
    var A = glob.AudioContext || glob.webkitAudioContext;
    if (!A) return null;
    if (!glob.abcjsAudioContext) glob.ABCJS.synth.registerAudioContext(new A());
    var c = glob.abcjsAudioContext;
    if (c.state === 'suspended' && c.resume) c.resume();     // Safari: il suono parte solo dopo un tocco
    return c;
  }
  function stato(pl) {
    var a = pl ? pl.a : null;
    doc.querySelectorAll('.mus').forEach(function (x) {
      var mio = x === a, st = mio ? pl.stato : '';
      var b = x.querySelector('.mus-suona');
      if (!b) return;
      b.innerHTML = (st === 'suona' ? ICONA_PAUSA + '<span>Pausa</span>' : ICONA_PLAY + '<span>' + (st === 'pausa' ? 'Riprendi' : 'Ascolta') + '</span>');
      b.setAttribute('aria-pressed', st === 'suona' ? 'true' : 'false');
      x.querySelector('.mus-ferma').hidden = !(st === 'suona' || st === 'pausa');
      x.querySelector('.mus-stato').textContent = st === 'carica' ? 'Preparo il suono…' : (mio && pl.errore) || '';
      x.classList.toggle('in-ascolto', st === 'suona' || st === 'pausa');
    });
  }
  function evidenzia(pl, els) {
    pl.a.querySelectorAll('.mus-suona-nota').forEach(function (e) { e.classList.remove('mus-suona-nota'); });
    var primo = null;
    (els || []).forEach(function (g) { g.forEach(function (e) { e.classList.add('mus-suona-nota'); primo = primo || e; }); });
    // la nota che suona resta sullo schermo
    if (primo) {
      var r = primo.getBoundingClientRect(), h = glob.innerHeight;
      if (r.top < 90 || r.bottom > h - 40) primo.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }
  // msDa: da dove partire (millisecondi); fermo: prepara e resta in pausa lì
  function suona(a, p, msDa, fermo) {
    ferma();
    if (!glob.ABCJS || !p.tune) return;
    var ctx = contesto();
    if (!ctx || !glob.ABCJS.synth.supportsAudio()) { var s0 = a.querySelector('.mus-stato'); if (s0) s0.textContent = 'Questo browser non può suonare.'; return; }
    var qpm = p.vel / 2;      // la velocità è in crome al minuto, abcjs conta le semiminime
    var pl = { a: a, p: p, stato: 'carica', qpm: qpm, synth: new glob.ABCJS.synth.CreateSynth() };
    player = pl; stato(pl);
    pl.synth.init({
      visualObj: p.tune, audioContext: ctx,
      options: { soundFontUrl: SUONI, program: ORGANO, midiTranspose: p.tr, qpm: qpm, soundFontVolumeMultiplier: 2.5 }
    }).then(function () { return pl.synth.prime(); }).then(function () {
      if (player !== pl) return;
      pl.timer = new glob.ABCJS.TimingCallbacks(p.tune, {
        qpm: qpm,
        eventCallback: function (ev) {
          if (player !== pl) return;
          if (!ev) { finito(pl); return; }
          evidenzia(pl, ev.elements);
        }
      });
      var sec = (msDa || 0) / 1000;
      if (fermo) { pl.synth.seek(sec, 'seconds'); pl.timer.setProgress(sec, 'seconds'); pl.stato = 'pausa'; stato(pl); return; }
      if (sec) pl.synth.seek(sec, 'seconds');
      pl.synth.start();
      pl.timer.start(sec || undefined, 'seconds');
      pl.stato = 'suona'; stato(pl);
    }).catch(function (e) {
      if (player !== pl) return;
      pl.stato = ''; pl.errore = 'Il suono non si è caricato. Controlla la connessione.'; stato(pl); player = null;
      if (glob.console) console.warn('musica audio', e);
    });
  }
  function finito(pl) {
    if (pl.p.rip) {          // ripeti: si ricomincia da capo, dopo un respiro
      pl.synth.stop(); pl.timer.stop();
      setTimeout(function () {
        if (player !== pl) return;
        pl.synth.seek(0, 'seconds'); pl.synth.start(); pl.timer.start(0);
      }, 900);
      return;
    }
    setTimeout(function () { if (player === pl) ferma(); }, 600);
  }
  function pausa() {
    var pl = player; if (!pl || pl.stato !== 'suona') return;
    var sec = pl.synth.pause();
    pl.timer.pause();
    pl.sec = sec; pl.stato = 'pausa'; stato(pl);
  }
  function riprendi() {
    var pl = player; if (!pl || pl.stato !== 'pausa') return;
    contesto();
    pl.synth.resume(); pl.timer.start();
    pl.stato = 'suona'; stato(pl);
  }
  function ferma() {
    var pl = player; player = null;
    if (pl) {
      try { if (pl.synth) pl.synth.stop(); } catch (e) {}
      try { if (pl.timer) pl.timer.stop(); } catch (e) {}
      pl.a.querySelectorAll('.mus-suona-nota').forEach(function (e) { e.classList.remove('mus-suona-nota'); });
    }
    stato(null);
  }
  // toccando una nota si ascolta da lì
  function daNota(a, p, el) {
    if (!el || el.el_type !== 'note' || !p.tune) return;
    var qpm = p.vel / 2;
    p.tune.setTiming(qpm);
    var ms = el.currentTrackMilliseconds;
    if (Array.isArray(ms)) ms = ms[0];
    if (typeof ms !== 'number') return;
    suona(a, p, ms);
  }
  function notaPartenza(p) {
    if (!glob.ABCJS || p.prima == null) return;
    var ctx = contesto(); if (!ctx) return;
    glob.ABCJS.synth.playEvent([{ pitch: p.prima + p.tr, volume: 105, start: 0, duration: 1, instrument: ORGANO, gap: 0 }], [], 1800, SUONI)
      .catch(function (e) { if (glob.console) console.warn('musica nota', e); });
  }

  // stampa: si ridisegna su una riga più lunga, poi si torna come prima
  var stampa = false;
  glob.addEventListener('beforeprint', function () { if (vista !== 'musica') return; stampa = true; ridisegnaOra(); });
  glob.addEventListener('afterprint', function () { if (!stampa) return; stampa = false; ridisegnaOra(); });
  function ridisegnaOra() {
    if (!glob.ABCJS) return;
    contenitore().querySelectorAll('.mus').forEach(function (a) { var p = pezzi[+a.dataset.i]; if (p) disegna(a, p, true); });
  }

  var rafLarg = 0;
  glob.addEventListener('resize', function () {
    if (vista !== 'musica' || rafLarg || stampa) return;
    rafLarg = glob.requestAnimationFrame(function () { rafLarg = 0; disegnaTutto(); });
  });

  // chiamata da app.js ogni volta che il testo di un'ora è pronto
  function prepara(t, testa) {
    ferma();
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
    pezzi = lista.map(function (p) { return Object.assign({ tipo: 'ant', nome: 'Antifona', dove: '', sigla: '', alt: '', oppure: false, strofe: [], tr: 0, vel: 100, rip: false }, p); });
    schede(); disegnaTutto();
  };
  API.ridisegna = function () { if (vista === 'musica') disegnaTutto(); };
  glob.SalmastroMusica = API;
})(typeof window !== 'undefined' ? window : this);
