package com.zevoralabs.otto.ui.parties

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.GuardianProblem
import com.zevoralabs.otto.data.model.GuardianStatus
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.data.model.PrivacyNoticeText
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.OttoSwitch
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
import com.zevoralabs.otto.ui.components.TextActionInset
import com.zevoralabs.otto.ui.components.languageLabel
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType

/** A whole-row switch: title, optional note, and the switch on the right. Gold when on, no outline. */
@Composable
fun ToggleRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, note: String? = null) {
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 56.dp)
            .clip(OttoShapes.Row)
            .toggleable(value = checked, role = Role.Switch, onValueChange = onChange)
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = OttoType.BodyStrong)
            if (!note.isNullOrBlank()) Text(note, style = OttoType.Note)
        }
        Spacer(Modifier.width(12.dp))
        OttoSwitch(checked = checked, onCheckedChange = null)
    }
}

/** Pending, confirmed or refused, as a status dot and a word. */
@Composable
fun GuardianStatusDot(status: String?, modifier: Modifier = Modifier) = when (status) {
    GuardianStatus.CONFIRMED -> StatusDot(OttoColors.Good, stringResource(R.string.guardian_status_confirmed), modifier)
    GuardianStatus.REFUSED -> StatusDot(OttoColors.Bad, stringResource(R.string.guardian_status_refused), modifier)
    else -> StatusDot(OttoColors.Watch, stringResource(R.string.guardian_status_pending), modifier)
}

/**
 * The guardian's name and their own WhatsApp number, with the reason under the field it belongs to:
 * this app's own check, and the API's answer (GUARDIAN_NEEDED `details.problems`) while the fields
 * are as they were sent.
 */
@Composable
fun GuardianCard(vm: AddPartyViewModel) {
    val shown = vm.shownGuardianProblems
    OttoCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            CardHeading(stringResource(R.string.guardian_title))
            OttoField(
                vm.guardianName, { vm.guardianName = it }, stringResource(R.string.guardian_name),
                error = if (GuardianProblem.NAME_NEEDED in shown) stringResource(R.string.field_required) else null,
            )
            OttoField(
                vm.guardianWhatsapp, { vm.guardianWhatsapp = it }, stringResource(R.string.guardian_whatsapp),
                keyboardType = KeyboardType.Phone, placeholder = "+911000000000",
                error = when {
                    // Said at once: the owner may have typed the person's own number again.
                    GuardianProblem.SAME_NUMBER in vm.guardianProblems || GuardianProblem.SAME_NUMBER in shown -> stringResource(R.string.guardian_same_number)
                    GuardianProblem.NUMBER_NEEDED in shown -> stringResource(R.string.guardian_number_needed, "+911000000000")
                    else -> null
                },
            )
            // A rule this app does not know yet: still said in the user's language, never the API's English.
            if (vm.apiRefusal?.unknown == true) Text(stringResource(R.string.guardian_needed), style = OttoType.Note.copy(color = OttoColors.Bad))
        }
    }
}

/**
 * Agreed to WhatsApp messages, for the person and (under 18) the guardian. Ticking shows the
 * exact opt-in words from the API in the person's language and asks how they agreed.
 */
@Composable
fun OptInCard(vm: AddPartyViewModel) {
    OttoCard {
        CardHeading(stringResource(R.string.optin_title))
        ToggleRow(stringResource(R.string.optin_person), vm.optInSelf, { vm.optInSelf = it })
        if (vm.minor) ToggleRow(stringResource(R.string.optin_guardian), vm.optInGuardian, { vm.optInGuardian = it })
        if (vm.wantsOptIn) {
            Spacer(Modifier.height(4.dp))
            FieldLabel(stringResource(R.string.optin_words_label))
            OptInWords(vm)
            if (vm.optInSelf) {
                FieldLabel(stringResource(R.string.optin_how))
                ChannelChips(vm.optInSelfChannel) { vm.optInSelfChannel = it }
            }
            if (vm.minor && vm.optInGuardian) {
                FieldLabel(stringResource(R.string.optin_how_guardian))
                ChannelChips(vm.optInGuardianChannel) { vm.optInGuardianChannel = it }
            }
        }
    }
}

@Composable
private fun OptInWords(vm: AddPartyViewModel) {
    val block = Modifier
        .fillMaxWidth()
        .clip(OttoShapes.Row)
        .background(OttoColors.Surface2)
        .padding(16.dp)
    when (val words = vm.wordsNow) {
        is OptInWordsState.Ready -> Text(words.text.text, style = OttoType.Body, modifier = block)
        OptInWordsState.Failed -> Column {
            Text(stringResource(R.string.optin_words_failed), style = OttoType.Note.copy(color = OttoColors.Bad))
            TextAction(stringResource(R.string.action_retry), { vm.loadWords(force = true) })
        }
        else -> Text(stringResource(R.string.optin_words_loading), style = OttoType.Note, modifier = block)
    }
}

@Composable
private fun ChannelChips(selected: String, onSelect: (String) -> Unit) {
    Chips(
        options = listOf(
            OptInChannel.IN_PERSON to stringResource(R.string.optin_in_person),
            OptInChannel.PAPER to stringResource(R.string.optin_paper),
        ),
        selected = selected,
        onSelect = onSelect,
    )
}

// The privacy notice, shown in person

/** The notice for one language: loading, shown, or not reachable. */
sealed interface NoticeTextState {
    data object Loading : NoticeTextState
    data class Ready(val notice: PrivacyNoticeText) : NoticeTextState
    data object Failed : NoticeTextState
}

/**
 * The notice when adding someone: behind "Show the notice", in the language chosen above, then
 * "I showed this notice". The switch counts only for the language it was turned on in.
 */
@Composable
fun NoticeCard(vm: AddPartyViewModel) {
    OttoCard {
        CardHeading(stringResource(R.string.notice_title))
        Text(stringResource(R.string.notice_add_note), style = OttoType.Note)
        Spacer(Modifier.height(12.dp))
        NoticeStep(vm.noticeOpen, { vm.noticeOpen = it }, vm.noticeNow, onRetry = { vm.loadNotice(force = true) })
        if ((vm.noticeOpen && vm.noticeNow is NoticeTextState.Ready) || vm.noticeShown) {
            Spacer(Modifier.height(4.dp))
            ToggleRow(
                stringResource(R.string.notice_i_showed), vm.noticeShown, { vm.setNoticeShown(it) },
                note = stringResource(R.string.notice_i_showed_note, languageLabel(vm.language)),
            )
        }
    }
}

/** "Show the notice", then the words exactly as the API sends them, and "Hide the notice" under them. */
@Composable
fun NoticeStep(open: Boolean, onOpen: (Boolean) -> Unit, state: NoticeTextState?, onRetry: () -> Unit) {
    if (!open) {
        SecondaryButton(stringResource(R.string.notice_show), { onOpen(true) }, Modifier.fillMaxWidth())
        return
    }
    val block = Modifier
        .fillMaxWidth()
        .clip(OttoShapes.Row)
        .background(OttoColors.Surface2)
        .padding(16.dp)
    when (state) {
        is NoticeTextState.Ready -> NoticeText(state.notice.lines, block)
        NoticeTextState.Failed -> Column {
            Text(stringResource(R.string.notice_failed), style = OttoType.Note.copy(color = OttoColors.Bad))
            TextAction(stringResource(R.string.action_retry), onRetry, Modifier.offset(x = -TextActionInset))
        }
        else -> Text(stringResource(R.string.notice_loading), style = OttoType.Note, modifier = block)
    }
    TextAction(stringResource(R.string.notice_hide), { onOpen(false) }, Modifier.offset(x = -TextActionInset))
}

private sealed interface NoticePiece {
    data class Paragraph(val text: String) : NoticePiece
    data class Items(val items: List<String>) : NoticePiece
}

/** Blocks split by "", each into paragraphs and lists ("- "), as the web's NoticeText reads them. */
private fun noticeBlocks(lines: List<String>): List<List<NoticePiece>> {
    val blocks = mutableListOf(mutableListOf<NoticePiece>())
    for (line in lines) {
        val block = blocks.last()
        when {
            line.isEmpty() -> if (block.isNotEmpty()) blocks += mutableListOf<NoticePiece>()
            line.startsWith("- ") -> {
                val last = block.lastOrNull()
                if (last is NoticePiece.Items) block[block.lastIndex] = NoticePiece.Items(last.items + line.removePrefix("- "))
                else block += NoticePiece.Items(listOf(line.removePrefix("- ")))
            }
            else -> block += NoticePiece.Paragraph(line)
        }
    }
    return blocks.filter { it.isNotEmpty() }
}

/**
 * The privacy notice exactly as the API sends it: the first line is the title, a line before a
 * list is its heading, and the last block (draft, translation and version) is set smaller. Nothing
 * is reworded, so the words shown are the words the API stores with their SHA-256.
 */
@Composable
fun NoticeText(lines: List<String>, modifier: Modifier = Modifier) {
    val title = lines.firstOrNull().orEmpty()
    val blocks = noticeBlocks(lines.drop(1))
    Column(modifier, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        Text(title, style = OttoType.Heading)
        blocks.forEachIndexed { b, block ->
            val notes = b == blocks.lastIndex && blocks.size > 1
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                block.forEachIndexed { i, piece ->
                    when (piece) {
                        is NoticePiece.Paragraph -> Text(
                            piece.text,
                            style = when {
                                notes -> OttoType.Note
                                block.getOrNull(i + 1) is NoticePiece.Items -> OttoType.BodyStrong
                                else -> OttoType.Body
                            },
                        )
                        is NoticePiece.Items -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            piece.items.forEach { item ->
                                Row {
                                    Box(Modifier.padding(top = 8.dp).size(6.dp).clip(CircleShape).background(OttoColors.Ink3))
                                    Spacer(Modifier.width(12.dp))
                                    Text(item, style = OttoType.Body)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
