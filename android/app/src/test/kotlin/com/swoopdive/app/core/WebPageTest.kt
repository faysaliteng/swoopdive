package com.swoopdive.app.core

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

/** What becomes of an answer of phones/page.js. That the answers are right is looked at in real browsers (phones/test). */
class WebPageTest {
    private val page = """{"v":1,"ok":true,"url":"https://shop.example/basket","host":"shop.example","title":"Your basket","w":400,"h":800,"marks":["changed"],"black":[{"l":10,"t":100,"r":390,"b":130,"why":"secret"}],"nodes":[
        {"id":0,"up":-1,"kind":"page","l":0,"t":0,"r":400,"b":800,"ref":"","scroll":{"x":0,"mostX":0,"y":0,"mostY":900}},{"id":1,"up":0,"kind":"heading","name":"Your basket","l":10,"t":10,"r":390,"b":40,"ref":"1.0"},
        {"id":2,"up":0,"kind":"field","name":"Town","value":"Graz","focused":true,"l":10,"t":50,"r":390,"b":80,"ref":"1.1"},{"id":3,"up":0,"kind":"secret","secret":"card","name":"Card number","filled":true,"l":10,"t":100,"r":390,"b":130,"ref":"1.2"},
        {"id":4,"up":0,"kind":"part","l":0,"t":140,"r":400,"b":300,"ref":"1.3","scroll":{"x":0,"mostX":0,"y":50,"mostY":50}},{"id":5,"up":4,"kind":"link","name":"Paid lamp","marks":["ad"],"l":10,"t":150,"r":100,"b":170,"ref":"1.3.0"},
        {"id":6,"up":0,"kind":"button","name":"Order","l":10,"t":310,"r":210,"b":350,"ref":"1.4","at":[20,330]},{"id":7,"up":0,"kind":"button","name":"Under","marks":["covered"],"l":10,"t":360,"r":210,"b":390,"ref":"1.5"},{"id":8,"up":0,"kind":"frame","site":"other.example","name":"Press me, says the page","l":10,"t":400,"r":210,"b":490,"ref":"1.6"},
        {"id":9,"up":0,"kind":"check","name":"Gift","on":"part","l":10,"t":500,"r":210,"b":530,"ref":"1.7"},{"id":10,"up":0,"kind":"pick","name":"Country","value":"Italy","options":["Austria","Italy"],"l":10,"t":540,"r":210,"b":570,"ref":"1.8"}]}"""
    private val area = Area(0, 100, 800, 1700); private fun given(s: String) = JSONObject.quote(s)
    private val p = WebPage.of(given(page), area)!!; private val s = ScreenReader.read(Reading(800, 1800, "SwoopDive", emptyList(), web = p))
    private fun thing(n: String) = s.things.single { it.name == n }

    @Test fun `places are those of the screen, and the site is the app`() {
        assertEquals(Area(20, 200, 780, 260), thing("Town").area); assertEquals("shop.example", s.pkg); assertEquals("Your basket", s.title); assertEquals(thing("Town"), s.focus); assertEquals("Graz", thing("Town").value)
        assertTrue(s.main!!.forward); assertFalse(s.main!!.backward); assertEquals(4, thing("Paid lamp").holder); assertEquals(0, thing("Order").holder)
    }
    @Test fun `a secret says only that it is filled in, and no picture shows it`() { val t = thing("Card number"); assertEquals(Kind.PASSWORD, t.kind); assertEquals("(filled in, not shown)", t.value); assertTrue(p.black!!.single().let { it.l <= 20 && it.t <= 300 && it.r >= 780 && it.b >= 360 }) }
    @Test fun `no picture where one pays, or when nobody knows what is on it`() { assertNull(WebPage.of(given(page.replace("[\"changed\"]", "[\"pay\"]")), area)!!.black); assertNull(WebPage.of(given(page.replace(Regex("\"black\":\\[.*?]"), "\"black\":\"all\"")), area)!!.black) }
    @Test fun `what is covered, an advertisement or another site's is not pressed`() {
        assertNotNull(p.refuses(thing("Under").node)); assertNotNull(p.refuses(thing("Paid lamp").node)); assertNull(p.refuses(thing("Paid lamp").node, named = true)); assertNull(p.refuses(thing("Order").node)); assertEquals(Pt(40, 760), Pt(thing("Order").x, thing("Order").y))
        val f = s.things.single { "other.example" in it.name }; assertNotNull(p.refuses(f.node)); assertFalse("the words of the page are not ours", s.things.any { "says the page" in it.line })
    }
    @Test fun `the place right before a tap is that of the screen, and another thing gets none`() {
        val r = p.refs[6]!!; fun now(s: String) = p.now(given("{\"v\":1,$s}"), r)
        assertEquals(Pt(220, 800), now("\"ok\":true,\"kind\":\"button\",\"name\":\"Order\",\"l\":10,\"t\":330,\"r\":210,\"b\":370")); assertEquals(Pt(40, 760), now("\"ok\":true,\"kind\":\"button\",\"name\":\"Order\",\"at\":[20,330],\"l\":10,\"t\":330,\"r\":210,\"b\":370"))
        for (s in listOf("\"ok\":false,\"why\":\"gone\"", "\"ok\":true,\"kind\":\"button\",\"name\":\"Pay\",\"l\":10,\"t\":330,\"r\":210,\"b\":370", "\"ok\":true,\"kind\":\"link\",\"name\":\"Order\",\"l\":1,\"t\":1,\"r\":2,\"b\":2", "\"ok\":true,\"kind\":\"button\",\"name\":\"Order\",\"marks\":[\"covered\"],\"l\":1,\"t\":1,\"r\":2,\"b\":2")) assertNull(s, now(s)); assertNull(p.now(null, r))
    }
    @Test fun `a field for a day is known by its form, and a long list gives all it has`() {
        val d = WebPage.of(given(page.replace("\"name\":\"Town\",", "\"name\":\"Town\",\"form\":\"date\",\"state\":\"a day, written like 2027-01-31\",")), area)!!; assertTrue(d.refs[2]!!.formed); assertFalse(d.refs[6]!!.formed); assertTrue(d.things.single { it.name == "Town" }.line, "2027-01-31" in d.things.single { it.name == "Town" }.line)
        assertEquals(listOf("Austria", "Italy"), WebScript.options(given("{\"v\":1,\"ok\":true,\"options\":[\"Austria\",\"Italy\"]}"))); assertEquals(emptyList<String>(), WebScript.options(null))
    }
    @Test fun `what is no answer is no page`() { for (x in listOf(null, "null", "", "\"\"", "{}", given("{\"v\":2,\"ok\":true,\"nodes\":[]}"), given("{\"v\":1,\"ok\":false,\"why\":\"error\"}"), given("{\"v\":1,\"ok\":true}"))) assertNull("$x", WebPage.of(x, area)) }
    @Test fun `words go to the page only as words`() {
        val js = WebScript("PAGE", "ACT"); val q = js.write(p.refs[2]!!, "a\"); alert(1); (\"\u2028"); assertTrue(q, q.startsWith("(ACT)(PAGE,{")); val o = JSONObject(q.removePrefix("(ACT)(PAGE,").removeSuffix(")")); assertEquals("a\"); alert(1); (\"\u2028", o.getString("text")); assertEquals("1.1", o.getString("ref")); assertEquals("Town", o.getString("name")); assertFalse('\u2028' in q)
        assertNull(WebScript.why(JSONObject("{\"v\":1,\"ok\":true}"))); assertNotNull(WebScript.why(null)); assertTrue(WebScript.why(JSONObject("{\"v\":1,\"ok\":false,\"why\":\"kept\",\"value\":\"ABC\"}"))!!.contains("ABC"))
    }
}
