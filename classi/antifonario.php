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
            foreach (array('salterio','ordinario') as $f) {
                $p=SITE_ROOT.'/antifonario/'.$f.'.php';
                if (file_exists($p)) self::$dati=array_merge(self::$dati,include($p));
            }
        }
        return self::$dati;
    }

    //per ora solo il salterio del Tempo Ordinario, nei giorni senza feste e solennità
    //(gli altri tempi e il proprio hanno antifone loro, che si aggiungeranno)
    static function attivo($actual) {
        //interruttore generale in baseline.php
        if (!defined('SAL_ANTIFONARIO') || !SAL_ANTIFONARIO) return false;
        if (!isset($actual['tempo']) || $actual['tempo']!='O') return false;
        if (isset($actual['evento']) && is_array($actual['evento'])) {
            foreach ($actual['evento'] as $k=>$e) {
                //le domeniche (D1, D2...) sono segnate come feste, ma seguono il salterio
                if (isset($e['tipo']) && ($e['tipo']=='S' || ($e['tipo']=='F' && !preg_match('/^D\d+$/',$k)))) return false;
            }
        }
        if (isset($actual['fesCode']) && $actual['fesCode']!='') return false;
        return true;
    }

    //settimane I e III oppure II e IV del salterio; $altra=true per il salmo dell'altra settimana
    static function ciclo($actual,$altra=false) {
        $q=(int)(isset($actual['quarto']) && $actual['quarto']!=''?$actual['quarto']:$actual['settimana']);
        $pari=($q%2==0);
        if ($altra) $pari=!$pari;
        return $pari?'S24':'S13';
    }

    //$voce: tag del salmo ('65', 'AT47'...) oppure INNO, RES, MAG, BEN, SIM
    static function cerca($actual,$voce,$altra=false) {
        if (!self::attivo($actual)) return null;
        $d=self::dati();
        $c=self::ciclo($actual,$altra);
        $g=(string)(int)$actual['weekDay'];
        $o=$actual['ora'];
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

    static function draw($e,$tipo) {
        if (!$e) return;
        $voci=array($e);
        if (isset($e['alt'])) foreach ($e['alt'] as $a) $voci[]=$a;

        echo '<div class="salGreg" data-tipo="'.$tipo.'">';
        foreach ($voci as $i=>$v) {
            echo '<div class="salGregVoce" data-i="'.$i.'" data-sigla="'.htmlspecialchars($v['s']).'" data-gabc="'.htmlspecialchars($v['g']).'"'.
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
