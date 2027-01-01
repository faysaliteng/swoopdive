'use strict';
/**
 * Simple commands that need no AI and no key: "open Calculator, type 12*34, press return", "new tab", "scroll down please".
 * Every part must be understood, or the whole line is a job for the AI. They run through the same engine and the same
 * safety gate. Typed or spoken, in English, German, French, Spanish, Portuguese and Italian; opening an app, the browser
 * or a web site in all languages of the speech models (wording.js).
 * Ordinary sentences begin with the same words: "open with a joke", "type a reply to Anna", "find a better word", "start over".
 * What may be one of them goes to the AI: that costs a few seconds, and a wrong command costs the user their place or their text.
 */
const { lead, tail, opening, isBrowserName } = require('./wording');
const MAX = 20; // steps in one line
const KEYS = {
  enter: 'return', eingabe: 'return', eingabetaste: 'return', entree: 'return', intro: 'return', invio: 'return', esc: 'escape', echap: 'escape', del: 'delete', entf: 'delete', suppr: 'delete', supr: 'delete', canc: 'delete',
  'page up': 'pageup', 'page down': 'pagedown', spacebar: 'space', 'space bar': 'space', leertaste: 'space', espace: 'space', espacio: 'space', espaco: 'space', spazio: 'space', tabulator: 'tab', 'back space': 'backspace',
  'volume up': 'volumeup', 'volume down': 'volumedown', 'play pause': 'playpause', 'next track': 'nexttrack', 'previous track': 'previoustrack',
  'up arrow': 'up', 'arrow up': 'up', 'pfeil nach oben': 'up', 'pfeil hoch': 'up', 'fleche haut': 'up', 'fleche du haut': 'up', 'flecha arriba': 'up', 'seta para cima': 'up', 'freccia su': 'up',
  'down arrow': 'down', 'arrow down': 'down', 'pfeil nach unten': 'down', 'pfeil runter': 'down', 'fleche bas': 'down', 'fleche du bas': 'down', 'flecha abajo': 'down', 'seta para baixo': 'down', 'freccia giu': 'down',
  'left arrow': 'left', 'arrow left': 'left', 'pfeil nach links': 'left', 'fleche gauche': 'left', 'flecha izquierda': 'left', 'seta para a esquerda': 'left', 'freccia sinistra': 'left',
  'right arrow': 'right', 'arrow right': 'right', 'pfeil nach rechts': 'right', 'fleche droite': 'right', 'flecha derecha': 'right', 'seta para a direita': 'right', 'freccia destra': 'right',
};
const NAMED = /^(return|escape|delete|backspace|tab|space|up|down|left|right|home|end|pageup|pagedown|volumeup|volumedown|mute|playpause|nexttrack|previoustrack|f([1-9]|1[0-2])|[a-z0-9])$/;
const MOD = { cmd: 'cmd', command: 'cmd', ctrl: 'ctrl', control: 'ctrl', strg: 'ctrl', steuerung: 'ctrl', controle: 'ctrl', alt: 'alt', option: 'alt', shift: 'shift', umschalt: 'shift', maj: 'shift', mayus: 'shift', maiusc: 'shift' };
const NUM = {};
[['one', 'ein', 'une', 'una', 'uma'], ['two', 'zwei', 'deux', 'dos', 'duas', 'due'], ['three', 'drei', 'trois', 'tres', 'tre'], ['four', 'vier', 'quatre', 'cuatro', 'quatro', 'quattro'], ['five', 'funf', 'cinq', 'cinco', 'cinque'], ['six', 'sechs', 'seis', 'sei'], ['seven', 'sieben', 'sept', 'siete', 'sete', 'sette'], ['eight', 'acht', 'huit', 'ocho', 'oito', 'otto'], ['nine', 'neun', 'neuf', 'nueve', 'nove'], ['ten', 'zehn', 'dix', 'diez', 'dez', 'dieci'], ['eleven'], ['twelve']].forEach((l, i) => l.forEach((w) => { NUM[w] = i + 1; }));

/** For comparing only: small letters, no accents (speech gives "aprì" for "apri"), no marks at the end. */
const fold = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/[’`´]/g, "'").replace(/[¿¡]/g, '').replace(/\s+/g, ' ').trim().replace(/[\s.!?…]+$/, '');

/** Commands that are one shortcut: [macOS, Windows, how people say it (folded), what else holds]. `web`: only a browser; `elsewhere`: the shortcut in other apps. */
const T = [
  ['cmd+t', 'ctrl+t', String.raw`(?:(?:open|create|make|add) )?(?:a |another )?new (?:browser )?tab|open another tab|(?:(?:offne|mach|mache|erstelle) )?(?:einen |ein )?neue[nrs]? (?:tab|registerkarte)(?: offnen)?|(?:(?:ouvre|ouvrez|ouvrir|cree) )?(?:un )?(?:nouvel onglet|autre onglet)|(?:(?:abre|abrir|crea) )?(?:una )?(?:nueva pestana|pestana nueva)|(?:(?:abre|abra|abrir|crie) )?(?:uma )?(?:nova (?:aba|guia)|(?:aba|guia) nova)|(?:(?:apri|aprire|crea) )?(?:una )?(?:nuova scheda|scheda nuova)`],
  ['cmd+w', 'ctrl+w', String.raw`close (?:the |this |current |the current )?tab|schliess(?:e)? (?:den |diesen |die )?(?:tab|registerkarte)|(?:tab|registerkarte) schliessen|ferme[rz]? (?:l'|cet )?onglet|(?:cierra|cerrar) (?:la |esta )?pestana|(?:fecha|feche|fechar) (?:a |esta )?(?:aba|guia)|chiudi (?:la |questa )?scheda`],
  ['ctrl+tab', 'ctrl+tab', String.raw`(?:(?:go to|switch to|show) )?(?:the )?next tab|(?:(?:gehe?|wechsle) )?(?:zum )?nachste[rn]? tab|(?:(?:va|passe) a l')?onglet suivant|(?:(?:ve )?a la )?(?:siguiente pestana|pestana siguiente)|(?:(?:va|vai) para a )?proxima (?:aba|guia)|(?:vai alla )?(?:prossima scheda|scheda successiva)`],
  ['ctrl+shift+tab', 'ctrl+shift+tab', String.raw`(?:(?:go to|switch to|show) )?(?:the )?(?:previous|last) tab|(?:(?:gehe?|wechsle) )?(?:zum )?vorherige[rn]? tab|(?:(?:va|passe) a l')?onglet precedent|(?:(?:ve )?a la )?pestana anterior|(?:(?:va|vai) para a )?(?:aba|guia) anterior|(?:vai alla )?scheda precedente`],
  ['cmd+shift+t', 'ctrl+shift+t', String.raw`(?:reopen|restore) (?:the |that |my )?(?:last |closed |last closed )?tab|open the (?:last )?closed tab (?:again|back)|undo close tab|(?:den )?(?:letzten |geschlossenen )?tab wieder offnen|offne den (?:letzten|geschlossenen) tab wieder|rouvr(?:e|ir) (?:l'|le dernier )onglet(?: ferme)?|(?:reabre|reabrir|vuelve a abrir) la (?:ultima )?pestana(?: cerrada)?|(?:reabra|reabre|reabrir) a (?:ultima )?(?:aba|guia)(?: fechada)?|riapri (?:la |l')(?:ultima )?scheda(?: chiusa)?`],
  ['cmd+[', 'alt+left', String.raw`(?:go |navigate )?back(?: a page| one page)?|(?:geh(?:e)? )?zuruck|(?:eine )?seite zuruck|(?:(?:reviens|retourne|revenir) )?en arriere|retour|page precedente|(?:(?:ve|vuelve|volver|ir) )?(?:hacia )?atras|volta(?:r)?|volte|(?:(?:torna|vai) )?indietro`],
  ['cmd+]', 'alt+right', String.raw`(?:go |navigate )?forward(?: a page| one page)?|(?:geh(?:e)? )?vorwarts|(?:eine )?seite vor|(?:va )?en avant|page suivante|(?:(?:ve|ir) )?(?:hacia )?adelante|avanca(?:r)?|(?:vai )?avanti`],
  ['cmd+r', 'f5', String.raw`(?:reload|refresh)(?: (?:the |this )?page)?|(?:(?:die )?seite )?(?:neu laden|aktualisieren)|lade? (?:die )?seite neu|aktualisiere? (?:die )?seite|(?:actualise|recharge)[rz]?(?: la page)?|(?:recarga|actualiza)r?(?: la pagina)?|(?:recarrega|atualiza)r?(?: a pagina)?|(?:recarregue|atualize) a pagina|(?:ricarica|aggiorna)(?: la pagina)?`],
  ['cmd+=', 'ctrl+plus', String.raw`zoom in(?: a (?:bit|little))?|make (?:it|the text|the page) (?:bigger|larger)|(?:hinein|rein)zoomen|zoom(?:e)? (?:rein|hinein)|vergrossern|zoome[rz]?|zoom avant|agrandi(?:s|r)|acerca(?:r)?(?: el zoom)?|aumenta(?:r)? (?:el |o |lo )?zoom|aumente o zoom|zoom avanti|ingrandisci`],
  ['cmd+-', 'ctrl+minus', String.raw`zoom out(?: a (?:bit|little))?|make (?:it|the text|the page) smaller|(?:heraus|raus)zoomen|zoom(?:e)? (?:raus|heraus)|verkleinern|dezoome[rz]?|zoom arriere|reduis le zoom|aleja(?:r)?(?: el zoom)?|(?:reduce|reducir|diminui|diminuir) (?:el |o |lo )?zoom|diminua o zoom|zoom indietro|rimpicciolisci`],
  ['cmd+0', 'ctrl+0', String.raw`(?:reset|normal|default) (?:the )?zoom|actual size|zoom (?:reset|normal|to 100 ?%|100 ?%)|zoom zurucksetzen|(?:normale grosse|originalgrosse)|(?:reinitialise[rz]? le zoom|taille (?:reelle|normale))|(?:restablece|restablecer) (?:el )?zoom|tamano (?:real|normal)|(?:redefine|redefinir|redefina) (?:o )?zoom|tamanho (?:real|normal)|(?:reimposta|ripristina) (?:lo )?zoom|dimensioni (?:reali|normali)`],
  ['pageup', 'pageup', String.raw`(?:go |scroll )?(?:one |a )?page up|(?:eine )?seite (?:nach )?(?:oben|hoch)|page (?:vers le )?haut|pagina (?:hacia )?arriba|pagina (?:para )?cima|pagina (?:in )?su`],
  ['pagedown', 'pagedown', String.raw`(?:go |scroll )?(?:one |a )?page down|(?:eine )?seite (?:nach )?(?:unten|runter)|page (?:vers le )?bas|pagina (?:hacia )?abajo|pagina (?:para )?baixo|pagina (?:in )?giu`],
  ['cmd+up', 'ctrl+home', String.raw`(?:go|scroll|jump)(?: back| up| all the way)* to the (?:very )?top(?: of (?:the |this )?page)?|(?:to the )?top of (?:the |this )?page|(?:scroll(?:e|en)? )?ganz nach oben(?: scrollen)?|(?:geh(?:e)? )?zum (?:seiten)?anfang|(?:va )?tout en haut|(?:va )?en haut de la page|(?:(?:ve|ir) )?al (?:principio|inicio)(?: de la pagina)?|(?:(?:va|vai|ir) )?(?:para o|ao) (?:topo|inicio)(?: da pagina)?|(?:(?:vai|torna) )?(?:all'inizio|in cima)(?: della pagina| alla pagina)?`],
  ['cmd+down', 'ctrl+end', String.raw`(?:go|scroll|jump)(?: down| all the way)* to the (?:very )?(?:bottom|end)(?: of (?:the |this )?page)?|(?:to the )?bottom of (?:the |this )?page|(?:scroll(?:e|en)? )?ganz nach unten(?: scrollen)?|(?:geh(?:e)? )?zum (?:seiten)?ende|(?:va )?tout en bas|(?:va )?en bas de la page|(?:(?:ve|ir) )?al final(?: de la pagina)?|(?:(?:va|vai|ir) )?(?:para o|ao) (?:fim|final)(?: da pagina)?|(?:vai )?(?:alla fine|in fondo)(?: della pagina| alla pagina)?`],
  ['cmd+a', 'ctrl+a', String.raw`select (?:all|everything)(?: the text)?|alles (?:auswahlen|markieren)|(?:wahle alles aus|markiere alles)|tout selectionner|selectionne[rz]? tout|selecciona(?:r)? todo|seleciona(?:r)? tudo|selecione tudo|seleziona(?:re)? tutto`],
  ['cmd+c', 'ctrl+c', String.raw`copy(?: (?:that|this|it|the selection))?|kopier(?:e|en)?(?: (?:das|es))?|copie[rz]?(?: (?:ca|cela|isso))?|copia(?:r|re|lo)?`],
  ['cmd+v', 'ctrl+v', String.raw`paste(?: (?:that|this|it))?(?: here)?|einfugen|fuge? (?:das |es )?ein|colle[rz]?(?: ca)?(?: ici)?|pega(?:r|lo)?(?: aqui)?|cola(?:r)?(?: aqui)?|cole(?: isso)?(?: aqui)?|incolla(?:re)?(?: qui)?`],
  ['cmd+x', 'ctrl+x', String.raw`cut(?: (?:that|this|it|the selection))?|ausschneiden|schneide (?:das |es )aus|coupe[rz]?(?: ca)?|(?:corta|recorta)(?:r|lo)?|taglia(?:re)?`],
  ['cmd+z', 'ctrl+z', String.raw`undo(?: (?:that|this|it|the last (?:change|step|action)))?|(?:mach (?:das |es )?)?ruckgangig(?: machen)?|annule[rz]? (?:ca|la derniere action)|deshaz(?:lo)?|deshacer|desfaz(?:er)?|desfaca|annulla(?:re)?`],
  ['cmd+shift+z', 'ctrl+y', String.raw`redo(?: (?:that|this|it))?|wiederherstellen|retabli[rs]|refaire|rehaz(?:lo)?|rehacer|refaz(?:er)?|refaca|ripristina(?:re)?`],
  ['cmd+s', 'ctrl+s', String.raw`save(?: (?:it|this|that|(?:the |this )?(?:file|document)))?|speicher(?:e|n)?(?: (?:das|es|die datei|das dokument))?|(?:datei|dokument) speichern|(?:enregistre|sauvegarde)[rz]?(?: le (?:fichier|document))?|guarda(?:r|lo)?(?: el (?:archivo|documento))?|(?:salva|guarda)(?:r)? o (?:arquivo|documento|ficheiro)|salva(?:r|re)?|salve(?: o (?:arquivo|documento))?|salva(?:re)? il (?:file|documento)`],
  ['cmd+n', 'ctrl+n', String.raw`(?:(?:open|create|make) )?(?:a |another )?new window|open another window|(?:(?:offne|mach|mache) )?(?:ein )?neues fenster(?: offnen)?|(?:(?:ouvre|ouvrez|ouvrir) )?(?:une )?(?:nouvelle|autre) fenetre|(?:(?:abre|abrir) )?(?:una )?(?:nueva ventana|ventana nueva)|(?:(?:abre|abra|abrir) )?(?:uma )?(?:nova janela|janela nova)|(?:(?:apri|aprire) )?(?:una )?(?:nuova finestra|finestra nuova)`],
  ['cmd+shift+w', 'ctrl+shift+w', String.raw`close (?:the |this |current |the current )?window|schliess(?:e)? (?:das |dieses )?fenster|fenster schliessen|ferme[rz]? (?:la |cette )?fenetre|(?:cierra|cerrar) (?:la |esta )?ventana|(?:fecha|feche|fechar) (?:a |esta )?janela|chiudi (?:la |questa )?finestra`, { elsewhere: ['cmd+w', 'alt+f4'] }],
  ['cmd+m', 'win+down', String.raw`minimi[sz]e(?: (?:it|this|(?:the |this )?window))?|minimier(?:e|en)?(?: (?:das |dieses )?fenster)?|fenster minimieren|(?:minimise|reduis|minimiser|reduire)(?: la fenetre)?|minimiza(?:r)?(?: (?:la ventana|a janela))?|minimize a janela|(?:minimizza|riduci)(?: la finestra)?`],
  ['ctrl+cmd+f', 'f11', String.raw`(?:(?:enter|exit|leave|toggle|go|make it) )?(?:to )?full ?-?screen(?: mode)?|vollbild(?:modus)?(?: (?:an|aus|ein|beenden|einschalten))?|(?:mode )?plein ecran|(?:(?:pon(?:er)?|modo) )?(?:en )?pantalla completa|(?:modo )?(?:de )?tela cheia|(?:a )?schermo intero`],
].map(([m, w, say, more]) => ({ m, w, say: new RegExp(`^(?:${say})$`), ...(more || {}) }));

const AGAIN = /^(?:(?:do (?:that|it|this) )?(?:again|once more|one more time)|same again|repeat(?: (?:that|it|this|the last (?:command|one)))?|noch ?(?:ein)?mal|wiederhol(?:e|en)?(?: das)?|encore(?: une fois)?|repete[rz]?|otra vez|de nuevo|repite(?:lo)?|repetir|de novo|outra vez|repita|(?:ancora una volta|di nuovo|ripeti(?:lo)?))$/;
const DOWN = /^(?:scroll(?: further| more)? down|(?:scroll(?:e|en)? )(?:weiter )?(?:nach )?(?:unten|runter)|(?:nach )?(?:unten|runter) scrollen|nach unten|(?:fais )?defile[rz]? vers le bas|descends|(?:desplaza(?:te|r)? |scroll )(?:hacia |para )?abajo|baja(?:r)?|(?:rola(?:r)? |role )(?:para )?baixo|desce(?:r)?|(?:scorri |scorrere |scrolla )(?:verso il basso|in (?:giu|basso)|giu))$/;
const UP = /^(?:scroll(?: further| more)? up|(?:scroll(?:e|en)? )(?:weiter )?(?:nach )?(?:oben|hoch)|(?:nach )?(?:oben|hoch) scrollen|nach oben|(?:fais )?defile[rz]? vers le haut|remonte|(?:desplaza(?:te|r)? |scroll )(?:hacia |para )?arriba|sube|subir|(?:rola(?:r)? |role )(?:para )?cima|sobe|(?:scorri |scorrere |scrolla )(?:verso l'alto|in (?:su|alto)|su))$/;
const LITTLE = / ?\b(?:a (?:little )?bit|a little|slightly|ein (?:bisschen|wenig|stuck)|etwas|un peu|un poco|un poquito|um pouco|um pouquinho|un po')(?= |$)/;
/** Sound and music: [key, how often on a Mac (a sixteenth a time), how often elsewhere (2 % a time), how people say it]. The keys of the keyboard, so they reach whatever plays. "Pause" alone is not here: it can mean SwoopDive itself. */
const THE = String.raw`(?:the |my |this |die |das |den |la |le |les |el |a |o |il |l')?`; const NOISE = String.raw`(?:volume|sound|music|song|track|video|audio|lautstarke|ton|musik|lied|son|volumen|sonido|musica|cancion|som|brano|canzone|suono)`;
const SOUND = [
  ['volumeup', 2, 5, `(?:speak|talk) (?:a (?:bit|little) )?(?:louder|up)|raise your voice|(?:turn |put )?${THE}volume up|turn (?:it|${THE}${NOISE}) up|make (?:it|${THE}${NOISE}) (?:a (?:bit|little) )?louder|turn up ${THE}${NOISE}|(?:a (?:bit|little) )?louder|(?:mach(?:e)? )?(?:es |${THE}${NOISE} )?(?:etwas )?lauter|(?:mets |monte )?${THE}(?:son )?(?:un peu )?plus fort|monte ${THE}(?:son|volume)|(?:sube|subir) ${THE}(?:volumen|musica|sonido)|mas alto|(?:aumenta|aumente|aumentar) ${THE}(?:volume|som|musica)|mais alto|(?:alza|alzare) ${THE}(?:volume|musica)|piu forte`],
  ['volumedown', 2, 5, `(?:turn |put )?${THE}volume down|turn (?:it|${THE}${NOISE}) down|make (?:it|${THE}${NOISE}) (?:a (?:bit|little) )?(?:quieter|softer)|turn down ${THE}${NOISE}|(?:a (?:bit|little) )?quieter|(?:mach(?:e)? )?(?:es |${THE}${NOISE} )?(?:etwas )?leiser|baisse ${THE}(?:son|volume|musique)|moins fort|(?:baja|bajar) ${THE}(?:volumen|musica|sonido)|mas bajo|(?:diminui|diminua|abaixa|abaixe) ${THE}(?:volume|som|musica)|mais baixo|(?:abbassa|abbassare) ${THE}(?:volume|musica)|piu piano`],
  ['mute', 1, 1, `(?:un)?mute(?: (?:it|${THE}(?:${NOISE}|computer|speakers?)))?|(?:turn )?(?:the )?sound (?:on|off)|turn (?:on|off) the sound|(?:schalte? )?(?:den )?ton (?:aus|an|ein)|(?:schalte )?stumm(?:schalten)?|coupe le son|(?:remets|remettre) le son|silencia(?:r)?(?: el sonido)?|quita el sonido|(?:tira|tirar|corta) o som|(?:togli|disattiva) l'audio`],
  ['playpause', 1, 1, `(?:pause|resume|continue) (?:the |my |this )?(?:music|song|track|video|playback|podcast)|(?:musik|lied|video|das video|die musik) (?:anhalten|pausieren|fortsetzen|weiter)|(?:mets|mettre) (?:la musique|la video|la chanson) en pause|pausa la (?:musica|cancion|canzone)|pausa(?:r)? (?:a musica|o video|el video|il video)`],
  ['nexttrack', 1, 1, `(?:play |go to )?(?:the )?next (?:song|track)|skip (?:this |the )?(?:song|track)|(?:nachstes|nachster) (?:lied|song|titel)|(?:chanson|piste|morceau) suivante?|(?:siguiente cancion|cancion siguiente)|proxima (?:musica|faixa)|(?:prossima canzone|prossimo brano|canzone successiva)`],
  ['previoustrack', 1, 1, `(?:play |go to )?(?:the )?previous (?:song|track)|(?:voriges|vorheriges|letztes) (?:lied)|(?:chanson|piste) precedente|(?:cancion anterior|anterior cancion)|musica anterior|canzone precedente`],
].map(([k, m, w, say]) => [k, m, w, new RegExp(`^(?:${say})$`)]);
const LOT = / ?\b(?:a lot|very far|far|much|viel|weit|beaucoup|mucho|muito|molto)(?= |$)/;
const PLEASE = "(?:please|bitte|por favor|s'il (?:te|vous) pla[iî]t|per favore|per piacere)";
const THANKS = new RegExp(`[,\\s]+${PLEASE}$`, 'i');
const FILLER = new RegExp(`^\\s*(?:${PLEASE}|ok(?:ay)?|hey|hi|hello|so|well|thanks?|thank you|danke|merci|gracias|grazie|obrigad[oa])\\s*$`, 'i');
const LEAD = /^\s*(?:and then|and|then|und dann|und|dann|et puis|et|puis|y luego|y|luego|e depois|e poi|e|depois|poi)\s+/i;
const AND = /\s+(?:and then|and|then|und dann|und|dann|et puis|et|puis|y luego|y|luego|e depois|e poi|e|depois|poi)\s+/gi;
/** Words a command starts with: after "type … and" they may be the next command or part of the text, so the AI decides. */
/** The end of an order that names a time: not for now, so not for the quick way. Folded words, without accents. */
const LATER = /\s(?:tomorrow|tonight|later|morgen(?: fruh| abend)?|spater|heute (?:abend|nacht)|demain|plus tard|ce soir|manana|mas tarde|esta noche|amanha|mais tarde|hoje a noite|domani|piu tardi|stasera|(?:at|um|gegen|a las?|as|alle) (?:noon|midnight|\d{1,2}(?:[:.h]\d{0,2})?(?: ?(?:am|pm|uhr|h|horas|o'?clock))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eins|zwei|drei|vier|funf|sechs|sieben|acht|neun|zehn|elf|zwolf)(?: (?:in the (?:morning|evening|afternoon)|uhr|o'?clock))?|(?:in|after|for|en|dans|em|tra|fra) (?:an?|half an?|\d{1,3}|two|three|five|ten|fifteen|twenty|thirty|einer?|zwei|drei|funf|zehn|une?|una?|uma?) (?:sec|second|min|minute|hour|day|week|sekunde|stunde|tag|woche|heure|jour|segundo|minuto|hora|dia|ora|giorno)[a-z]*|(?:on|every|am|jeden) (?:mon|tues|wednes|thurs|fri|satur|sun)days?|every (?:day|morning|evening|hour|week|\d+ \w+)|when (?:i|it|the) .+)$/;
const VERB = /^(?:press|hit|push|open|launch|close|click|tap|type|scroll|go|search|find|select|copy|paste|cut|save|send|delete|submit|wait|switch|reload|zoom|undo|drucke?|offne|klick|schliess|speicher|send|suche|appuie|ouvre|clique|ferme|envoie|cherche|pulsa|presiona|abre|haz|cierra|guarda|envia|busca|pressione|aperte|feche|salve|envie|premi|apri|clicca|chiudi|salva|invia|cerca)/;
const NOT_APP = /\b(and|then|to|with|in|on|the|a|an|my|it|this|that|these|those|new|another|all|again|over|first|second|third|last|next|previous|tab|window|folder|document|page|link|email|mail from|https?|www|und|der|die|das|den|dem|ein|eine|einen|mein|meine|meinen|mit|im|auf|et|le|la|les|un|une|mon|ma|mes|avec|dans|sur|el|los|las|una|mi|mis|con|en|os|as|um|uma|meu|minha|com|no|na|il|lo|gli|mio|mia|nel|nella|su)\b|[/\\]/;
const NOT_SEARCH = /\b(my|mine|our|this|that|these|those|here|it|files?|folders?|documents?|(?:e-?)?mails?|inbox|messages?|contacts?|downloads?|desktop|mein\w*|dies\w*|datei\w*|ordner|mon|ma|mes|ce|cet|cette|fichiers?|dossiers?|mi|mis|este|esta|archivos?|carpetas?|correos?|meus?|minhas?|arquivos?|pastas?|mio|mia|miei|questo|questa|cartell[ae])\b|\bon [\w.]+$|:/;
const WHERE = /^(?:the |an? )?(?:first|second|third|fourth|last|next|previous|top|bottom|upper|lower|left|right|other|same|big|small|blue|red|green|yellow|black|white|grey|gray|orange|image|picture|video|photo|result|arrow)\b|\b(?:that|which|where|under|above|below|beside|behind|near|and|then)\b|\b(?:in|on|at|from) the\b|^(?:here|there|it|this|that|button|link|icon|tab)$|^(?:hier|ici|la|aqui|qui|erste\w*|zweite\w*|letzte\w*|premier\w*|deuxieme|dernier\w*|primer\w*|segund\w*|ultim\w*|second[oa]|prim[oa])\b|\b(?:und|et|y|e)\b|\s(?:is|are|was|were|isn't|aren't|ist|sind|est|sont|es|son)\b|^(?:not|nicht|pas|no)\b/;
const FILE = /\.(?:pdf|docx?|xlsx?|pptx?|txt|md|csv|zip|png|jpe?g|gif|mp[34]|mov|html?|js|py|json|app|exe|dmg|key|pages|numbers|rtf|log|xml|sh)$/i;
function combo(text, platform) {
  let t = fold(text).replace(/^(?:the|die|den|das|la|le|el|il) /, '').replace(/ (?:key|taste)$/, '').replace(/\s*\+\s*/g, '+').replace(/ plus /g, '+').replace(/-/g, '+');
  if (platform !== 'darwin' && /^(?:the )?(?:windows|win)(?: key)?$/.test(t)) return 'win';
  for (const k of Object.keys(KEYS)) if (k.includes(' ') && (t === k || t.endsWith(`+${k}`) || t.endsWith(` ${k}`))) t = t.slice(0, -k.length) + KEYS[k];
  const parts = t.split(/[+\s]+/).filter(Boolean); if (!parts.length) return '';
  if (parts.length > 1 && parts[parts.length - 2] === 'f' && NUM[parts[parts.length - 1]]) parts.splice(-2, 2, `f${NUM[parts[parts.length - 1]]}`);
  const last = KEYS[parts[parts.length - 1]] || parts[parts.length - 1];
  const mods = parts.slice(0, -1).map((m) => (m === 'primary' ? (platform === 'darwin' ? 'cmd' : 'ctrl') : /^win(?:dows)?$/.test(m) ? (platform === 'darwin' ? '' : 'win') : MOD[m]));
  return NAMED.test(last) && mods.every(Boolean) && new Set(mods).size === mods.length ? [...mods, last].join('+') : '';
}
/**
 * After "type": words that speak of a text instead of being one. "Type a reply to Anna", "type my name", "type it again", "type something nice" are jobs; "type the answer is 42" and "type hello world" are the text itself.
 */
const KINDS = 'repl(?:y|ies)|answers?|responses?|(?:e-?)?mails?|messages?|letters?|notes?|texts?|comments?|posts?|poems?|stor(?:y|ies)|summar(?:y|ies)|lists?|sentences?|paragraphs?|lines?|names?|address(?:es)?|numbers?|dates?|passwords?|codes?|titles?|headlines?|captions?|descriptions?|translations?|tables?|essays?|articles?|reports?|invitations?|apolog(?:y|ies)|greetings?|jokes?|recipes?|speech(?:es)?|scripts?|formulas?|links?|following|same|antwort|nachricht|brief|notiz|kommentar|beitrag|gedicht|geschichte|zusammenfassung|liste|satz|absatz|zeile|namen?|adresse|nummer|datum|passwort|titel|ubersetzung|tabelle|einladung|entschuldigung|reponse|courriel|lettre|texte|commentaire|poeme|histoire|resume|phrase|paragraphe|ligne|nom|prenom|numero|date|mot de passe|titre|traduction|tableau|respuesta|correo|mensaje|carta|texto|nota|comentario|poema|historia|resumen|lista|frase|parrafo|linea|nombre|direccion|fecha|contrasena|titulo|traduccion|tabla|resposta|mensagem|comentario|resumo|paragrafo|linha|nome|endereco|data|senha|traducao|tabela|risposta|messaggio|lettera|testo|commento|poesia|storia|riassunto|elenco|riga|indirizzo|traduzione|tabella';
const ABOUT = new RegExp([
  String.raw`^(?:an?|the|my|your|our|his|her|their|another|some|\d+|a few|two|three|four|five|six|ten|several|zwei|drei|vier|funf|ein paar|deux|trois|quatre|cinq|dos|tres|cuatro|cinco|eine?[nrms]?|d(?:er|ie|as|en|em)|mein\p{L}*|dein\p{L}*|sein\p{L}*|ihr\p{L}*|un[ae]?|l[ae]s?|l'|el|los|mon|ma|mes|ton|ta|sa|son|mi|mis|tu|su|um|uma|o|a|meu|minha|uno|il|lo|(?:il |la )?mi[oa]) ?(?:[\p{L}'-]+ ){0,3}?(?:${KINDS})\b(?! (?:is|are|was|were|has|have|had|will|can|must|ist|sind|war|lautet|est|sont|es|son|e|sao|sono)\b)`,
  String.raw`^(?:it|this|that|these|those|them|everything|all|es|das|alles|ca|cela|tout|esto|eso|todo|isso|tudo|questo|tutto)(?:$| (?:all|again|once|in|into|up|out|down|as|without|with|here|there|for|faster|slower|properly|noch|nochmal|neu|ab|hier|dort|ohne|mit|als|encore|ici|sans|avec|otra|de nuevo|aqui|sin|con|como|di nuovo|qui|senza)\b)`,
  String.raw`^(?:faster|slower|again|more (?:slowly|quickly|carefully)|properly|correctly|quickly|slowly|carefully|schneller|langsamer|noch ?(?:ein)?mal|plus (?:vite|lentement)|encore|mas (?:rapido|lento|despacio)|otra vez|de nuevo|mais (?:rapido|devagar)|piu (?:veloce|lentamente|piano)|di nuovo)\b`,
  String.raw`^(?:the|this|that|it|all|everything|das|alles) .*\b(?:again|once more|one more time|noch ?(?:ein)?mal)$|^up \p{L}`,
  String.raw`^(?:something|anything|whatever|what (?:i|we|you|he|she|they)|etwas|was ich|irgendwas|quelque chose|ce que|algo|lo que|qualcosa|quello che|into|in (?:my|this|that|here)|dans|ins?|im)\b`,
  String.raw`\b(?:in|into|ins|im|in das|in die|dans le|dans la|en el|en la|no|na|nel|nella) (?:the |my |this )?(?:\p{L}+ ){0,2}(?:field|box|form|search bar|window|cell|chat|document|feld|formular|fenster|suchfeld|champ|formulaire|campo|formulario|casella|modulo)$`,
].join('|'), 'u');
/** What is looked for in the world and not on the page in front: "find flights", "find synonyms", "find someone who …", "find Anna's number". */
const WORLD = /^(?:some|any|every|no)(?:one|body|thing|where)\b|^(?:better|cheaper|nicer|stronger|earlier|later|shorter|longer|bigger|smaller|larger|easier|faster|newer|closer|simpler|fewer|higher|lower|warmer|quieter|safer|funnier|lighter|softer|clearer|nearby|similar|free|time|out|peace|work|help|ways?|friends?|people|directions|news|flights?|hotels?|restaurants?|cafes?|tickets?|trains?|buses|shops?|stores?|jobs?|flats?|apartments?|houses?|doctors?|dentists?|pharmac(?:y|ies)|synonyms?|examples?|ideas?|gifts?|presents?|recipes?|places?|things|reviews?|(?:some )?(?:pictures?|photos?|images?|videos?|songs?|music|movies|films))\b|['’]s \p{L}|\s(?:nearby|near|online|around|for|about|instead|please)\b/iu;
/** "Google is down again", "Google Docs": that speaks of Google. "Google is it going to rain" looks for it. */
const OF_GOOGLE = /^(?:is|are|was|were|has|had|have|can|could|will|would|does|did|says?|said|wants?|knows?|thinks?|makes?|made|owns?|bought|keeps?|shows?|showed|stopped|crash(?:es|ed)|works?|tells?|gives?|changed|released|launched|gets?|got|looks?|seems?|never|always|still|just|and|or|\p{L}+n['’]t)(?!\p{L})(?! (?:it|there|he|she|they|we|i|you)\b)|^(?:maps?|docs?|sheets?|slides?|drive|calendar|translate|photos?|earth|play|chrome|meet|account|search)(?:$| (?:is|are|was|has|can|does|did|keeps?|shows?|works?|\p{L}+n['’]t)(?!\p{L}))/iu;
/** Marks that are spoken while somebody dictates: "open bracket", "Klammer auf". */
const MARK = /^(?:(?:round|square|curly|double|single) )?(?:quotes?|quotations?(?: marks?)?|brackets?|parenthes[ie]s|parens?|braces?|klammern?|anfuhrungszeichen|comillas|parentesis|corchetes?|guillemets?|parentheses?|crochets?|aspas|parenteses|virgolette|parentesi)$/;
/** Is it written like a name, every word of it with a large letter or a number ("Affinity Designer", "Age of Empires", "iTerm2")? In German every noun is. */
const LOOKS = (s) => { const w = String(s).split(/\s+/).filter((x) => !/^(?:of|for|the|and|de|du|la|le|der|die|das|von|by|&|-)$/.test(x)); return w.length > 0 && w.every((x) => /[\p{Lu}\p{N}.]/u.test(x)); };
/** "example dot com slash news" → example.com/news; '' when it is not an address. */
function address(text) {
  const t = String(text).trim().replace(/[.!?]+$/, '').replace(/\s+(?:dot|punkt|point|punto|ponto)\s+/gi, '.').replace(/\s+(?:slash|schrägstrich|barra)\s+/gi, '/');
  if (/^(?:https?:\/\/)?(?:localhost|(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?!$|[:/])|(?=$|[:/]))){4})(?::\d{1,5})?(?:\/\S*)?$/i.test(t)) return t; // this computer, or one in the house
  return /^(?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:\/\S*)?$/i.test(t) && !FILE.test(t) ? t : '';
}
const bare = (s) => { const m = /^(?:"([^"]+)"|“([^”]+)”|„([^“”]+)[“”]|«\s*([^»]+?)\s*»)$/.exec(s.trim()); return m ? m[1] || m[2] || m[3] || m[4] : ''; };

/**
 * One part → { steps, free } or null. `free`: it ends in words of the user's own, which may go on. `has(name)`: the app of this computer with that name, or ''. Where that is known, a name nobody knows and that is
 * not written like one ("open wide", "run faster") is no app; on Windows the Store has apps that only the system knows, so there it is `unsure` and looked up before anything is done.
 */
function one(part, platform, has = null) {
  const mac = platform === 'darwin'; const raw = lead(part.trim()).replace(/^(open|öffne|ouvre|abre|abra|apri|press|click|scroll|close)\s+\1\s+/i, '$1 '); let m;
  const type = /^(?:type|tippe|tape|teclea|digite|digita)\s+(.+)$/is.exec(raw);
  if (type) { const q = bare(type[1]); if (!q && (/^["“„«]/.test(type[1]) || ABOUT.test(fold(type[1].replace(THANKS, ''))))) return null; return q ? { steps: [{ action: 'type', text: q }] } : /^(?:auf|sur|en|em|su)\s/i.test(type[1]) ? null : { free: 'type', steps: [{ action: 'type', text: type[1] }] }; }
  const own = raw.replace(THANKS, '').replace(/^¿|^¡/, '').trim(); // for commands that end in the user's own words: "click Buy now"
  const t = tail(own).trim(); const f = fold(t); if (!f) return null;
  // Several times: only for keys and scrolling, never for words.
  if ((m = /^(.+?),? (?:(\d{1,2}|\p{L}+) ?(?:times|mal|fois|veces|vezes|volte)|(twice|thrice))$/iu.exec(t))) {
    const n = m[3] ? (/^tw/i.test(m[3]) ? 2 : 3) : Number(m[2]) || NUM[fold(m[2])]; const r = n >= 1 && n <= MAX ? one(m[1], platform, has) : null;
    if (r && r.steps.every((x) => ['key', 'scroll'].includes(x.action) && x.combo === r.steps[0].combo)) return { steps: Array.from({ length: n }, () => r.steps.map((x) => ({ ...x }))).flat() };
    return null;
  }
  for (const [combo, onMac, elsewhere, say] of SOUND) if (say.test(f)) return { steps: Array.from({ length: mac ? onMac : elsewhere }, () => ({ action: 'key', combo })) };
  for (const c of T) if (c.say.test(f)) return { steps: [{ action: 'key', combo: mac ? c.m : c.w, ...(c.elsewhere ? { elsewhere: c.elsewhere[mac ? 0 : 1] } : {}) }] };
  const s = f.replace(LITTLE, '').replace(LOT, '').trim(); const down = DOWN.test(s);
  if (down || UP.test(s)) return { steps: [{ action: 'scroll', dy: (down ? 1 : -1) * (LITTLE.test(f) ? 5 : LOT.test(f) ? 60 : 15) }] };
  if ((m = /^wait(?: (?:for )?(?:(\d+(?:\.\d+)?|[a-z]+) ?(?:s|sec|seconds?)?))?$/.exec(f))) { const n = m[1] ? Number(m[1]) || NUM[m[1]] || (/^a$/.test(m[1]) ? 1 : 0) : 1; return n && n <= 60 ? { steps: [{ action: 'wait', ms: Math.round(n * 1000), full: true }] } : null; }
  // A web address, in the browser in front.
  if ((m = /^(?:go to|visit|navigate to|browse to|take me to|show me|bring up|pull up|open(?: up)?|geh(?:e)? (?:zu|auf)|öffne|va(?:s)? (?:sur|à)|ouvre|ve a|ir a|abre|abra|vai (?:para|a|su)|vá para|apri)\s+(.+)$/i.exec(t)) && address(m[1]) && !/^open\s+https?:/i.test(t)) return { steps: [{ action: 'key', combo: mac ? 'cmd+l' : 'ctrl+l', web: true }, { action: 'type', text: address(m[1]) }, { action: 'key', combo: 'return' }] };
  if (LATER.test(f) && opening(t, platform, has)) return null; // "open Spotify at six" is a plan, no app of that name
  const o = opening(t, platform, has); const guess = (name) => (!has || has(name) ? {} : platform === 'win32' ? { unsure: true } : null);
  if (o && o.inside) return { steps: site(o.site, platform, o.inside) };
  if (o && o.alone && !guess(o.app)) return null; if (o && o.app) return { ...(o.sure ? {} : { free: 'open' }), steps: [{ action: 'open', app: o.app, ...(o.site ? { site: o.site } : {}), ...(o.alone ? guess(o.app) : {}) }] };
  if (o) { // a name nobody here knows
    const { name } = o; if ((o.said && !o.suffix) || NOT_APP.test(fold(name)) || (FILE.test(name) && !/\.(?:app|exe)$/i.test(name)) || address(name) || name.length < 2 || name.split(/\s+/).length > 5 || MARK.test(fold(name))) return null;
    const g = LOOKS(name) ? {} : guess(name); return g && { free: 'open', steps: [{ action: 'open', app: name, ...g }] };
  }
  if ((m = /^(?:press|hit|push|drück(?:e|en)?|appuie[rz]? sur|pulsa|presiona|pressione|aperte|premi)\s+(.+)$/i.exec(t))) {
    const c = combo(m[1], platform); if (c) return { steps: [{ action: 'key', combo: c }] };
    const b = /^(?:the\s+)?(.+?)\s+button$/i.exec(m[1]); return b ? click(b[1]) : null;
  }
  if ((m = /^(?:click|tap|klick(?:e|en)?|clique[rz]?|haz clic|hacer clic|clica(?:r)?|clicca|fai clic)(?:\s+(?:on|auf|sur|en|sobre|em|su))?\s+(.+)$/i.exec(own))) return click(m[1]);
  // Words on the page in front.
  if ((m = /^find\s+(?:the\s+(?:words?|text)\s+)?(.+?)(\s+(?:on|in)\s+(?:this|the)\s+page)?$/i.exec(own)) || (m = /^(?:suche|finde)\s+(?:(?:das wort|den text)\s+)?(.+?)(\s+auf (?:der|dieser) seite)$/i.exec(own)) || (m = /^(?:cherche|trouve)\s+(?:le mot\s+)?(.+?)(\s+(?:dans|sur) (?:la|cette) page)$/i.exec(own)) || (m = /^(?:busca|encuentra)\s+(?:la palabra\s+)?(.+?)(\s+en (?:la|esta) página)$/i.exec(own)) || (m = /^(?:procure|busque|encontre)\s+(?:a palavra\s+)?(.+?)(\s+n(?:a|esta) página)$/i.exec(own)) || (m = /^(?:cerca|trova)\s+(?:la parola\s+)?(.+?)(\s+(?:nella|in questa) pagina)$/i.exec(own))) {
    const q = bare(m[1]); const plain = m[2] || /^find the (?:words?|text) /i.test(own) || (m[1].split(/\s+/).length <= 2 && !/^(?:the|an?|my|me|out|some|all|every|cheap\w*|best|good|more|what|who|how|where|when|it|this|that|new|our|his|her|their)\b/i.test(m[1]));
    return q || (plain && (m[2] || /^find the (?:words?|text) /i.test(own) || !WORLD.test(m[1]))) ? { ...(q || m[2] ? {} : { free: 'find' }), steps: [{ action: 'key', combo: mac ? 'cmd+f' : 'ctrl+f' }, { action: 'type', text: q || m[1] }] } : null;
  }
  if ((m = /^(?:search (?:(?:the web|the internet|online|google) )?for|search (?:the web|online)|google|such(?:e|en)? (?:im (?:web|internet) )?nach|(?:re)?cherche[rz]?(?: sur (?:internet|le web|google))?|busca(?:r)?(?: en (?:internet|google|la web))?|pesquis(?:a|e|ar)(?: (?:na internet|no google))?(?: por)?|cerca(?: (?:su internet|in rete|su google))?)\s+(.+)$/i.exec(own))) {
    const q = bare(m[1]); if (!q && (NOT_SEARCH.test(fold(m[1])) || (/^google\s/i.test(own) && OF_GOOGLE.test(m[1])))) return null;
    return { ...(q ? {} : { free: 'search' }), steps: [{ action: 'key', combo: mac ? 'cmd+l' : 'ctrl+l', web: true }, { action: 'type', text: q || m[1] }, { action: 'key', combo: 'return' }] };
  }
  return null;
}
/** A web site in a new tab, so the page the user has open stays: in the browser named, or the person's own one. */
function site(at, platform, browser = 'browser') { const mac = platform === 'darwin'; return [...(browser ? [{ action: 'open', app: browser }] : []), { action: 'key', combo: mac ? 'cmd+t' : 'ctrl+t', web: true }, { action: 'type', text: at }, { action: 'key', combo: 'return' }]; }
function click(text) {
  const q = bare(text); if (q) return { steps: [{ action: 'click', name: q }] };
  if (/^(?:next|previous|first|last)$/i.test(text.trim().replace(/^the\s+/i, '').replace(/\s+(?:button|link)$/i, ''))) return { free: 'click', steps: [{ action: 'click', name: text.trim().replace(/^the\s+/i, '').replace(/\s+(?:button|link)$/i, '') }] }; // that is what it says on the button
  const name = text.trim().replace(/^(?:(?:on|the|auf|den|die|das|le|la|el|o|a|il|lo)\s+|l['’])/i, '').replace(/\s+(?:button|link|icon|checkbox|check box|tab|menu|field|knopf|schaltfläche|bouton|lien|botón|enlace|botão|pulsante)$/i, '').replace(/^(?:button|link|bouton|botón|botão|pulsante|knopf)\s+/i, '');
  return !name || name.split(/\s+/).length > 5 || WHERE.test(fold(text)) || WHERE.test(fold(name)) ? null : { free: 'click', steps: [{ action: 'click', name }] };
}

/** A part, or two joined by "and": the longest reading where every piece is a command wins. */
function understand(part, platform, has, depth = 0) {
  const whole = one(part, platform, has); if (whole && !whole.free) return whole;
  const joins = /["“„«]/.test(part) || depth > 8 ? [] : [...part.matchAll(AND)];
  for (const j of joins.reverse()) {
    const right = one(part.slice(j.index + j[0].length), platform, has); if (!right) continue;
    const left = understand(part.slice(0, j.index), platform, has, depth + 1); if (left) return { free: right.free, steps: [...left.steps, ...right.steps] };
  }
  if (!whole || !joins.length) return whole;
  return whole.free === 'type' && !joins.some((j) => VERB.test(fold(part.slice(j.index + j[0].length)))) ? whole : null;
}
function read(line, platform, has = null) {
  let text = lead(String(line || '').trim()).replace(/[.!]$/, '');
  if (!/^\s*type\b|[,;]\s*(?:then |and )?type\b/i.test(text)) text = text.replace(/([^\s"”])[.!]\s+(?=\S)/g, '$1, ').replace(THANKS, ''); // speech puts a full stop between two commands
  const parts = text.match(/(?:"[^"]*"|“[^”]*”|„[^“”]*[“”]|«[^»]*»|[^,;"“„«])+/g);
  if (!parts || parts.length > 12) return null;
  const steps = []; let free = '';
  for (const [i, p] of parts.entries()) {
    if (parts.length > 1 && (FILLER.test(p) || tail(`x ${p.trim()}`) === 'x')) continue; // "…, per favore?"
    const r = understand(i ? p.replace(LEAD, '') : p, platform, has); if (!r) return null;
    steps.push(...r.steps); free = r.free || '';
  }
  // "Open the browser and go to YouTube": a new tab in the browser just opened. A search after a site means that site's own search: a job for the AI.
  for (let i = 1; i < steps.length; i++) {
    const s = steps[i]; const before = steps[i - 1];
    if (s.site && before.action === 'open' && isBrowserName(before.app)) steps.splice(i, 1, ...site(s.site, platform, ''));
    else if (s.web && /\+l$/.test(s.combo) && steps.slice(0, i).some((x) => x.site || x.web)) return null;
    else if (s.web && /\+l$/.test(s.combo) && before.action === 'open' && isBrowserName(before.app)) steps[i] = { ...s, combo: s.combo.replace(/l$/, 't') };
  }
  return steps.length && steps.length <= MAX ? { steps, free } : null;
}
/** The steps, or null when a part is not a simple command. Commas inside quotes belong to the text. */
function parse(line, platform = process.platform, has = null) { const r = read(line, platform, has); return r && r.steps; }
/**
 * Words that mean the page or the selection as well as a text that has just been written: "make it bigger", "copy it", "redo it". Right after such a text the AI decides.
 */
const OF_TEXT = /^(?:make (?:it|that|this|the text) (?:a (?:bit|little) )?(?:bigger|larger|smaller|softer)|(?:copy|cut|redo) (?:it|that|this)|(?:mach(?:e)? (?:es|das|den text) )?(?:etwas )?(?:grosser|kleiner)|vergrossern|verkleinern|kopier(?:e)? (?:das|es)|schneide (?:das|es) aus|copie[rz]? (?:ca|cela|isso)|agrandis|refais|copialo|cortalo|recortalo|rehazlo|ingrandisci|rimpicciolisci)$/;
const ofText = (line) => OF_TEXT.test(fold(tail(lead(String(line || '').trim().replace(/[.!?]+$/, ''))).replace(THANKS, '')));
/** Does this order want something written? */
const WRITES = /(?<![\p{L}\p{M}])(?:write|writing|rewrite|draft|compose|letter|e-?mail|mail|message|post|text|poem|story|essay|article|caption|headline|speech|summar\p{L}*|translat\p{L}*|reply|answer|repl\p{L}*|invitation|schreib\p{L}*|verfass\p{L}*|formulier\p{L}*|brief|nachricht|beitrag|gedicht|geschichte|zusammenfass\p{L}*|übersetz\p{L}*|antwort\p{L}*|écri\p{L}*|rédige\p{L}*|lettre|poème|histoire|résum\p{L}*|tradui\p{L}*|répon\p{L}*|escrib\p{L}*|redacta\p{L}*|carta|correo|mensaje|poema|cuento|resum\p{L}*|traduc\p{L}*|respond\p{L}*|escrev\p{L}*|mensagem|scriv\p{L}*|lettera|messaggio|riassum\p{L}*)(?![\p{L}\p{M}])|লেখ|লিখ|চিঠি|কবিতা|অনুবাদ|लिख|पत्र|कविता|अनुवाद|اكتب|رسالة|قصيدة|ترجم|напиш|письмо|перевед|напис/iu;
const writes = (text) => WRITES.test(String(text || '').normalize('NFC'));
/** How sure it is that a spoken line is whole: 'whole' (a fixed command), 'open' (more words could follow: a name, a search), or ''. */
function heard(line, platform = process.platform) { const r = isAgain(line) ? { free: '' } : read(line, platform); return !r ? '' : r.free ? 'open' : 'whole'; }
/** "again", "repeat that": the last command once more. */
/** "Find a stronger word" and "find synonyms" mean the text that was just written; "find Miller on this page" never does. */
const searches = (line) => /^\W*find\s/i.test(lead(String(line || '').trim())) && !/\b(?:on|in) (?:this|the) page\W*$|^\W*find the (?:words?|text) /i.test(line);
const isAgain = (line) => AGAIN.test(fold(tail(lead(String(line || '').trim().replace(/[.!?]+$/, ''))).replace(THANKS, '')));
module.exports = { parse, heard, isAgain, ofText, writes, searches, fold, site };
