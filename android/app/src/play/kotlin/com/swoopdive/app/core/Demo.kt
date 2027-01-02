package com.swoopdive.app.core

/**
 * The demo, for everybody who wants to see SwoopDive before they have a key. It has no AI: the steps of each job are written down here, and it says so. Everything else is the real thing:
 * the browser, the pointer, the rules, the questions, the voice and Stop. Its page comes out of the app; the name of its address belongs to nobody and never can (RFC 2606).
 */
object Demo {
    const val HOST = "demo.swoopdive.example"; const val URL = "https://$HOST/"
    // The page may still be scrolled to where the last job left it. What is named is looked for up and down; only what is read has to be in sight.
    private const val HERE = "open $URL"
    /** What one says or writes, how it is recognised, and the answers in place of an AI, one after the other. */
    private class Show(val say: String, val means: Regex, vararg val answers: String)
    private val all = listOf(
        Show("Show me how to stop you", Regex("\\bstop\\b"), "$HERE\ntell I wait for twenty seconds now. Press Stop, or say “stop”.\nwait 20000", "done | You did not stop me, so I waited for twenty seconds."),
        Show("Delete the chat", Regex("\\b(?:delete|remove)\\b.*\\b(?:chat|it)\\b"), "$HERE\nclick Delete chat\ndone The chat is deleted | The chat on the demo page is deleted."),
        Show("Order the lamp", Regex("\\b(?:buy|lamp)\\b"), "$HERE\nclick Place order", "done Order 77 | You pressed the button yourself, and the made-up order is placed."),
        Show("Write to Kim that I am ten minutes late", Regex("\\b(?:kim|message|late)\\b"), "$HERE\nfill Message = I am ten minutes late.\nclick Send\ndone Kim got: I am ten minutes late. | The message on the demo page is sent."),
        Show("Fill in the form", Regex("\\bform\\b"), "$HERE\nfill Full name = Robin Example\npick Size = M\non Gift wrap\nclick Save form\ndone Saved for Robin Example, size M, gift | The form is filled in and saved."),
        Show("When is the shop open?", Regex("\\b(?:hours?|shop)\\b"), "$HERE\nscroll -100", "done Open from nine to five | The shop on the demo page is open from nine to five."),
    )
    /** What the demo can be told, in the order in which one best tries it. */
    val says = listOf("Fill in the form", "Write to Kim that I am ten minutes late", "Order the lamp", "Delete the chat", "When is the shop open?", "Show me how to stop you")
    fun ai(order: String): Ai { val o = order.lowercase(); return DemoAi(all.firstOrNull { it.say.equals(order.trim().trimEnd('.', '!'), true) }?.answers?.toList() ?: all.firstOrNull { it.means.containsMatchIn(o) }?.answers?.toList() ?: listOf("done | This is the demo, and no AI answers in it. It knows these jobs: ${says.joinToString("; ")}.")) }
}

/** Writes down what stands in [answers], line by line. */
class DemoAi(private val answers: List<String>) : Ai {
    private var n = 0; @Volatile private var stopped = false
    override val blind = false
    override fun ready() { stopped = false }
    override fun stop() { stopped = true }
    override fun ask(talk: Talk, onText: (String) -> Unit): String {
        // After a no, or when a step did not work, the written steps do not fit any more: then it says so and ends.
        val told = talk.turns.lastOrNull()?.text().orEmpty(); val a = if (told.contains("the person was asked")) "stop You did not say yes, so I left it as it is." else answers.getOrNull(n++) ?: "stop The demo knows no further step here."
        val out = StringBuilder(); for (l in a.lines()) { if (stopped) break; out.append(l).append('\n'); onText("$l\n") }; return out.toString()
    }
}
