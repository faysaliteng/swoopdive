package com.swoopdive.app.core

import java.text.Normalizer

/**
 * Small things that people say to somebody beside them: "are you there?", "say that again", "what are you doing?", "never mind", "what can you do?", "what time is it?",
 * "hide yourself". They are answered at once, on the phone; no AI is asked and a running job is not disturbed. Only whole sentences count: "say that again in German to
 * Kim" stays a job. The sentences are those of app/lib/everyday.js.
 */
object Everyday {
    enum class What { THERE, AGAIN, NEVER, HELP, DOING, TIME, DAY, HIDE }
    class Asked(val what: What, val lang: String)

    private val SAID = linkedMapOf(
        "en" to listOf(
            """are you (?:still )?(?:there|here|awake|listening|with me)|do you hear me|can you hear me|where are you|come back|show yourself|wake up""",
            """(?:please )?(?:(?:can|could) you )?say (?:that|it|this)(?: again| once more| one more time)(?: please)?|(?:please )?repeat what you (?:just )?said|(?:sorry )?what (?:did you (?:just )?say|was that)|come again|i didn't (?:catch|hear|get) that""",
            """never ?mind|forget it|forget about it|doesn't matter|it doesn't matter|leave it|drop it|not now""",
            """help|help me please|what can you do(?: for me)?|what do you do|how do you work|how does this work|what can i (?:say|ask)(?: you)?""",
            """(?:so )?what are you (?:doing|working on)(?: right now| now| there| at the moment)?|how far are you|how is it going|how's it going|are you done(?: yet)?|are you finished(?: yet)?|how much longer|how long (?:will it|does it|is it going to|will that) take|what's (?:the )?status|status""",
            """what time is it(?: now)?|what's the time|tell me the time""",
            """what day is (?:it|today)(?: today)?|what's the date(?: today)?|what date is it(?: today)?|what is today's date""",
            """(?:hide|go away|disappear)(?: yourself| your (?:box|bar|window)| the (?:box|bar))?(?: please| for now)?""",
        ),
        "de" to listOf(
            """bist du (?:noch )?(?:da|wach)|horst du mich|wo bist du|komm zuruck|zeig dich|wach auf""",
            """(?:sag|sage) (?:das|es) (?:noch ?mal|nochmal|noch einmal)(?: bitte)?|was hast du (?:gerade )?gesagt|wie bitte""",
            """schon gut|vergiss es|egal|macht nichts|lass es|lass gut sein|jetzt nicht""",
            """hilfe|was kannst du(?: alles)?(?: fur mich tun)?|wie funktioniert das|was kann ich (?:sagen|fragen)""",
            """was machst du(?: gerade| da| jetzt)?|woran arbeitest du(?: gerade)?|wie weit bist du|bist du (?:schon )?fertig|wie lange (?:dauert (?:es|das)|brauchst du)(?: noch)?""",
            """wie ?viel uhr ist es|wie spat ist es""",
            """welcher tag ist heute|welches datum (?:ist|haben wir)(?: heute)?|den wievielten haben wir(?: heute)?""",
            """(?:versteck dich|verschwinde|geh weg|blend dich aus)(?: bitte)?""",
        ),
        "fr" to listOf(
            """tu es (?:la|toujours la)|es tu la|tu m'entends|ou es tu|reviens|montre toi|reveille toi""",
            """redis(?: le| ca| moi ca)?(?: s'il te plait)?|qu'est ce que tu as dit|qu'as tu dit|tu as dit quoi|pardon""",
            """laisse tomber|oublie(?: ca)?|ce n'est pas grave|c'est pas grave|tant pis|pas maintenant""",
            """aide|aide moi|que sais tu faire|qu'est ce que tu (?:sais|peux) faire|que peux tu faire|comment ca marche""",
            """qu'est ce que tu fais|que fais tu|tu fais quoi|ou en es tu|tu en es ou|tu as (?:fini|termine)|as tu (?:fini|termine)|ca prend combien de temps""",
            """quelle heure est il|il est quelle heure""",
            """quel jour (?:sommes nous|on est|est ce)|on est quel jour|quelle est la date""",
            """cache toi|va t'en|disparais""",
        ),
        "es" to listOf(
            """(?:sigues|estas) (?:ahi|aqui)|me oyes|me escuchas|donde estas|vuelve|muestrate|despierta""",
            """(?:dilo otra vez|dilo de nuevo)(?: por favor)?|que (?:has dicho|dijiste)|como dices""",
            """olvidalo|no importa|dejalo|da igual|ahora no""",
            """ayuda|ayudame|que (?:puedes|sabes) hacer|como funciona(?: esto)?""",
            """que estas haciendo|que haces|en que trabajas|como vas|por donde vas|has terminado|ya terminaste|cuanto (?:falta|tarda)""",
            """que hora es""",
            """que dia es(?: hoy)?|que fecha es(?: hoy)?""",
            """escondete|ocultate|vete""",
        ),
        "pt" to listOf(
            """(?:voce )?(?:ainda )?esta (?:ai|aqui)|(?:voce )?me ouve|(?:voce )?esta me ouvindo|onde (?:voce )?esta|apareca|acorde""",
            """(?:diga (?:isso )?de novo|fale de novo)(?: por favor)?|o que (?:voce )?disse""",
            """deixa pra la|deixe pra la|esquece|esqueca isso|nao importa|tanto faz|agora nao""",
            """ajuda|me ajude|o que (?:voce )?(?:pode|sabe|consegue) fazer|como (?:isso )?funciona""",
            """o que (?:voce )?esta fazendo|como (?:vai|esta indo)|ja terminou|(?:voce )?terminou|quanto (?:falta|demora)""",
            """que horas sao""",
            """que dia e hoje|qual e a data(?: de hoje)?""",
            """esconda se|se esconda|va embora""",
        ),
        "it" to listOf(
            """ci sei(?: ancora)?|sei (?:li|qui)|mi senti|dove sei|torna|mostrati|svegliati""",
            """(?:dillo di nuovo|dillo ancora)(?: per favore)?|(?:che )?cosa hai detto|come hai detto""",
            """lascia (?:stare|perdere)|non importa|dimenticalo|fa niente|non adesso""",
            """aiuto|aiutami|(?:che )?cosa (?:sai|puoi) fare|come funziona""",
            """(?:che )?cosa stai facendo|che fai|a che punto sei|hai finito|quanto (?:manca|ci vuole)""",
            """che ore? (?:sono|e)""",
            """che giorno e(?: oggi)?|qual e la data(?: di oggi)?""",
            """nasconditi|vattene|sparisci""",
        ),
        "hi" to listOf(
            """(?:क्या )?(?:तुम|आप) (?:यहाँ |यहां |वहाँ |वहां )?(?:हो|हैं)|(?:क्या )?(?:तुम|आप) (?:मुझे )?सुन (?:रहे हो|रहे हैं)|कहाँ हो|कहां हो|वापस आओ|जागो""",
            """(?:फिर से|दोबारा|एक बार और) (?:बोलो|बोलिए|कहो|कहिए|बताओ|बताइए)|(?:तुमने|आपने) क्या कहा|क्या कहा""",
            """रहने दो|रहने दीजिए|छोड़ो|जाने दो|कोई बात नहीं|अभी नहीं""",
            """मदद|मदद करो|(?:तुम|आप) क्या (?:कर सकते हो|कर सकते हैं)|यह कैसे काम करता है""",
            """(?:तुम |आप )?क्या कर रहे (?:हो|हैं)|काम कितना हुआ|(?:काम )?हो गया(?: क्या)?|कितना समय लगेगा""",
            """कितने बजे हैं|(?:अभी )?समय क्या (?:है|हुआ है)|टाइम क्या (?:है|हुआ है)""",
            """आज (?:कौन सा दिन|क्या तारीख|कौन सी तारीख) है""",
            """छिप जाओ|छुप जाओ|चले जाओ""",
        ),
        "bn" to listOf(
            """(?:তুমি|আপনি) (?:কি )?(?:আছো|আছ|আছেন)|(?:তুমি |আপনি )?(?:আমাকে |আমার কথা )?শুনতে (?:পাচ্ছো|পাচ্ছ|পাচ্ছেন)|কোথায় (?:তুমি|আপনি)|ফিরে এসো|জাগো""",
            """(?:আবার|আরেকবার|আর একবার) (?:বলো|বল|বলুন)|(?:তুমি |আপনি )?কী (?:বললে|বললেন)|(?:তুমি |আপনি )?কি (?:বললে|বললেন)""",
            """থাক|বাদ দাও|বাদ দিন|ছেড়ে দাও|কোনো ব্যাপার না|এখন না""",
            """সাহায্য|সাহায্য করো|(?:তুমি |আপনি )?(?:কী কী|কি কি|কী|কি) (?:করতে )?(?:পারো|পারেন|করতে পারো|করতে পারেন)""",
            """(?:তুমি |আপনি )?(?:এখন )?(?:কী|কি) (?:করছো|করছ|করছেন)|কতদূর হলো|(?:কাজ )?শেষ হয়েছে|কতক্ষণ লাগবে""",
            """(?:এখন )?কয়টা বাজে|(?:এখন )?কটা বাজে|সময় কত""",
            """আজ (?:কী|কি) বার|আজ কত তারিখ|আজকের তারিখ (?:কত|কী|কি)""",
            """লুকিয়ে যাও|লুকাও|চলে যাও""",
        ),
    )
    private val LIST = SAID.map { (lang, l) -> lang to l.map { Regex("^(?:${Normalizer.normalize(it, Normalizer.Form.NFC)})$") } }

    fun asked(text: String): Asked? {
        val t = Spoken.flat(text); if (t.isEmpty() || t.length > 80) return null
        for ((lang, l) in LIST) { val i = l.indexOfFirst { it.matches(t) }; if (i >= 0) return Asked(What.entries[i], lang) }
        return null
    }

    /** [now]: what the hands do in this moment, "" when no job runs. [time], [day]: as the phone writes them. */
    class State(val working: Boolean, val now: String, val steps: Int, val minutes: Int, val last: String, val time: String, val day: String)
    fun answer(a: Asked, s: State): String {
        val w = SAY[a.lang] ?: SAY.getValue("en")
        return when (a.what) {
            What.THERE -> w[0]; What.AGAIN -> s.last.ifEmpty { w[1] }; What.NEVER -> w[2]; What.HELP -> w[3]; What.TIME -> s.time; What.DAY -> s.day; What.HIDE -> w[4]
            What.DOING -> if (!s.working) w[5] else listOf(s.now.trimEnd('.', ' '), w[6].format(s.steps, s.minutes)).filter { it.isNotEmpty() }.joinToString(". ")
        }
    }
    /** there · nothing said yet · never mind · help · hides · nothing runs · how far it is */
    private val SAY = mapOf(
        "en" to listOf("Yes, I am here.", "I have not said anything yet.", "All right.", "I use this phone for you. Tell me what to do, such as “answer the last message from Kim” or “set an alarm for seven”. Say “stop” to end a job, “pause” and “go on”, “new session” to begin afresh, “remember that …”, “speak slower”, or “open your settings”.", "I am gone from the screen. You find me in the app.", "Nothing is running. Tell me what to do.", "%1\$d steps so far, in %2\$d min."),
        "de" to listOf("Ja, ich bin da.", "Ich habe noch nichts gesagt.", "In Ordnung.", "Ich bediene dieses Handy für dich. Sag mir, was ich tun soll, zum Beispiel „beantworte die letzte Nachricht von Kim“ oder „stell einen Wecker auf sieben“. Sag „Stopp“, „Pause“ und „mach weiter“ oder „neue Sitzung“.", "Ich bin vom Bildschirm verschwunden. Du findest mich in der App.", "Gerade läuft nichts. Sag mir, was ich tun soll.", "Bisher %1\$d Schritte, in %2\$d min."),
        "fr" to listOf("Oui, je suis là.", "Je n'ai encore rien dit.", "D'accord.", "J'utilise ce téléphone pour vous. Dites-moi quoi faire, par exemple « réponds au dernier message de Kim ». Dites « stop », « pause » et « continue » ou « nouvelle session ».", "J'ai quitté l'écran. Vous me trouvez dans l'application.", "Rien ne tourne. Dites-moi quoi faire.", "%1\$d étapes jusqu'ici, en %2\$d min."),
        "es" to listOf("Sí, aquí estoy.", "Todavía no he dicho nada.", "De acuerdo.", "Manejo este teléfono por ti. Dime qué hacer, por ejemplo «responde al último mensaje de Kim». Di «para», «pausa» y «sigue» o «nueva sesión».", "Ya no estoy en la pantalla. Me encuentras en la aplicación.", "No hay nada en marcha. Dime qué hacer.", "%1\$d pasos hasta ahora, en %2\$d min."),
        "pt" to listOf("Sim, estou aqui.", "Ainda não disse nada.", "Tudo bem.", "Eu uso este telefone por você. Diga o que fazer, por exemplo “responda à última mensagem da Kim”. Diga “pare”, “pausa” e “continue” ou “nova sessão”.", "Saí da tela. Você me encontra no aplicativo.", "Nada está em andamento. Diga o que devo fazer.", "%1\$d passos até agora, em %2\$d min."),
        "it" to listOf("Sì, sono qui.", "Non ho ancora detto niente.", "Va bene.", "Uso questo telefono per te. Dimmi cosa fare, per esempio «rispondi all’ultimo messaggio di Kim». Di’ «ferma», «pausa» e «continua» o «nuova sessione».", "Sono sparito dallo schermo. Mi trovi nell’app.", "Non è in corso niente. Dimmi cosa fare.", "%1\$d passi finora, in %2\$d min."),
        "hi" to listOf("हाँ, मैं यहाँ हूँ।", "मैंने अभी तक कुछ नहीं कहा।", "ठीक है।", "मैं आपके लिए यह फ़ोन चलाता हूँ। बताइए क्या करना है, जैसे “किम के आख़िरी मैसेज का जवाब दो”। कहिए “रुको”, “जारी रखो” या “नया सेशन”।", "मैं स्क्रीन से हट गया। मैं ऐप में मिलूँगा।", "अभी कुछ नहीं चल रहा। बताइए, क्या करना है।", "अब तक %1\$d कदम, %2\$d मिनट में।"),
        "bn" to listOf("হ্যাঁ, আমি আছি।", "আমি এখনও কিছু বলিনি।", "ঠিক আছে।", "আমি আপনার হয়ে এই ফোন চালাই। কী করতে হবে বলুন, যেমন “কিমের শেষ মেসেজের উত্তর দাও”। বলুন “থামো”, “চালিয়ে যাও” বা “নতুন সেশন”।", "আমি স্ক্রিন থেকে সরে গেলাম। অ্যাপে আমাকে পাবেন।", "এখন কিছু চলছে না। কী করতে হবে বলুন।", "এখন পর্যন্ত %1\$dটি ধাপ, %2\$d মিনিটে।"),
    )
}
