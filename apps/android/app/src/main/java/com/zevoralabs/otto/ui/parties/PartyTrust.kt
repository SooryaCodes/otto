package com.zevoralabs.otto.ui.parties

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.GuardianProblem
import com.zevoralabs.otto.data.model.GuardianStatus
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.TextAction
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
        Switch(
            checked = checked,
            onCheckedChange = null,
            colors = SwitchDefaults.colors(
                checkedThumbColor = OttoColors.Surface,
                checkedTrackColor = OttoColors.Gold,
                checkedBorderColor = Color.Transparent,
                uncheckedThumbColor = OttoColors.Surface,
                uncheckedTrackColor = OttoColors.Surface3,
                uncheckedBorderColor = Color.Transparent,
            ),
        )
    }
}

/** Pending, confirmed or refused, as a status dot and a word. */
@Composable
fun GuardianStatusDot(status: String?, modifier: Modifier = Modifier) = when (status) {
    GuardianStatus.CONFIRMED -> StatusDot(OttoColors.Good, stringResource(R.string.guardian_status_confirmed), modifier)
    GuardianStatus.REFUSED -> StatusDot(OttoColors.Bad, stringResource(R.string.guardian_status_refused), modifier)
    else -> StatusDot(OttoColors.Watch, stringResource(R.string.guardian_status_pending), modifier)
}

/** The guardian's name and their own WhatsApp number, with the reason inline when either is wrong. */
@Composable
fun GuardianCard(vm: AddPartyViewModel) {
    val problems = vm.guardianProblems
    OttoCard {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            CardHeading(stringResource(R.string.guardian_title))
            OttoField(
                vm.guardianName, { vm.guardianName = it }, stringResource(R.string.guardian_name),
                error = if (vm.showErrors && GuardianProblem.NAME_NEEDED in problems) stringResource(R.string.field_required) else null,
            )
            OttoField(
                vm.guardianWhatsapp, { vm.guardianWhatsapp = it }, stringResource(R.string.guardian_whatsapp),
                keyboardType = KeyboardType.Phone, placeholder = "+911000000000",
                error = when {
                    // Said at once: the owner may have typed the person's own number again.
                    GuardianProblem.SAME_NUMBER in problems -> stringResource(R.string.guardian_same_number)
                    vm.showErrors && GuardianProblem.NUMBER_NEEDED in problems -> stringResource(R.string.guardian_number_needed, "+911000000000")
                    else -> null
                },
            )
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
