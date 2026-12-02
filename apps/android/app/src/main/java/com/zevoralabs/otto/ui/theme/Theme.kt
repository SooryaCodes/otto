package com.zevoralabs.otto.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.annotation.FontRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zevoralabs.otto.R

/** Tokens from docs/engineering/DESIGN.md. Warm neutrals, ink, one gold data hue, status colours for status only. */
object OttoColors {
    val Ground = Color(0xFFF6F3EE)
    val Surface = Color(0xFFFFFFFF)
    val Surface2 = Color(0xFFEFEAE2)
    val Surface3 = Color(0xFFE6DFD3)
    val Ink = Color(0xFF1C140B)
    val Ink2 = Color(0xFF5F574D)
    val Ink3 = Color(0xFF948B7F)
    val Gold = Color(0xFFA8812A)
    val GoldDeep = Color(0xFF7A5A16)
    val GoldWash = Color(0xFFF3EAD6)
    val Good = Color(0xFF3E7A55)
    val Watch = Color(0xFFB07A12)
    val Bad = Color(0xFFB4412F)
    val OnInk = Color(0xFFF6F3EE)
}

object OttoShapes {
    val Card = androidx.compose.foundation.shape.RoundedCornerShape(20.dp)
    val Row = androidx.compose.foundation.shape.RoundedCornerShape(14.dp)
    val Round = androidx.compose.foundation.shape.RoundedCornerShape(percent = 50)
}

@OptIn(ExperimentalTextApi::class)
private fun geist(weight: FontWeight) = Font(
    R.font.geist,
    weight = weight,
    variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight)),
)

/** Geist (variable) for everything readable. Scripts it lacks fall back to the phone's Noto fonts. */
val Geist = FontFamily(
    geist(FontWeight.Normal),
    geist(FontWeight.Medium),
    geist(FontWeight.SemiBold),
    geist(FontWeight.Bold),
)

@OptIn(ExperimentalTextApi::class)
private fun anek(@FontRes res: Int, weight: FontWeight) = Font(
    res,
    weight = weight,
    variationSettings = FontVariation.Settings(FontVariation.weight(weight.weight), FontVariation.width(100f)),
)

private fun anekFamily(@FontRes res: Int) = FontFamily(anek(res, FontWeight.Medium), anek(res, FontWeight.SemiBold))

/**
 * Anek (Ek Type, made for Indian scripts) for the screen's one big figure, page titles and a
 * person's name. Every Anek script font carries the same Latin letters and figures, so a title
 * in the app's language and a name typed in English sit in one face.
 */
val AnekLatin = anekFamily(R.font.anek_latin)
private val AnekMalayalam = anekFamily(R.font.anek_malayalam)
private val AnekTamil = anekFamily(R.font.anek_tamil)
private val AnekBangla = anekFamily(R.font.anek_bangla)
private val AnekDevanagari = anekFamily(R.font.anek_devanagari)

/** The Anek face for the app's language. Only that one file is loaded. */
fun anekFor(language: String?): FontFamily = when (language) {
    "ml" -> AnekMalayalam
    "ta" -> AnekTamil
    "bn" -> AnekBangla
    "hi" -> AnekDevanagari
    else -> AnekLatin
}

/** Tabular figures so weights line up in lists. */
private const val TNUM = "tnum"

/** Indic titles need room above and below for vowel signs and conjuncts. */
private fun titleStyle(language: String?) = TextStyle(
    fontFamily = anekFor(language),
    fontWeight = FontWeight.SemiBold,
    fontSize = 28.sp,
    lineHeight = if (anekFor(language) == AnekLatin) 34.sp else 40.sp,
)

private val LocalTitle = staticCompositionLocalOf { titleStyle("en") }

object OttoType {
    /** The screen's one big number. Figures never change with language, so always Anek Latin. */
    val Figure = TextStyle(
        fontFamily = AnekLatin,
        fontWeight = FontWeight.SemiBold,
        fontSize = 48.sp,
        lineHeight = 56.sp,
        fontFeatureSettings = TNUM,
    )

    /** Page title, a person's name, a dialog title: Anek in the app's language. */
    val Title: TextStyle
        @Composable @ReadOnlyComposable
        get() = LocalTitle.current
    val Heading = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 18.sp, lineHeight = 24.sp, fontFeatureSettings = TNUM)
    val Body = TextStyle(fontFamily = Geist, fontSize = 16.sp, lineHeight = 22.sp, fontFeatureSettings = TNUM)
    val BodyStrong = Body.copy(fontWeight = FontWeight.Medium)
    val Note = TextStyle(fontFamily = Geist, fontSize = 14.sp, lineHeight = 19.sp, color = OttoColors.Ink2, fontFeatureSettings = TNUM)
    val Label = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, lineHeight = 20.sp)
    val Small = TextStyle(fontFamily = Geist, fontSize = 12.sp, lineHeight = 16.sp, color = OttoColors.Ink2)
}

private val scheme = lightColorScheme(
    primary = OttoColors.Ink,
    onPrimary = OttoColors.OnInk,
    primaryContainer = OttoColors.Surface2,
    onPrimaryContainer = OttoColors.Ink,
    secondary = OttoColors.GoldDeep,
    onSecondary = OttoColors.Surface,
    secondaryContainer = OttoColors.Surface3,
    onSecondaryContainer = OttoColors.Ink,
    tertiary = OttoColors.Gold,
    background = OttoColors.Ground,
    onBackground = OttoColors.Ink,
    surface = OttoColors.Ground,
    onSurface = OttoColors.Ink,
    surfaceVariant = OttoColors.Surface2,
    onSurfaceVariant = OttoColors.Ink2,
    surfaceContainerLowest = OttoColors.Surface,
    surfaceContainerLow = OttoColors.Surface,
    surfaceContainer = OttoColors.Surface,
    surfaceContainerHigh = OttoColors.Surface,
    surfaceContainerHighest = OttoColors.Surface2,
    outline = OttoColors.Ink3,
    outlineVariant = OttoColors.Surface2,
    error = OttoColors.Bad,
    onError = OttoColors.Surface,
)

private val base = Typography()
private fun TextStyle.geist() = copy(fontFamily = Geist)

private fun typography(title: TextStyle) = Typography(
    displayLarge = base.displayLarge.copy(fontFamily = AnekLatin),
    displayMedium = base.displayMedium.copy(fontFamily = AnekLatin),
    displaySmall = base.displaySmall.copy(fontFamily = AnekLatin),
    headlineLarge = base.headlineLarge.copy(fontFamily = title.fontFamily),
    headlineMedium = base.headlineMedium.copy(fontFamily = title.fontFamily),
    headlineSmall = title,
    titleLarge = OttoType.Heading.copy(fontSize = 20.sp),
    titleMedium = OttoType.BodyStrong,
    titleSmall = base.titleSmall.geist(),
    bodyLarge = OttoType.Body,
    bodyMedium = OttoType.Note.copy(color = androidx.compose.ui.graphics.Color.Unspecified),
    bodySmall = OttoType.Small.copy(color = androidx.compose.ui.graphics.Color.Unspecified),
    labelLarge = OttoType.Label,
    labelMedium = base.labelMedium.geist(),
    labelSmall = base.labelSmall.geist(),
)

@Composable
fun OttoTheme(content: @Composable () -> Unit) {
    // The activity's locale is the app's language (AppCompat per-app languages), so titles follow it.
    val language = LocalConfiguration.current.locales[0]?.language
    val title = remember(language) { titleStyle(language) }
    val typography = remember(title) { typography(title) }
    CompositionLocalProvider(LocalTitle provides title) {
        MaterialTheme(colorScheme = scheme, typography = typography, content = content)
    }
}
