package com.zevoralabs.otto.ui.components

import android.animation.ValueAnimator
import androidx.annotation.DrawableRes
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R

/** The ten painted pieces in drawable-nodpi (docs/engineering/ART.md), with their shape. */
enum class ArtPiece(@DrawableRes val res: Int, val ratio: Float) {
    HeroScale(R.drawable.art_hero_scale, 3f / 2f),
    Bench(R.drawable.art_bench, 4f / 5f),
    ScaleRest(R.drawable.art_scale_rest, 1f),
    Pouches(R.drawable.art_pouches, 1f),
    Handover(R.drawable.art_handover, 1f),
    Slips(R.drawable.art_slips, 1f),
    Stools(R.drawable.art_stools, 1f),
    Chai(R.drawable.art_chai, 1f),
    Bead(R.drawable.art_bead, 1f),
    Touchstone(R.drawable.art_touchstone, 1f),
}

/** Widths per moment: beside a line of text, an empty state, a whole-screen moment. */
object ArtWidth {
    val Spot = 72.dp
    val Empty = 160.dp
    val Moment = 220.dp
}

private val EaseOut = CubicBezierEasing(0.22f, 1f, 0.36f, 1f)

/**
 * One of Otto's illustrations. Always decoration (contentDescription null): the words next to it say what it means.
 * Fades and rises into place in 280 ms, unless the phone has animations off or turned down to nothing.
 */
@Composable
fun Art(piece: ArtPiece, modifier: Modifier = Modifier, width: Dp = ArtWidth.Empty, enter: Boolean = true) {
    val animate = enter && ValueAnimator.areAnimatorsEnabled()
    val shown = remember(piece) { Animatable(if (animate) 0f else 1f) }
    if (animate) LaunchedEffect(piece) { shown.animateTo(1f, tween(durationMillis = 280, delayMillis = 40, easing = EaseOut)) }
    Image(
        painter = painterResource(piece.res),
        contentDescription = null,
        contentScale = ContentScale.Fit,
        modifier = modifier
            .width(width)
            .aspectRatio(piece.ratio)
            .graphicsLayer {
                val p = shown.value
                alpha = p
                translationY = (1f - p) * 10.dp.toPx()
            },
    )
}
