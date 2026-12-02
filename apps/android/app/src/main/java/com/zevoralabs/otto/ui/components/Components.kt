package com.zevoralabs.otto.ui.components

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.LocalContentColor
import androidx.compose.ui.unit.sp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.local.QueueState
import com.zevoralabs.otto.data.model.Risk
import com.zevoralabs.otto.data.model.WeighingStatus
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.format.WeightText
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType

val ScreenPadding = 20.dp
val SectionGap = 32.dp

/** Round icon buttons (back, settings, "?"): 48 dp, the smallest comfortable tap on a cheap phone. */
val RoundButtonSize = 48.dp

/** Screen title on the ground: optional round back button, an Anek title, at most one short note. */
@Composable
fun ScreenTitle(
    title: String,
    modifier: Modifier = Modifier,
    note: String? = null,
    onBack: (() -> Unit)? = null,
    action: (@Composable () -> Unit)? = null,
) {
    Column(
        modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(horizontal = ScreenPadding)
            .padding(top = 12.dp, bottom = 16.dp),
    ) {
        if (onBack != null) {
            RoundIconButton(R.drawable.ic_back, stringResource(R.string.action_back), onBack)
            Spacer(Modifier.height(12.dp))
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = OttoType.Title, color = OttoColors.Ink, modifier = Modifier.weight(1f))
            action?.invoke()
        }
        if (!note.isNullOrBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(note, style = OttoType.Note)
        }
    }
}

@Composable
fun RoundIconButton(@DrawableRes icon: Int, description: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(RoundButtonSize)
            .clip(CircleShape)
            .background(OttoColors.Surface2)
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(painterResource(icon), description, tint = OttoColors.Ink, modifier = Modifier.size(22.dp))
    }
}

/** White surface, 20 dp radius, no border, no shadow. */
@Composable
fun OttoCard(modifier: Modifier = Modifier, padding: Boolean = true, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(OttoShapes.Card)
            .background(OttoColors.Surface)
            .then(if (padding) Modifier.padding(20.dp) else Modifier),
        content = content,
    )
}

/**
 * A card's heading with an optional text button on the right. When both do not fit on one line
 * (long Malayalam or Tamil labels), the action drops under the heading instead of squeezing the
 * heading into a narrow column that breaks inside words.
 */
@Composable
fun CardHeading(text: String, actionLabel: String? = null, onAction: (() -> Unit)? = null) {
    if (actionLabel == null || onAction == null) {
        Text(text, style = OttoType.Heading, modifier = Modifier.fillMaxWidth())
        return
    }
    val gap = 12.dp
    Layout(
        content = {
            Text(text, style = OttoType.Heading)
            TextAction(actionLabel, onAction)
        },
        modifier = Modifier.fillMaxWidth(),
    ) { measurables, constraints ->
        val width = constraints.maxWidth
        val gapPx = gap.roundToPx()
        val inset = TextActionInset.roundToPx()
        val (heading, action) = measurables
        val actionWidth = action.maxIntrinsicWidth(constraints.maxHeight)
        val headingWidth = heading.maxIntrinsicWidth(constraints.maxHeight)
        if (headingWidth + gapPx + actionWidth <= width) {
            val h = heading.measure(Constraints(maxWidth = width - actionWidth - gapPx))
            val a = action.measure(Constraints(maxWidth = actionWidth))
            val height = maxOf(h.height, a.height)
            layout(width, height) {
                h.placeRelative(0, (height - h.height) / 2)
                a.placeRelative(width - a.width, (height - a.height) / 2)
            }
        } else {
            val h = heading.measure(Constraints(maxWidth = width))
            val a = action.measure(Constraints(maxWidth = width + inset))
            layout(width, h.height + a.height) {
                h.placeRelative(0, 0)
                // Pulled back by its own padding so the words line up with the heading.
                a.placeRelative(-inset, h.height)
            }
        }
    }
}

/** The one dark, full-round primary action on a screen. */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    @DrawableRes icon: Int? = null,
    enabled: Boolean = true,
    loading: Boolean = false,
) {
    Button(
        onClick = onClick,
        enabled = enabled && !loading,
        modifier = modifier.fillMaxWidth().height(52.dp),
        shape = OttoShapes.Round,
        contentPadding = ButtonPadding,
        colors = ButtonDefaults.buttonColors(
            containerColor = OttoColors.Ink,
            contentColor = OttoColors.OnInk,
            disabledContainerColor = OttoColors.Surface3,
            disabledContentColor = OttoColors.Ink3,
        ),
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(20.dp), color = OttoColors.OnInk, strokeWidth = 2.dp)
        } else {
            if (icon != null) {
                Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(10.dp))
            }
            ButtonLabel(text)
        }
    }
}

/** Secondary: surface-2 fill, ink text, full round, no outline. */
@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, @DrawableRes icon: Int? = null) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.height(52.dp),
        shape = OttoShapes.Round,
        contentPadding = ButtonPadding,
        colors = ButtonDefaults.buttonColors(
            containerColor = OttoColors.Surface2,
            contentColor = OttoColors.Ink,
            disabledContainerColor = OttoColors.Surface2,
            disabledContentColor = OttoColors.Ink3,
        ),
    ) {
        if (icon != null) {
            Icon(painterResource(icon), contentDescription = null, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(8.dp))
        }
        ButtonLabel(text)
    }
}

private val ButtonPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)

/**
 * One line, never broken inside a word: a long Malayalam or Tamil label ("അയയ്ക്കേണ്ട" on a half-width
 * button) steps down from 16 sp to as small as 12 sp before it would wrap.
 */
@Composable
private fun ButtonLabel(text: String) {
    BasicText(
        text,
        style = OttoType.Label.copy(color = LocalContentColor.current, textAlign = TextAlign.Center),
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        autoSize = TextAutoSize.StepBased(minFontSize = 12.sp, maxFontSize = OttoType.Label.fontSize, stepSize = 1.sp),
    )
}

/** A text action's own side padding. Pull a left-aligned one back by this so its words line up with the text above. */
val TextActionInset = 10.dp

/** Gold-deep text, no fill: "See all", "Why?", "Edit". */
@Composable
fun TextAction(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .clip(OttoShapes.Round)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = TextActionInset),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = OttoType.Label, color = if (enabled) OttoColors.GoldDeep else OttoColors.Ink3)
    }
}

/** "Why?" or "Details": opens the explanation in place. */
@Composable
fun Disclosure(label: String, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    var open by rememberSaveable { mutableStateOf(false) }
    Column(modifier) {
        // Pulled left by its own padding so the label lines up with the text above it.
        TextAction(label, { open = !open }, Modifier.offset(x = -TextActionInset))
        AnimatedVisibility(open) { Column(Modifier.padding(top = 4.dp), content = content) }
    }
}

/** An 8 dp dot in the status colour, then the word in ink. */
@Composable
fun StatusDot(color: Color, word: String, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(color))
        Spacer(Modifier.width(6.dp))
        // Two lines at most: one line clipped long Malayalam words ("... 80 ദിവസം" lost "ബാക്കി").
        Text(word, style = OttoType.Note.copy(color = OttoColors.Ink), maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun WeighingStatus(status: String?, queueState: String? = null, modifier: Modifier = Modifier) {
    val (color, word) = when {
        queueState == QueueState.WAITING -> OttoColors.Ink3 to stringResource(R.string.status_queued)
        queueState == QueueState.FAILED -> OttoColors.Bad to stringResource(R.string.status_failed)
        status == WeighingStatus.LOCKED -> OttoColors.Good to stringResource(R.string.status_locked)
        status == WeighingStatus.PENDING -> OttoColors.Watch to stringResource(R.string.status_pending)
        status == WeighingStatus.BLOCKED -> OttoColors.Bad to stringResource(R.string.status_blocked)
        status == WeighingStatus.DISPUTED -> OttoColors.Bad to stringResource(R.string.status_disputed)
        else -> OttoColors.Ink3 to (status ?: "")
    }
    StatusDot(color, word, modifier)
}

@Composable
fun RiskStatus(risk: String, dueDate: String? = null, closed: Boolean = false, modifier: Modifier = Modifier) {
    when {
        closed -> StatusDot(OttoColors.Ink3, stringResource(R.string.lots_closed), modifier)
        risk == Risk.LATE -> StatusDot(OttoColors.Bad, stringResource(R.string.risk_late), modifier)
        risk == Risk.WATCH -> StatusDot(
            OttoColors.Watch,
            dueDate?.let { stringResource(R.string.lot_due, Dates.dayShort(it)) } ?: stringResource(R.string.risk_watch),
            modifier,
        )
        else -> StatusDot(OttoColors.Good, stringResource(R.string.risk_on_track), modifier)
    }
}

@Composable
fun SimulatedTag(modifier: Modifier = Modifier) = StatusDot(OttoColors.Ink3, stringResource(R.string.simulated), modifier)

/** A weight with tabular figures and a smaller ink-2 unit after a thin space: "62.000 g". */
@Composable
fun Weight(raw: String?, modifier: Modifier = Modifier, style: TextStyle = OttoType.Heading, color: Color = OttoColors.Ink) {
    val missing = stringResource(R.string.no_weight)
    val digits = WeightText.digits(raw)
    val text = buildAnnotatedString {
        if (digits == null) {
            withStyle(SpanStyle(color = OttoColors.Ink3)) { append(missing) }
        } else {
            append(digits)
            withStyle(SpanStyle(fontSize = style.fontSize * 0.6f, color = OttoColors.Ink2)) { append(WeightText.SEPARATOR + WeightText.UNIT) }
        }
    }
    Text(text, modifier = modifier, style = style, color = color, maxLines = 1)
}

/** The screen's one big figure. */
@Composable
fun FigureWeight(raw: String?, modifier: Modifier = Modifier, color: Color = OttoColors.Ink) =
    Weight(raw, modifier, OttoType.Figure, color)

/** A list row: 64 dp, leading avatar or thumbnail, one main line and one note, value or action on the right. */
@Composable
fun ListRow(
    title: String,
    modifier: Modifier = Modifier,
    note: String? = null,
    onClick: (() -> Unit)? = null,
    selected: Boolean = false,
    leading: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
) {
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .clip(OttoShapes.Row)
            .background(if (selected) OttoColors.Surface3 else Color.Transparent)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 8.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (leading != null) {
            leading()
            Spacer(Modifier.width(14.dp))
        }
        Column(Modifier.weight(1f)) {
            Text(title, style = OttoType.BodyStrong, maxLines = 2, overflow = TextOverflow.Ellipsis)
            if (!note.isNullOrBlank()) {
                Spacer(Modifier.height(2.dp))
                Text(note, style = OttoType.Note, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }
        if (trailing != null) {
            Spacer(Modifier.width(12.dp))
            // Capped, so a long status ("അവന്റെ OK കാത്തിരിക്കുന്നു") wraps instead of squeezing the title and note.
            Box(Modifier.widthIn(max = 148.dp), contentAlignment = Alignment.CenterEnd) { trailing() }
        }
    }
}

/** Round avatar with the initial on a pale tint of the person's own, stable hue. */
@Composable
fun Avatar(name: String, modifier: Modifier = Modifier) {
    val hue = ((name.hashCode() % 360) + 360) % 360
    val tint = Color.hsl(hue.toFloat(), 0.45f, 0.90f)
    val ink = Color.hsl(hue.toFloat(), 0.45f, 0.28f)
    Box(modifier.size(44.dp).clip(CircleShape).background(tint), contentAlignment = Alignment.Center) {
        Text(name.trim().take(1).uppercase(), style = OttoType.Label, color = ink)
    }
}

/** Icon on a surface-2 disc, for rows without a person or a photo. */
@Composable
fun IconDisc(@DrawableRes icon: Int, modifier: Modifier = Modifier, background: Color = OttoColors.Surface2, tint: Color = OttoColors.Ink) {
    Box(modifier.size(44.dp).clip(CircleShape).background(background), contentAlignment = Alignment.Center) {
        Icon(painterResource(icon), null, tint = tint, modifier = Modifier.size(22.dp))
    }
}

/** Filter or choice chips: the chosen one on surface-3 with a gold mark, the rest on surface-2. They wrap. */
@Composable
fun <T> Chips(options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (value, label) ->
            val on = value == selected
            Row(
                Modifier
                    .heightIn(min = 44.dp)
                    .clip(OttoShapes.Round)
                    .background(if (on) OttoColors.Surface3 else OttoColors.Surface2)
                    .clickable(enabled = enabled, role = Role.RadioButton) { onSelect(value) }
                    .padding(horizontal = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (on) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(OttoColors.Gold))
                    Spacer(Modifier.width(8.dp))
                }
                Text(
                    label,
                    style = OttoType.Body.copy(fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal),
                    color = if (on) OttoColors.Ink else OttoColors.Ink2,
                    maxLines = 1,
                )
            }
        }
    }
}

/** Filled input on surface-2, 14 dp radius, no outline. */
@Composable
fun OttoField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    keyboardType: KeyboardType = KeyboardType.Text,
    password: Boolean = false,
    singleLine: Boolean = true,
    error: String? = null,
    placeholder: String? = null,
    enabled: Boolean = true,
) {
    TextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        modifier = modifier.fillMaxWidth(),
        enabled = enabled,
        singleLine = singleLine,
        isError = error != null,
        supportingText = error?.let { { Text(it, color = OttoColors.Bad) } },
        placeholder = placeholder?.let { { Text(it, color = OttoColors.Ink3) } },
        textStyle = OttoType.Body,
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
        visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None,
        shape = OttoShapes.Row,
        colors = TextFieldDefaults.colors(
            focusedContainerColor = OttoColors.Surface2,
            unfocusedContainerColor = OttoColors.Surface2,
            errorContainerColor = OttoColors.Surface2,
            focusedIndicatorColor = Color.Transparent,
            unfocusedIndicatorColor = Color.Transparent,
            errorIndicatorColor = Color.Transparent,
            focusedLabelColor = OttoColors.GoldDeep,
            unfocusedLabelColor = OttoColors.Ink2,
            cursorColor = OttoColors.Ink,
            disabledContainerColor = OttoColors.Surface2,
            disabledIndicatorColor = Color.Transparent,
            disabledTextColor = OttoColors.Ink2,
            disabledLabelColor = OttoColors.Ink3,
        ),
    )
}

/**
 * On: gold track, white thumb. Off: a stone track with an ink-3 thumb, so "off" still reads as a
 * switch on a white card (a white thumb on a pale track all but disappeared).
 */
@Composable
fun OttoSwitch(checked: Boolean, onCheckedChange: ((Boolean) -> Unit)?, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Switch(
        checked = checked,
        onCheckedChange = onCheckedChange,
        modifier = modifier,
        enabled = enabled,
        colors = SwitchDefaults.colors(
            checkedThumbColor = OttoColors.Surface,
            checkedTrackColor = OttoColors.Gold,
            checkedBorderColor = Color.Transparent,
            uncheckedThumbColor = OttoColors.Ink3,
            uncheckedTrackColor = OttoColors.Surface3,
            uncheckedBorderColor = Color.Transparent,
            disabledCheckedTrackColor = OttoColors.Gold.copy(alpha = 0.4f),
            disabledUncheckedTrackColor = OttoColors.Surface2,
            disabledUncheckedThumbColor = OttoColors.Ink3.copy(alpha = 0.5f),
        ),
    )
}

@Composable
fun FieldLabel(text: String) {
    Text(text, style = OttoType.Note, modifier = Modifier.padding(top = 8.dp, bottom = 2.dp))
}

@Composable
fun LoadingBox(modifier: Modifier = Modifier) {
    Box(modifier.fillMaxWidth().padding(48.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = OttoColors.Ink, strokeWidth = 2.dp)
    }
}

/** One sentence of what will appear here, and the action that makes it appear, with the piece of art for the moment. */
@Composable
fun EmptyState(
    text: String,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    art: ArtPiece? = null,
    artWidth: Dp = ArtWidth.Empty,
) {
    Column(modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        if (art != null) {
            Art(art, width = artWidth)
            Spacer(Modifier.height(12.dp))
        }
        Text(text, style = if (art != null) OttoType.Body else OttoType.Note, textAlign = TextAlign.Center, modifier = Modifier.padding(horizontal = 16.dp))
        if (actionLabel != null && onAction != null) TextAction(actionLabel, onAction)
    }
}

/** "Updated 10:42", or "Offline · saved 10:42" when the list came from the phone's copy. */
@Composable
fun UpdatedNote(state: LoadState.Ready<*>, modifier: Modifier = Modifier) {
    val time = Dates.updated(state.updatedAtMillis)
    Text(
        if (state.fromCache) stringResource(R.string.offline_saved_at, time) else stringResource(R.string.updated_at, time),
        modifier.fillMaxWidth().padding(vertical = 16.dp),
        style = OttoType.Small,
        textAlign = TextAlign.Center,
    )
}

/** Photo thumbnail placeholder (rounded 14 dp). */
@Composable
fun ThumbPlaceholder(modifier: Modifier = Modifier) {
    Box(modifier.size(48.dp).clip(OttoShapes.Row).background(OttoColors.Surface2), contentAlignment = Alignment.Center) {
        Icon(painterResource(R.drawable.ic_photo), null, tint = OttoColors.Ink3, modifier = Modifier.size(20.dp))
    }
}
