package com.zevoralabs.otto.ui.format

import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Dates for display. Month and day names follow the app language; digits stay ASCII because
 * java.time keeps its standard decimal style unless asked otherwise (numbers never change
 * with language).
 */
object Dates {
    private fun locale(): Locale = Locale.getDefault()

    /** No-break spaces, so "1 Dec, 17:09" never splits into "1" and "Dec, 17:09" at a line end. */
    private fun String.keep(): String = replace(' ', '\u00A0')

    private val ISO_DAY = Regex("\\b(\\d{4}-\\d{2}-\\d{2})(T[0-9:.]+(Z|[+-]\\d{2}:\\d{2})?)?\\b")

    /**
     * Dates written into a server title ("Re-plan L2 Stone-set bangles: Ravi by 2026-12-09") shown
     * as the reader's day ("Wed 9 Dec"). Only for display; the text sent to anyone is not changed.
     */
    fun inText(text: String): String = ISO_DAY.replace(text) { m -> day(m.groupValues[1]) }

    /** "2026-12-05" -> "Fri 5 Dec". */
    fun day(iso: String?): String {
        val date = iso?.let { runCatching { LocalDate.parse(it.take(10)) }.getOrNull() } ?: return iso ?: ""
        return date.format(DateTimeFormatter.ofPattern("EEE d MMM", locale())).keep()
    }

    /** A moment from the API ("2026-12-09T18:33:52Z") as the day it was on this phone: "Thu 10 Dec" in India. */
    fun dayOf(iso: String?): String {
        val time = iso?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() } ?: return day(iso)
        return day(time.atZoneSameInstant(ZoneId.systemDefault()).toLocalDate().toString())
    }

    /** "2026-12-05" -> "Fri" if within a week, else "5 Dec". For "Due Fri". */
    fun dayShort(iso: String?): String {
        val date = iso?.let { runCatching { LocalDate.parse(it.take(10)) }.getOrNull() } ?: return iso ?: ""
        val days = java.time.temporal.ChronoUnit.DAYS.between(LocalDate.now(), date)
        val pattern = if (days in 0..6) "EEE" else "d MMM"
        return date.format(DateTimeFormatter.ofPattern(pattern, locale())).keep()
    }

    /** ISO time with offset -> "Tue 2 Dec · 10:15" in the phone's zone. */
    fun dayTime(iso: String?): String {
        val time = iso?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() } ?: return iso ?: ""
        val local = time.atZoneSameInstant(ZoneId.systemDefault())
        val pattern = if (local.toLocalDate() == LocalDate.now()) "HH:mm" else "d MMM, HH:mm"
        return local.format(DateTimeFormatter.ofPattern(pattern, locale())).keep()
    }

    /** Epoch millis -> "10:42" today, otherwise "2 Dec 10:42". */
    fun updated(millis: Long): String {
        val zoned = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault())
        val pattern = if (zoned.toLocalDate() == LocalDate.now()) "HH:mm" else "d MMM HH:mm"
        return zoned.format(DateTimeFormatter.ofPattern(pattern, locale())).keep()
    }

    fun todayLong(): String = LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE, d MMMM", locale()))
}
