package com.zevoralabs.otto.ui.format

/**
 * A hallmarking trip's whole minutes as days and hours for display ("1 d 3 h"). The minutes come
 * from the API; this only splits them. Hours are rounded to the nearest hour, so 26 h 40 min shows
 * as 1 day 3 hours.
 */
object Turnaround {
    data class Parts(val days: Long, val hours: Long)

    fun parts(minutes: Long): Parts {
        val totalHours = (maxOf(0L, minutes) + 30) / 60
        return Parts(totalHours / 24, totalHours % 24)
    }
}
