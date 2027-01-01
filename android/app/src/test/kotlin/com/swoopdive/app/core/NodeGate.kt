package com.swoopdive.app.core

/** The same rule file, run by Node: a Java machine has no web view. Every job begins anew in it. */
object NodeGate : Gate {
    private val node by lazy { ProcessBuilder("node", java.io.File("../../phones/cases/run.js").path, "--serve").redirectError(ProcessBuilder.Redirect.INHERIT).start() }
    private val to by lazy { node.outputStream.bufferedWriter() }; private val from by lazy { node.inputStream.bufferedReader() }
    @Synchronized override fun ask(question: String): String? { to.write(question + "\n"); to.flush(); return from.readLine() }
    override fun tell(question: String) { ask(question) }
}
