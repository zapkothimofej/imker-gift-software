package imker.android

import org.junit.Assert.*
import org.junit.Test

class MotionTest {
    @Test
    fun dockTravel() {
        for (i in 0..2) for (j in 0..2) {
            assertEquals(0, Motion.travel(i, j, true))
            assertEquals(
                when (kotlin.math.abs(i - j)) {
                    0 -> 0
                    1 -> 205
                    else -> 245
                },
                Motion.travel(i, j, false),
            )
        }
    }

    @Test
    fun reviewTimeline() {
        assertEquals(0f, Motion.fraction(70f, 210, Motion.reveal, 70), 0f)
        assertTrue(Motion.fraction(80f, 210, Motion.reveal, 70) > 0)
        assertEquals(0f, Motion.fraction(80f, 210, Motion.reveal, 90), 0f)
        assertEquals(1f, Motion.fraction(165f, 165, Motion.cssInOut), 0f)
        assertEquals(1f, Motion.fraction(280f, 210, Motion.reveal, 70), 0f)
        assertEquals(1f, Motion.fraction(290f, 290, Motion.lines), 0f)
        assertEquals(1f, Motion.fraction(300f, 210, Motion.reveal, 90), 0f)
    }

    @Test
    fun samplesTravelFromCentreToEdges() {
        val history = FloatArray(5)
        for (i in 0..5) {
            val bars = waveFrame(history, if (i == 0) 1f else 0f)
            assertEquals(bars, bars.reversed())
            if (i < 5) assertEquals(1f - .85f * i * i / 16f, bars[4 + i], .0001f)
            else assertTrue(bars.all { it == 0f })
        }
    }
}
