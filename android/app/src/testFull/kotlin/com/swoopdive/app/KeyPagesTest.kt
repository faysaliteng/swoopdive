package com.swoopdive.app

import com.swoopdive.app.core.Services
import org.junit.Assert.*
import org.junit.Test

class KeyPagesTest {
    @Test fun `every service with an address of its own says where its key comes from`() {
        assertEquals(Services.all.filter { it.url.isNotEmpty() }.map { it.id }, KEY_PAGES.keys.toList()); assertTrue(KEY_PAGES.values.all { it.startsWith("https://") })
    }
}
