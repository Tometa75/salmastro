<?php
//ANTIFONALE MONASTICO (Abbazia di Praglia 1988)
//Sotto le antifone italiane si mette l'antifona latina con la sua melodia (gabc) e la finale (Euouae)
//che serve per il salmo; inni e responsori latini sono un'alternativa a quelli italiani.
//I dati sono in antifonario/*.php. Il sito classico non li mostra (style.css), la nuova pagina sì.

class Antifonario {

    protected static $dati=null;

    protected static function dati() {
        if (self::$dati===null) {
            self::$dati=array();
            foreach (array('salterio','ordinario','avvento','solennita','formule','natale','quaresima','pasqua','comune','proprio') as $f) {
                $p=SITE_ROOT.'/antifonario/'.$f.'.php';
                if (file_exists($p)) self::$dati=array_merge(self::$dati,include($p));
            }
        }
        return self::$dati;
    }

    //Tempo Ordinario e Avvento, nei giorni senza feste e solennità
    //(gli altri tempi e le feste hanno antifone loro, che si aggiungeranno)
    static function attivo($actual) {
        //interruttore generale in baseline.php
        if (!defined('SAL_ANTIFONARIO') || !SAL_ANTIFONARIO) return false;
        if (self::proprio($actual)) return true;
        if (self::comune($actual)) return true;
        if (self::natale($actual)) return true;
        if (self::quaresima($actual)) return true;
        if (self::pasqua($actual)) return true;
        if (!isset($actual['tempo']) || ($actual['tempo']!='O' && $actual['tempo']!='A')) return false;
        if (self::solennita($actual)) return true;
        if (isset($actual['evento']) && is_array($actual['evento'])) {
            foreach ($actual['evento'] as $k=>$e) {
                //le domeniche (D1, D2... e AV1, AV2...) sono segnate come feste, ma seguono il salterio
                if (isset($e['tipo']) && ($e['tipo']=='S' || ($e['tipo']=='F' && !preg_match('/^(D|AV)\d+$/',$k)))) return false;
            }
        }
        if (isset($actual['fesCode']) && $actual['fesCode']!='') return false;
        return true;
    }

    //solennità del Signore nel Tempo Ordinario con antifone proprie nel libro (pp. 343-383)
    static function solennita($actual) {
        $c=isset($actual['evCode'])?$actual['evCode']:'';
        return in_array($c,array('TRI','COD','SCG','GRE'))?$c:false;
    }

    //settimane I e III oppure II e IV del salterio; $altra=true per il salmo dell'altra settimana
    static function ciclo($actual,$altra=false) {
        $q=(int)(isset($actual['quarto']) && $actual['quarto']!=''?$actual['quarto']:$actual['settimana']);
        $pari=($q%2==0);
        if ($altra) $pari=!$pari;
        return $pari?'S24':'S13';
    }

    //$voce: tag del salmo ('65', 'AT47'...) oppure INNO, RES, MAG, ZAC, SIM; $pos: posizione del salmo (1-5)
    static function cerca($actual,$voce,$altra=false,$pos='') {
        if (!self::attivo($actual)) return null;
        $d=self::dati();
        $pr=self::proprio($actual);
        //26-28 dicembre: il Proprio dei santi ha solo le Lodi (e le ore minori), i Vespri sono quelli del Tempo di Natale
        //(Santo Stefano scelto come solennità, fesCode: antifone e responsorio delle Lodi, il resto dal Comune)
        $stefano=($pr=='1226a' && isset($actual['fesCode']) && $actual['fesCode']=='1226a');
        if ($stefano && $actual['ora']=='ves2') {
            if ($voce=='RES') return $d['PR|1226a|lodi|RES|*'];
            if ($voce=='MAG') return $d['PR|1226a|lodi|ZAC|*'];
        }
        if ($pr && !$stefano && in_array($pr,array('1226a','1227a','1228a')) && !in_array($actual['ora'],array('lodi','terza','sesta','nona'))) $pr=false;
        if ($pr) {
            $r=self::cercaPro($actual,$pr,$voce,$pos,$d);
            if ($r!==false) return $r;
            //quello che il Proprio non ha viene dal Comune indicato dal calendario, altrimenti dal salterio
            $co=self::comune(self::conFesta($actual,$pr),true);
            if ($co) {
                $r=self::cercaCom(self::conFesta($actual,$pr),$co,$voce,$pos,$d);
                if ($r!==false) return $r;
            }
            return self::cercaSalterio($actual,$voce,$altra,$d);
        }
        $co=self::comune($actual);
        if ($co) {
            $r=self::cercaCom($actual,$co,$voce,$pos,$d);
            if ($r===false) return self::cercaSalterio($actual,$voce,$altra,$d);
            return $r;
        }
        $nat=self::natale($actual);
        if ($nat) return self::cercaNat($actual,$nat,$voce,$pos,$d);
        $pas=self::pasqua($actual);
        if ($pas) {
            $r=self::cercaPas($actual,$pas,$voce,$pos,$d);
            if (is_array($r) && isset($r['_salterio'])) {
                //vale il salterio, con l'alternativa propria del tempo di Pasqua
                $alt=$r['_salterio'];
                $e=self::cercaSalterio($actual,$voce,$altra,$d);
                if ($e===null) return $alt;
                $e['alt']=array_merge(isset($e['alt'])?$e['alt']:array(),array($alt));
                return $e;
            }
            if ($r!==false) return $r;
            return self::cercaSalterio($actual,$voce,$altra,$d);
        }
        $qua=self::quaresima($actual);
        if ($qua) {
            $r=self::cercaQua($actual,$qua,$voce,$pos,$d);
            if ($r!==false) return $r;
        }
        if ($actual['tempo']=='A') {
            $r=self::avvento($actual,$voce,$pos,$d);
            if ($r!==false) return $r;
        }
        $sol=self::solennita($actual);
        if ($sol) {
            $r=self::cercaSol($actual,$sol,$voce,$pos,$d);
            if ($r!==false) return $r;
        }
        return self::cercaSalterio($actual,$voce,$altra,$d);
    }

    //salterio (settimane I-III / II-IV) e Proprio del Tempo Ordinario
    protected static function cercaSalterio($actual,$voce,$altra,$d) {
        $c=self::ciclo($actual,$altra);
        $g=(string)(int)$actual['weekDay'];
        $o=$actual['ora'];
        //la Compieta di una solennità di sabato ha i salmi del sabato sera
        if ($o=='comp' && $g=='6') { $o='comp1'; $g='0'; }
        //domeniche del Tempo Ordinario: antifone proprie al Benedictus e al Magnificat
        //(anni A, B, C; ai Primi Vespri anni 1 e 2)
        if (($voce=='ZAC' || $voce=='MAG') && $g=='0' && isset($actual['settimana'])) {
            $a=($o=='ves1')?(!empty($actual['pari'])?'2':'1'):$actual['anno'];
            $k='TO|'.(int)$actual['settimana'].'|'.$o.'|'.$voce.'|'.$a;
            if (isset($d[$k])) return $d[$k];
        }
        foreach (array("$c|$g|$o|$voce","*|$g|$o|$voce","$c|*|$o|$voce","*|*|$o|$voce") as $k) {
            if (isset($d[$k])) {
                $e=$d[$k];
                if ($actual['tempo']=='Q' && isset($e['q'])) $e=$e['q'];
                return $e;
            }
        }
        return null;
    }

    //Avvento: proprio del libro (pp. 23-79). Restituisce false se vale il salterio (antifone dei salmi nelle ferie e a Compieta)
    protected static function avvento($actual,$voce,$pos,$d) {
        $o=$actual['ora'];
        $g=(int)$actual['weekDay'];
        $w=(int)$actual['settimana'];
        $md=substr($actual['today'],4,4);
        $dal17=(substr($md,0,2)=='12' && $md>='1217');
        $salmo=!in_array($voce,array('INNO','RES','MAG','ZAC','SIM'));
        $v=($o=='ves1' || $o=='ves2')?'ves':$o;
        $k=array();
        //giorno precedente (Primi Vespri della domenica: antifona della data del sabato)
        $ieri=date('md',strtotime(substr($actual['today'],0,8).' -1 day'));

        if ($o=='terza' || $o=='sesta' || $o=='nona') {
            //ore minori: come la domenica, un'antifona per l'ora (sul primo salmo); inno dell'ordinario fino al 16 dicembre
            if ($voce=='INNO') { if (!$dal17) $k[]="AV|O|*|$o|INNO"; }
            elseif ($salmo && (string)$pos==='1') $k[]="AV|O|dom|$o|ANT";
        }
        elseif ($o=='comp') {
            if ($voce=='RES') $k[]='AV|O|*|comp|RES';
            else return false;
        }
        elseif ($voce=='INNO') {
            $k[]='AV|O|'.($dal17?'dom17':'dom').'|'.$v.'|INNO';
        }
        elseif ($voce=='RES') {
            if ($md=='1224' && $o=='lodi') $k[]='AV|X|1224|lodi|RES';
            $k[]='AV|O|'.($g==0?'dom':'fer').'|'.$v.'|RES';
        }
        elseif ($voce=='MAG' || $voce=='ZAC') {
            $a=($o=='ves1')?'*':$actual['anno'];
            if ($g==0) {
                if ($o=='ves1' && $w==4) $k[]="AV|X|$ieri|ves|MAG";
                if ($o=='ves2' && $w==4) $k[]="AV|X|$md|ves|MAG";
                $k[]="AV|D|$w|$o|$voce|$a";
                $k[]="AV|D|$w|$o|$voce|*";
            }
            else {
                if ($dal17) $k[]="AV|X|$md|$v|$voce";
                $k[]="AV|F|$w|$g|$v|$voce";
            }
        }
        elseif ($salmo && $pos!=='' && ($o=='lodi' || $v=='ves')) {
            //24 dicembre: antifone della vigilia; dal 17 al 23: antifone del giorno della settimana
            if ($md=='1224' && $o=='lodi') $k[]="AV|X|1224|lodi|p$pos";
            elseif ($g==0) $k[]="AV|D|$w|lodi|p$pos|*";
            elseif ($dal17 && $md!='1224') $k[]="AV|G|$g|*|p$pos";
            else return false;
        }
        else return false;

        foreach ($k as $x) if (isset($d[$x])) return $d[$x];
        return null;
    }

    //Tempo di Natale (libro pp. 81-145) e Battesimo del Signore: codice del giorno nel libro, false negli altri giorni
    static function natale($actual) {
        $c=isset($actual['evCode'])?$actual['evCode']:'';
        if ($c=='BAT') return 'BAT';
        if (!isset($actual['tempo']) || $actual['tempo']!='N') return false;
        //memoria facoltativa scelta dall'utente (29 e 31 dicembre, 2-12 gennaio): l'antifonario non ha il proprio
        if (isset($actual['fesCode']) && $actual['fesCode']!='') return false;
        $m=array('NAT'=>'NAT','SAF'=>'SAF','MSS'=>'MDD','2DN'=>'DN2','EPI'=>'EPI');
        if (isset($m[$c])) return $m[$c];
        if (preg_match('/^(12\d\d)a$/',$c,$x)) return $x[1];
        if (preg_match('/^F(01\d\d)$/',$c,$x)) {
            $g=(int)substr($x[1],2);
            if ($g<6) return $x[1];
            if ($g>6 && $g<=12) return 'FE|'.($g-6);
        }
        return false;
    }

    //Tempo di Natale: dove il libro rimanda al salterio (salmodia delle ferie, Compieta) non c'è il latino
    protected static function cercaNat($actual,$g,$voce,$pos,$d) {
        $o=$actual['ora'];
        $sol=in_array($g,array('NAT','SAF','MDD','EPI','BAT','DN2'));
        if ($o=='ves' && $sol) $o='ves2';
        $v=($o=='ves1' || $o=='ves2')?'ves':$o;
        $salmo=!in_array($voce,array('INNO','RES','MAG','ZAC','SIM'));
        $p=($salmo && $pos!=='' && $pos!==null)?'p'.$pos:'';
        $md=substr($actual['today'],4,4);
        $dopoEpi=(substr($g,0,3)=='FE|');
        $r=array();   //chiavi in ordine: [giorno, ora, voce]
        if ($o=='comp' || $o=='comp1') {
            return ($voce=='RES' && isset($d['*|*|comp|RES']))?$d['*|*|comp|RES']:null;
        }
        if ($o=='terza' || $o=='sesta' || $o=='nona') {
            if ($voce=='INNO') {
                //Certum tenentes (Epifania): le altre ore hanno testi diversi sulla stessa melodia
                if ($o=='terza' && ($g=='EPI' || $g=='BAT' || $dopoEpi)) $r[]=array('EPI','terza','INNO');
            }
            elseif ($salmo && (string)$pos==='1') {
                if ($g=='EPI' || $g=='BAT') {
                    //antifona dalle Lodi (2a a Terza, 3a a Sesta, 5a a Nona); all'Epifania, a Terza, oppure Venite adoremus
                    $n=array('terza'=>'p2','sesta'=>'p3','nona'=>'p5');
                    $e=self::natChiave($d,array(array($g,'lodi',$n[$o])),$actual);
                    if ($e && $g=='EPI' && $o=='terza' && isset($d['NA|EPI|terza|ANT|*'])) $e['alt']=array($d['NA|EPI|terza|ANT|*']);
                    return $e;
                }
                if ($g=='NAT' || $g=='MDD' || preg_match('/^12\d\d$/',$g)) $r[]=array('NAT',$o,'ANT');
            }
            return self::natChiave($d,$r,$actual);
        }
        $vv=($voce=='MAG' || $voce=='ZAC')?$voce:($salmo?$p:$voce);
        if ($vv=='') return null;
        if ($sol) {
            //dove il libro dice "tutto come ai Secondi Vespri" o "antifone delle Lodi"
            $ves1=array('SAF'=>array('INNO'=>'SAF|ves2','p'=>'SAF|ves2'),
                        'MDD'=>array('INNO'=>'MDD|ves2','p'=>'MDD|lodi','RES'=>'NAT|ves2'),
                        'EPI'=>array('INNO'=>'EPI|ves2','p'=>'EPI|lodi','RES'=>'EPI|ves2'),
                        'BAT'=>array('p'=>'BAT|lodi','RES'=>'BAT|ves2'),
                        'DN2'=>array('INNO'=>'NAT|ves1','p'=>'','RES'=>'NAT|ves2'));
            $ves2=array('MDD'=>array('p'=>'MDD|lodi'),'EPI'=>array('p'=>'EPI|lodi'),'BAT'=>array('p'=>'BAT|lodi'),
                        'DN2'=>array('INNO'=>'NAT|ves1','p'=>'','RES'=>'NAT|ves2'));
            $lodi=array('DN2'=>array('INNO'=>'NAT|lodi','p'=>'','RES'=>'NAT|lodi'));
            $t=($o=='ves1')?$ves1:(($o=='ves2')?$ves2:$lodi);
            $kv=$salmo?'p':$voce;
            if (isset($t[$g][$kv])) {
                if ($t[$g][$kv]=='') return null;
                list($g2,$o2)=explode('|',$t[$g][$kv]);
                $r[]=array($g2,$o2,$vv);
            }
            $r[]=array($g,$o,$vv);
            //II Vespri del Battesimo: le prime quattro antifone dalle Lodi, la quinta propria
            if ($g=='BAT' && $o=='ves2' && $salmo) $r=array(array('BAT','ves2',$vv),array('BAT','lodi',$vv));
        }
        elseif (preg_match('/^12\d\d$/',$g)) {
            //ottava di Natale: tutto come nella solennità, eccetto le antifone al Benedictus e al Magnificat
            //(26-28 dicembre: le Lodi sono nel Proprio dei Santi)
            if ($o=='lodi' && $md<='1228') return null;
            if ($voce=='MAG' || $voce=='ZAC') $r[]=array($md,$v,$voce);
            elseif ($o=='lodi') { if ($voce=='RES') $r[]=array($md,'lodi','RES'); $r[]=array('NAT','lodi',$vv); }
            elseif ($voce=='INNO') $r[]=array('NAT','ves1','INNO');
            else $r[]=array('NAT','ves2',$vv);
        }
        else {
            //ferie: antifone e salmi nel salterio; inno e responsorio di Natale o dell'Epifania
            if ($salmo) return null;
            if ($voce=='MAG' || $voce=='ZAC') $r[]=array($dopoEpi?$g:$md,$v,$voce);
            elseif ($o=='lodi') $r[]=array($dopoEpi?'EPI':'NAT','lodi',$voce);
            elseif ($voce=='INNO') $r[]=$dopoEpi?array('EPI','ves2','INNO'):array('NAT','ves1','INNO');
            else $r[]=array($dopoEpi?'EPI':'NAT','ves2',$voce);
        }
        $e=self::natChiave($d,$r,$actual);
        //De fructu ventris (oppure al 4° salmo dei Vespri) solo il 26, 28 e 30 dicembre
        if ($e && isset($e['alt']) && $vv=='p4' && !in_array($md,array('1226','1228','1230'))) unset($e['alt']);
        return $e;
    }

    protected static function natChiave($d,$r,$actual) {
        $a=isset($actual['anno'])?$actual['anno']:'';
        foreach ($r as $x) {
            foreach (array("NA|$x[0]|$x[1]|$x[2]|$a","NA|$x[0]|$x[1]|$x[2]|*") as $k) if (isset($d[$k])) return $d[$k];
        }
        return null;
    }

    //Tempo di Pasqua (libro pp. 241-342): codice del giorno (PAS, PA11-PA16 ottava, PA2-PA7 domeniche, PAwg ferie, ASC, PEN);
    //false nelle feste e solennità dei santi e se l'utente sceglie una memoria
    static function pasqua($actual) {
        $c=isset($actual['evCode'])?$actual['evCode']:'';
        if ($c=='PEN') return (isset($actual['fesCode']) && $actual['fesCode']!='')?false:'PEN';
        if (!isset($actual['tempo']) || $actual['tempo']!='P') return false;
        if (isset($actual['fesCode']) && $actual['fesCode']!='') return false;
        return preg_match('/^(PAS|PA1[1-6]|PA[2-7]|PA[2-7][1-6]|ASC)$/',$c)?$c:false;
    }

    //Pasqua: restituisce false dove vale il salterio, array('_salterio'=>x) per il salterio con l'alternativa x,
    //null dove il libro non dà il latino
    protected static function cercaPas($actual,$g,$voce,$pos,$d) {
        $o=$actual['ora'];
        $a=isset($actual['anno'])?$actual['anno']:'';
        $ott=($g=='PAS' || preg_match('/^PA1\d$/',$g));     //domenica di Risurrezione e ottava
        $dom=preg_match('/^PA[2-7]$/',$g);                   //domeniche
        $fer=preg_match('/^PA([2-7])([1-6])$/',$g,$m);       //ferie
        $sol=($g=='ASC' || $g=='PEN');
        $dopo=($g=='PA7' || ($fer && $m[1]=='7'));          //dopo l'Ascensione
        $wd=(int)$actual['weekDay'];
        $salmo=!in_array($voce,array('INNO','RES','MAG','ZAC','SIM'));
        $p=($salmo && $pos!=='' && $pos!==null)?'p'.$pos:'';
        if ($o=='ves' && ($ott || $dom || $sol) && $wd==0) $o='ves2';
        $v=($o=='ves1' || $o=='ves2')?'ves':$o;
        $chiave=function($r) use ($d,$a) {
            foreach ($r as $x) foreach (array("PA|$x|$a","PA|$x|*") as $k) if (isset($d[$k])) return $d[$k];
            return null;
        };
        //la sera del Sabato santo (Veglia) il libro non dà nulla
        if ($g=='PAS' && ($o=='ves1' || $o=='comp1')) return null;
        //Compieta: Alleluia del giorno, In manus pasquale; inno del salterio oppure Iesu, redemptor
        if ($o=='comp' || $o=='comp1') {
            if ($g=='PEN') return false;                         //Pentecoste: tutto nel Salterio
            if ($voce=='RES') return $chiave(array('PAS|comp|RES'));
            if ($voce=='SIM') return false;                      //antifona al Nunc dimittis: come nel salterio
            if ($voce=='INNO') {
                if ($ott) return $chiave(array('PAS|comp|INNO'));
                $e=$chiave(array('PAS|comp|INNO'));
                return $e?array('_salterio'=>$e):false;
            }
            if (!$salmo) return null;
            if ((string)$pos!=='1') return null;
            if ($o=='comp1') return $chiave(array('ODOM|comp|ANT'));   //sabato sera (I Compieta della domenica)
            if ($ott || $dom || $g=='ASC') return $chiave(array('PAS|comp|ANT'));
            return $chiave(array("OF$wd|comp|ANT"));
        }
        //ore minori
        if ($o=='terza' || $o=='sesta' || $o=='nona') {
            if ($voce=='INNO') {
                if ($g=='PEN' && $o=='terza') return $chiave(array('PEN|terza|INNO'));
                if ($ott || $g=='PEN') return $chiave(array("PAS|$o|INNO"));
                $e=$chiave(array("PAS|$o|INNO"));
                return $e?array('_salterio'=>$e):false;
            }
            if (!$salmo) return null;
            if ((string)$pos!=='1') return null;
            if ($g=='PEN' && $o=='nona') return $chiave(array('PEN|nona|ANT'));
            if ($ott || $sol) {
                //antifona dalle Lodi (2a a Terza, 3a a Sesta, 5a a Nona)
                $n=array('terza'=>'p2','sesta'=>'p3','nona'=>'p5');
                return $chiave(array(($ott?'PAS':$g)."|lodi|".$n[$o]));
            }
            if ($dom) return $chiave(array("ODOM|$o|ANT"));
            return $chiave(array("OF$wd|$o|ANT"));
        }
        if ($o!='lodi' && $v!='ves') return null;
        if ($voce=='INNO') {
            if ($sol) return $chiave(array("$g|$v|INNO"));     //Ascensione: alle Lodi l'inno non è riportato
            if ($dopo) return ($v=='ves')?$chiave(array('PEN|ves|INNO')):null;
            if ($ott || $dom) return $chiave(array("PAS|$v|INNO"));
            return $chiave(array("OFER|$v|INNO"));
        }
        if ($voce=='RES') {
            if ($sol) return $chiave(array("$g|$v|RES"));
            if ($ott) return $chiave(array("PAS|$v|RES"));
            if ($dom) return $chiave(array($v=='lodi'?'PAS|lodi|RES':($dopo?'ODOM|ves|RES2':'ODOM|ves|RES')));
            return $chiave(array(($v=='ves' && $dopo)?'OFER|ves|RES2':"OFER|$v|RES"));
        }
        if ($voce=='ZAC' || $voce=='MAG') {
            if ($o=='ves1') return $chiave(array("$g|ves1|MAG"));
            return $chiave(array("$g|$v|$voce"));
        }
        if (!$salmo || $p=='') return null;
        //salmodia
        if ($ott) {
            if ($v=='lodi') return $chiave(array("PAS|lodi|$p"));
            $e=$chiave(array("PAS|ves|$p"));
            //nell'ottava la 5a antifona dei Vespri ha anche l'alternativa Crucifixus surrexit
            if ($e && $g!='PAS' && $p=='p5' && isset($d['PA|OTT|ves|p5c|*'])) $e['alt']=array_merge(isset($e['alt'])?$e['alt']:array(),array($d['PA|OTT|ves|p5c|*']));
            return $e;
        }
        if ($dom) return $chiave(array("ODOM|lodi|$p"));    //le cinque antifone della domenica, anche ai Vespri
        if ($sol) return $chiave(($o=='ves1')?array("$g|lodi|$p"):array("$g|$v|$p","$g|lodi|$p"));   //Primi Vespri: antifone delle Lodi
        //ferie: Alleluia alla 1a e alla 5a, salmi e cantico del Salterio nel mezzo
        if ($v=='lodi') {
            if ($p=='p1') return $chiave(array("OF$wd|lodi|ALL1"));
            if ($p=='p5') return $chiave(array("OF$wd|lodi|ALL3"));
            if ($p=='p4') return false;
            return null;
        }
        if ($p=='p1') return $chiave(array("OF$wd|ves|ALL1"));
        if ($p=='p5') return $chiave(array("OF$wd|ves|ALL2"));
        return null;
    }

    //Tempo di Quaresima (libro pp. 147-240): codice del giorno (CEN, QC4-QC6, QU1-QU5, Qwg, PAL, SS1-SS6); false nelle feste e se l'utente sceglie una memoria
    static function quaresima($actual) {
        if (!isset($actual['tempo']) || $actual['tempo']!='Q') return false;
        if (isset($actual['fesCode']) && $actual['fesCode']!='') return false;
        $c=isset($actual['evCode'])?$actual['evCode']:'';
        return preg_match('/^(CEN|QC[4-6]|QU[1-5]|Q[1-5][1-6]|PAL|SS[1-6])$/',$c)?$c:false;
    }

    //Quaresima: restituisce false dove vale il salterio (salmodia delle ferie, Compieta), null dove il libro non dà il latino
    protected static function cercaQua($actual,$g,$voce,$pos,$d) {
        $o=$actual['ora'];
        $dom=preg_match('/^QU\d$/',$g);
        $sett=preg_match('/^SS[1-4]$/',$g);         //Settimana santa fino al Giovedì
        $tri=($g=='SS5' || $g=='SS6');               //Venerdì e Sabato santo
        $salmo=!in_array($voce,array('INNO','RES','MAG','ZAC','SIM'));
        $p=($salmo && $pos!=='' && $pos!==null)?'p'.$pos:'';
        $a=isset($actual['anno'])?$actual['anno']:'';
        if ($o=='ves' && ($dom || $g=='PAL')) $o='ves2';
        $v=($o=='ves1' || $o=='ves2')?'ves':$o;
        $chiave=function($r) use ($d,$a) {
            foreach ($r as $x) foreach (array("QA|$x|$a","QA|$x|*") as $k) if (isset($d[$k])) return $d[$k];
            return null;
        };
        //Compieta: il Giovedì e il Venerdì santo l'antifona Christus factus est al posto del responsorio; il Sabato santo il libro non la riporta
        if ($o=='comp' || $o=='comp1') {
            if ($g=='SS6') return null;
            if ($voce=='RES' && $g=='SS4') return $chiave(array('SS4|comp|RES'));
            if ($voce=='RES' && $g=='SS5') return $chiave(array('TRI|comp|RES'));
            return false;
        }
        //Vespri del Giovedì e del Venerdì santo: il libro non li riporta
        if (($g=='SS4' || $g=='SS5') && ($o=='ves' || $o=='ves2')) return null;
        if ($o=='terza' || $o=='sesta' || $o=='nona') {
            if ($voce=='INNO') {
                if ($tri) return $chiave(array("$g|$o|INNO"));
                $e=$chiave(array("ODOM|$o|INNO"));
                if ($e && $g=='PAL' && $o=='terza' && isset($d['QA|PAL|terza|INNO2|*'])) $e['alt']=array($d['QA|PAL|terza|INNO2|*']);
                return $e;
            }
            if (!$salmo) return null;
            if ((string)$pos!=='1') return null;
            if ($tri || $g=='PAL') return $chiave(array("$g|$o|ANT"));
            if ($sett) {
                //antifona dalle Lodi (2a a Terza, 3a a Sesta, 5a a Nona)
                $n=array('terza'=>'p2','sesta'=>'p3','nona'=>'p5');
                return $chiave(array("$g|lodi|".$n[$o]));
            }
            return $chiave(array("ODOM|$o|ANT"));
        }
        if ($voce=='ZAC' || $voce=='MAG') {
            if ($dom || $g=='PAL') return $chiave(array("$g|$o|$voce"));
            return $chiave(array("$g|$v|$voce"));
        }
        if ($voce=='INNO') {
            if ($tri) return $chiave(array("$g|$v|INNO"));
            if ($g=='PAL' || ($sett && $v=='lodi')) return $chiave(array("PAL|$v|INNO"));
            return $chiave(array(($dom?'ODOM':'OFER')."|$v|INNO"));
        }
        if ($voce=='RES') {
            if ($tri) return $chiave(array('TRI|comp|RES'));
            if ($g=='PAL') return $chiave(array("PAL|$v|RES"));
            if ($sett) return $chiave(array("SS|$v|RES"));
            return $chiave(array(($dom?'ODOM':'OFER')."|$v|RES"));
        }
        if (!$salmo || $p=='') return null;
        //salmodia: domeniche e Palme (Primi Vespri come i Secondi); Lodi della Settimana santa e del Triduo; Vespri del Sabato santo
        if ($dom || $g=='PAL') {
            if ($o=='lodi') return $chiave(array("$g|lodi|$p"));
            //I e II domenica: ai Vespri le antifone delle Lodi
            return $chiave(array("$g|ves2|$p","$g|lodi|$p"));
        }
        if (($sett || $tri) && $o=='lodi') return $chiave(array("$g|lodi|$p"));
        if ($g=='SS6' && $v=='ves') return $chiave(array("SS6|ves|$p"));
        return false;
    }

    //solennità: restituisce false se vale il salterio (inni delle ore minori, Compieta)
    protected static function cercaSol($actual,$sol,$voce,$pos,$d) {
        $o=$actual['ora'];
        if ($o=='ves') $o='ves2';
        if ($o=='comp') return false;
        $salmo=!in_array($voce,array('INNO','RES','MAG','ZAC','SIM'));
        if ($o=='terza' || $o=='sesta' || $o=='nona') {
            //ore minori: un'antifona per l'ora, sul primo salmo; inno dell'ordinario
            if (!$salmo) return false;
            if ((string)$pos!=='1') return null;
            $v='ANT';
        }
        elseif ($salmo) {
            if ($pos==='' || $pos===null) return null;
            $v='p'.$pos;
        }
        else $v=$voce;
        $a=isset($actual['anno'])?$actual['anno']:'';
        foreach (array("SOL|$sol|$o|$v|$a","SOL|$sol|$o|$v|*") as $k) if (isset($d[$k])) return $d[$k];
        return null;
    }

    //Comune dei santi (libro pp. 951-...): per la celebrazione scelta (fesCode) con il comune che il libro ha già;
    //restituisce i codici da provare in ordine (il primo è il più specifico), oppure false
    //$proprio=true: chiamata dal Proprio dei santi, per le voci che il Proprio non ha
    static function comune($actual,$proprio=false) {
        $f=isset($actual['fesCode'])?$actual['fesCode']:'';
        if ($f=='' || !isset($actual['festa'][$f]['comune'])) return false;
        //solennità con ufficio proprio nel libro: senza il Proprio, niente Comune
        if (!$proprio && in_array(substr($f,0,4),array('0210','0321','0325','0624','0629'))) return false;
        $c=$actual['festa'][$f]['comune'];
        $tit=isset($actual['festa'][$f]['titolo'])?$actual['festa'][$f]['titolo']:'';
        $piu=preg_match('/^Sant[ie] |compagn|\) e /',$tit);       //più santi
        $donna=preg_match('/^(Santa|Beata) /',$tit);
        switch ($c) {
            case 'dedica': return array('DED');
            case 'BVM': return array('BVM');
            case 'martiri': return array('MRS');
            case 'apostoli': return preg_match('/vangelista/i',$tit)?array('EVA','APO'):array('APO');
            case 'martire':
                //una martire (Santa Lucia, Sant'Agata...): responsorio e Magnificat dei Primi Vespri propri,
                //inni della vergine martire; il resto come per un martire
                if (preg_match('/^Santa |Vergine e martire/',$tit)) return array('MRV','MRF','MR1','MRS');
                return array('MR1','MRS');
            case 'pastori':
            case 'dottori':
                $r=array();
                if ($c=='dottori') $r[]='DOT';
                if ($piu) $r[]='PPL';
                elseif (preg_match('/Papa/',$tit)) $r[]='PAP';
                elseif (preg_match('/Vescovo/',$tit)) $r[]='VES';
                elseif (preg_match('/Sacerdote|Presbitero/',$tit)) $r[]='SAC';
                $r[]='PAS';
                return $r;
            case 'monaci': return $donna?array('MOA','MON'):array('MON');
            case 'vergini': return $piu?array('VPL','VER'):array('VER');
            case 'santi': return $piu?array('SPL','SAN'):array('SAN');
            case 'religiosi': return $piu?array('RPL','REL','SPL','SAN'):array('REL','SAN');
            case 'sante': return $piu?array('SEP','STE'):array('STE');
            case 'religiose': return array('RLA','STE');
            case 'DEF': return array('DEF');
        }
        return false;
    }

    //Comune: false dove vale il salterio (Compieta, inni delle ore minori), null dove il libro non dà il latino
    protected static function cercaCom($actual,$codici,$voce,$pos,$d) {
        $o=$actual['ora'];
        if ($o=='ves') $o='ves2';
        if ($o=='comp') return false;
        $salmo=!in_array($voce,array('INNO','RES','MAG','ZAC','SIM'));
        $base=end($codici);                                   //comune principale (gli altri sono varianti)
        if (in_array('MR1',$codici)) $base='MR1';
        $pasqua=(isset($actual['tempo']) && $actual['tempo']=='P');
        $tempi=$pasqua?array('P','*'):array('*');
        //chiave dalla variante più specifica al comune principale; nel tempo di Pasqua prima le voci pasquali
        $trova=function($ore,$v,$tempi) use ($codici,$d) {
            foreach ($tempi as $t) foreach ($codici as $c) foreach ($ore as $x) {
                $k="CO|$c|$x|$v|$t";
                if (array_key_exists($k,$d)) return array($k,$d[$k]);
            }
            return array(null,null);
        };
        if (in_array($o,array('terza','sesta','nona'))) {
            if (!$salmo) {
                //inni propri delle ore minori (Ufficio dei defunti), altrimenti quelli del salterio
                if ($voce!='INNO') return false;
                list($k,$e)=$trova(array($o),'INNO',array('*'));
                if ($k) return $e?:null;
                return ($base=='DEF')?null:false;
            }
            if ((string)$pos!=='1') return null;
            //antifona propria dell'ora (monaci), altrimenti dalle Lodi (2a a Terza, 3a a Sesta, 5a a Nona;
            //per i defunti la 2a serie)
            list($k,$e)=$trova(array($o),'ANT',$tempi);
            if ($k) return $e?:null;
            $v=array('terza'=>'p2','sesta'=>'p3','nona'=>'p5');
            $v=$v[$o].($base=='DEF'?'b':'');
            list($k,$e)=$trova(array('lodi'),$v,$tempi);
            return $k?($e?:null):null;
        }
        if ($salmo) {
            if ($pos==='' || $pos===null) return null;
            $v='p'.$pos;
        }
        else $v=$voce;
        //salmodia dei Vespri presa dalle Lodi: più martiri e un martire ai Primi Vespri, pastori, vergini e sante sempre
        $vesLodi=in_array($base,array('PAS','VER','STE'));
        if ($o=='lodi') $ore=array('lodi');
        elseif ($o=='ves1') $ore=($salmo && (in_array($base,array('MRS','MR1')) || $vesLodi))?array('ves1','lodi'):array('ves1','ves2','lodi');
        else $ore=($salmo && $vesLodi)?array('ves2','lodi'):array('ves2','lodi');
        if (!$salmo && $o!='lodi') $ore=array_values(array_diff($ore,array('lodi')));   //inno, responsorio e Magnificat non dalle Lodi
        if (!$salmo && $voce=='RES' && $o!='lodi' && in_array($base,array('STE'))) $ore[]='lodi';   //sante: responsorio come alle Lodi
        //inno dei Secondi Vespri della B. V. Maria: melodia secondo il grado
        if ($v=='INNO' && $o=='ves2' && $base=='BVM') {
            $f=$actual['fesCode'];
            $t=isset($actual['festa'][$f]['tipo'])?$actual['festa'][$f]['tipo']:'';
            $v=($t=='S')?'INNOS':(($t=='F')?'INNOF':'INNOM');
        }
        //responsori: nel tempo di Pasqua solo la forma con l'alleluia
        if ($voce=='RES' && $pasqua) $tempi=array('P');
        list($k,$e)=$trova($ore,$v,$tempi);
        if (!$k || $e===false) return null;
        $c=explode('|',$k)[1];
        //Dedicazione, Vespri: 5a antifona dalle Lodi oppure "Laetamini cum Ierusalem"
        if ($c=='DED' && $v=='p5' && ($o=='ves1' || $o=='ves2') && isset($d['CO|DED|ves2|p5b|*']))
            $e['alt']=array_merge(isset($e['alt'])?$e['alt']:array(),array($d['CO|DED|ves2|p5b|*']));
        return $e;
    }

    //Proprio dei santi (libro pp. 649-...): codice della celebrazione con voci proprie, oppure false.
    //Prima la memoria o festa scelta (fesCode), poi la celebrazione del giorno (evCode: Presentazione,
    //solennità come Santa Scolastica o San Giuseppe); ai Primi Vespri evCode è già quella del giorno dopo
    static function proprio($actual) {
        $d=self::dati();
        if (self::$codiciPro===null) {
            self::$codiciPro=array();
            foreach ($d as $k=>$v) if (strpos($k,'PR|')===0) self::$codiciPro[explode('|',$k)[1]]=true;
        }
        foreach (array('fesCode','evCode') as $x) {
            $c=isset($actual[$x])?$actual[$x]:'';
            if ($c!='' && isset(self::$codiciPro[$c])) return $c;
            if ($x=='fesCode' && $c!='') return false;          //memoria scelta senza Proprio: vale il Comune
        }
        return false;
    }
    protected static $codiciPro=null;

    //per il Comune: la celebrazione del Proprio come festa scelta (le solennità sono un evento del giorno)
    protected static function conFesta($actual,$c) {
        if (isset($actual['festa'][$c])) { $actual['fesCode']=$c; return $actual; }
        if (isset($actual['evento'][$c])) {
            $e=$actual['evento'][$c];
            //solennità spostate: il calendario non sempre riporta il comune
            $com=array('0210a'=>'vergini','0319a'=>'santi','0321a'=>'monaci','0325a'=>'BVM','0629a'=>'apostoli');
            if (!isset($e['comune']) && isset($com[$c])) $e['comune']=$com[$c];
            $actual['festa']=array($c=>$e);
            $actual['fesCode']=$c;
        }
        return $actual;
    }

    //Proprio dei santi: false dove il Proprio non dà la voce (allora Comune o salterio)
    protected static function cercaPro($actual,$c,$voce,$pos,$d) {
        $o=$actual['ora'];
        if ($o=='ves') $o='ves2';
        if ($o=='comp') return false;
        $salmo=!in_array($voce,array('INNO','RES','MAG','ZAC','SIM'));
        $pasqua=(isset($actual['tempo']) && $actual['tempo']=='P');
        $tempi=$pasqua?array('P','*'):array('*');
        //responsori: nel tempo di Pasqua solo la forma con l'alleluia, fuori solo l'altra
        if ($voce=='RES') $tempi=$pasqua?array('P'):array('*');
        $trova=function($ore,$v) use ($c,$d,$tempi) {
            foreach ($tempi as $t) foreach ($ore as $x) {
                $k="PR|$c|$x|$v|$t";
                if (array_key_exists($k,$d)) return $d[$k];
            }
            return false;
        };
        if (in_array($o,array('terza','sesta','nona'))) {
            //ore minori: antifona dalle Lodi (2a a Terza, 3a a Sesta, 5a a Nona), inno del salterio
            if (!$salmo) return false;
            $v=array('terza'=>'p2','sesta'=>'p3','nona'=>'p5');
            $e=$trova(array('lodi'),$v[$o]);
            //l'antifona propria è una sola per tutta l'ora: sugli altri salmi non torna quella del salterio
            return ($e!==false && (string)$pos!=='1')?null:$e;
        }
        if ($salmo) {
            if ($pos==='' || $pos===null) return null;
            $v='p'.$pos;
        }
        else $v=$voce;
        if ($o=='lodi') return $trova(array('lodi'),$v);
        //Primi Vespri "come i Secondi, eccetto quanto segue"; l'Annunciazione invece come i Primi Vespri del Comune
        if ($o=='ves1') $ore=($c=='0325a')?array('ves1','ves'):array('ves1','ves','ves2');
        else $ore=array('ves2','ves');
        $e=$trova($ore,$v);
        //salmodia dei Vespri: se il Proprio non ha antifone proprie, quelle delle Lodi
        if ($e===false && $salmo && !($o=='ves1' && $c=='0325a') && $trova(array('ves2','ves1'),'p1')===false) $e=$trova(array('lodi'),$v);
        return $e;
    }

    //formule generiche del libro (pp. 3-20): valgono tutto l'anno, basta l'interruttore generale
    //$voce: PN (Pater noster), DIA (Deus in adiutorium), BEN (Benedicamus Domino; $alleluia = con il doppio alleluia)
    static function formula($actual,$voce,$alleluia=false) {
        if (!defined('SAL_ANTIFONARIO') || !SAL_ANTIFONARIO) return null;
        $d=self::dati();
        if ($voce=='PN') return isset($d['FORM|PN'])?$d['FORM|PN']:null;
        $o=$actual['ora'];
        $lv=($o=='lodi')?'L':(($o=='ves' || $o=='ves1' || $o=='ves2')?'V':'');
        list($t,$tit)=self::grado($actual);
        $tempo=isset($actual['tempo'])?$actual['tempo']:'';
        if ($voce=='DIA') {
            //tono solenne nelle solennità, festivo nelle feste e domeniche (Lodi e Vespri), feriale altrimenti
            $k='fer';
            if ($lv!='') $k=($t=='S')?'sol':(($t=='F' || $t=='D')?'fes':'fer');
            $k='FORM|DIA|'.$k.($tempo=='Q'?'|Q':'');
            return isset($d[$k])?$d[$k]:null;
        }
        if ($voce!='BEN' || $lv=='') return null;
        $maria=preg_match('/Beata Vergine Maria|Madre di Dio/',$tit) && !preg_match('/Servi della/',$tit);
        $aq=($tempo=='A' || $tempo=='Q');
        if ($alleluia) $k='ALL';
        elseif ($t=='S') {
            if ($maria) $k='BVM';
            elseif (preg_match('/^\d{4}[a-z]$/',$actual['evCode']) && !preg_match('/del Signore/',$tit)) $k='SANT';
            else $k=($o=='lodi')?'SOLL':(($o=='ves1')?'SOL1':'SOL2');
        }
        elseif ($t=='F') $k=$maria?'BVM':'FES'.$lv;
        elseif ($tempo=='P') $k='PAS';
        elseif ($tempo=='N') $k='NAT'.$lv;
        elseif ($t=='D') $k=$aq?'DAQ':'DOM';
        elseif ($t=='M') $k=$maria?'BVM':($aq?'DAQ':'MEM'.$lv);
        else $k=$aq?'FAQ':'FER'.$lv;
        return isset($d['FORM|BEN|'.$k])?$d['FORM|BEN|'.$k]:null;
    }

    //grado della celebrazione per le formule: S solennità, F festa, D domenica, M memoria, '' feria; e il titolo
    static function grado($actual) {
        $c=isset($actual['evCode'])?$actual['evCode']:'';
        $e=($c!='' && isset($actual['evento'][$c]))?$actual['evento'][$c]:array();
        $t=isset($e['tipo'])?$e['tipo']:'';
        $tit=isset($e['titolo'])?$e['titolo']:'';
        if (preg_match('/^(D\d+|AV\d|QU\d|PA\d|PA1\d)$/',$c) ||   //domeniche e ottava di Pasqua (le ferie PAwg no)
            ((int)$actual['weekDay']==0 && $t!='S' && $t!='F')) $t='D';
        elseif ($t!='S' && $t!='F') $t='';
        //memoria o festa scelta dall'utente
        $f=isset($actual['fesCode'])?$actual['fesCode']:'';
        if ($f!='' && isset($actual['festa'][$f]['tipo'])) {
            $ft=$actual['festa'][$f]['tipo'];
            $ftit=isset($actual['festa'][$f]['titolo'])?$actual['festa'][$f]['titolo']:'';
            if (($ft=='S' || $ft=='F') && $t!='S') { $t=$ft; $tit=$ftit; }
            elseif (($ft=='M' || $ft=='R') && $t=='') { $t='M'; $tit=$ftit; }
        }
        return array($t,$tit);
    }

    static function draw($e,$tipo) {
        if (!$e) return;
        $voci=array($e);
        if (isset($e['alt'])) foreach ($e['alt'] as $a) $voci[]=$a;

        echo '<div class="salGreg" data-tipo="'.$tipo.'">';
        foreach ($voci as $i=>$v) {
            echo '<div class="salGregVoce" data-i="'.$i.'" data-sigla="'.htmlspecialchars($v['s']).'" data-gabc="'.htmlspecialchars($v['g']).'"'.
                (isset($v['n'])?' data-nome="'.htmlspecialchars($v['n']).'"':'').
                ' data-fonte="'.htmlspecialchars('Antifonale monastico, p. '.$v['p'].' · melodia: '.$v['f']).'">';
                echo '<div class="salGregTesto" lang="la">'.htmlspecialchars($v['t']).'</div>';
                if (isset($v['st'])) {
                    foreach ($v['st'] as $s) echo '<div class="salGregStrofa" lang="la">'.htmlspecialchars($s).'</div>';
                }
            echo '</div>';
        }
        echo '</div>';
    }
}
?>
