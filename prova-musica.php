<?php
//PAGINA DI CONTROLLO della vista Musica (nuova/musica.js): alcune melodie scelte apposta, con lo spartito
//gregoriano sopra e le note moderne sotto, da confrontare con il libro. Non è collegata dal sito.
include ('baseline.php');
$v=function($f) { return @filemtime(SITE_ROOT.'/'.$f); };
$scelte=array(
    array('salterio','S13|0|ves1|19','Antifona, chiave di do 4'),
    array('avvento','AV|D|1|lodi|p1|*','Antifona con si bemolle'),
    array('avvento','AV|D|1|lodi|p2|*','Antifona con quilisma'),
    array('avvento','AV|D|1|lodi|ZAC|A','Benedictus: quilisma, liquescenze, oriscus'),
    array('avvento','AV|D|1|lodi|ZAC|B','Chiave di do 3'),
    array('natale','NA|BAT|ves1|MAG|*','Chiave di do 2'),
    array('quaresima','QA|QU1|lodi|p3|*','Chiave con il bemolle'),
    array('formule','FORM|BEN|SOL1','Benedicamus, chiave di fa 3'),
    array('formule','FORM|DIA|fes','Deus in adiutorium festivo'),
    array('formule','FORM|PN','Pater noster'),
    array('salterio','S13|*|comp|INNO','Inno con le strofe'),
    array('avvento','AV|O|*|comp|RES','Responsorio breve'),
    array('pasqua','PA|PAS|lodi|RES|*','Haec dies, con le alternative'),
    array('natale','NA|EPI|ves2|RES|*','Responsorio con alternativa'),
);
$lista=array(); $cache=array();
foreach ($scelte as $s) {
    if (!isset($cache[$s[0]])) $cache[$s[0]]=include(SITE_ROOT.'/antifonario/'.$s[0].'.php');
    if (!isset($cache[$s[0]][$s[1]])) continue;
    $e=$cache[$s[0]][$s[1]];
    $voci=array($e); if (isset($e['alt'])) foreach ($e['alt'] as $a) $voci[]=$a;
    $tipo=strpos($s[1],'INNO')!==false?'inno':(strpos($s[1],'RES')!==false?'resp':'ant');
    foreach ($voci as $i=>$x) $lista[]=array('tipo'=>$tipo,'nome'=>array('inno'=>'Inno','resp'=>'Responsorio','ant'=>'Antifona')[$tipo],
        'dove'=>$s[2],'sigla'=>$x['s'],'oppure'=>$i>0,'alt'=>isset($x['n'])?$x['n']:'','gabc'=>$x['g'],
        'strofe'=>isset($x['st'])?$x['st']:array(),
        'prova'=>$s[0].' · '.$s[1].' · Antifonale monastico p. '.$x['p']);
}
?><!DOCTYPE html>
<html lang="it">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Controllo della vista Musica</title>
    <link rel="stylesheet" href="nuova/stile.css?v=<?php echo $v('nuova/stile.css'); ?>">
    <style>
        body { max-width: 46rem; margin: 0 auto; padding: 16px; }
        .mus-prova { font: .75rem var(--f-ui); color: var(--muted); margin: 4px 0; }
        .spart { margin: 6px 0 10px; padding: 6px 0; border-bottom: 1px dashed var(--line); }
        .spart svg { display: block; max-width: 100%; height: auto; overflow: visible; }
    </style>
</head>
<body>
<h1 style="font-family:var(--f-ui);font-size:1.2rem">Controllo della vista Musica</h1>
<p style="font-family:var(--f-ui);font-size:.9rem;color:var(--muted)">Per ogni melodia: sopra lo spartito gregoriano del sito, sotto le note moderne in chiave di violino. Il do della chiave gregoriana diventa Do.</p>
<main id="prova" class="musica-vista" lang="la"></main>
<script src="nuova/exsurge.min.js?v=0.0.0"></script>
<script src="nuova/musica.js?v=<?php echo $v('nuova/musica.js'); ?>"></script>
<script>
(function () {
    var lista = <?php echo json_encode($lista, JSON_UNESCAPED_UNICODE); ?>;
    SalmastroMusica.mostra(document.getElementById('prova'), lista);
    // lo spartito gregoriano, disegnato come nella pagina (nuova/app.js)
    function perExsurge(g) {
        return g.replace(/\(([^)]*)\)/g, function (m, x) {
            if (/^[cf]b?[1-4]$/.test(x)) return m;
            return '(' + x.replace(/([a-m])o/g, '$1').replace(/([a-m])(?=[a-m]w)/g, '$1!').replace(/([A-M][_']*)~/g, '$1') + ')';
        });
    }
    document.querySelectorAll('.spart').forEach(function (d) {
        try {
            var c = new exsurge.ChantContext();
            c.lyricTextFont = 'Literata'; c.dropCapTextFont = 'Literata'; c.annotationTextFont = 'Literata'; c.neumeLineColor = '#000';
            var s = exsurge.Gabc.loadChantScore(c, perExsurge(d.dataset.gabc), true);
            s.performLayout(c, function () { s.layoutChantLines(c, d.clientWidth, function () { d.innerHTML = s.createDrawable(c); }); });
        } catch (e) { d.textContent = 'Spartito non disponibile.'; }
    });
})();
</script>
</body>
</html>
