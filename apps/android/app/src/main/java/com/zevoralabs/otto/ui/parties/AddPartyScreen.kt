package com.zevoralabs.otto.ui.parties

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.data.model.Terms
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.languageLabel
import com.zevoralabs.otto.ui.components.purityLabel
import com.zevoralabs.otto.ui.format.Units
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoType
import com.zevoralabs.otto.ui.nav.LocalContainer
import kotlinx.coroutines.launch

class AddPartyViewModel(private val repo: OttoRepository) : ViewModel() {
    var name by mutableStateOf("")
    var type by mutableStateOf(PartyType.KARIGAR)
    var language by mutableStateOf("ml")
    var whatsapp by mutableStateOf("+91")
    var wastage by mutableStateOf("1.00")
    var labour by mutableStateOf("350.00")
    var paymentDays by mutableStateOf("14")
    var whoHallmarks by mutableStateOf("shop")
    var scaleGap by mutableStateOf("0.250")
    var purity by mutableStateOf(916)
    var showErrors by mutableStateOf(false)
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set

    val nameOk get() = name.isNotBlank()
    val whatsappOk get() = Regex("^\\+\\d{10,15}$").matches(whatsapp.replace(" ", ""))
    val wastageBp get() = Units.percentToBp(wastage)
    val labourPaise get() = Units.rupeesToPaise(labour)
    val days get() = paymentDays.trim().toIntOrNull()?.takeIf { it in 0..365 }
    val gapMg get() = Units.gramsToMg(scaleGap)

    fun save(onDone: () -> Unit) {
        showErrors = true
        val bp = wastageBp
        val paise = labourPaise
        val d = days
        val gap = gapMg
        if (!nameOk || !whatsappOk || bp == null || paise == null || d == null || gap == null || busy) return
        viewModelScope.launch {
            busy = true
            error = null
            try {
                repo.createParty(
                    NewParty(
                        name = name.trim(),
                        type = type,
                        language = language,
                        whatsapp = whatsapp.replace(" ", ""),
                        terms = Terms(bp, paise, d, whoHallmarks, gap, purity),
                    ),
                )
                onDone()
            } catch (e: Exception) {
                error = UiText.of(e)
            } finally {
                busy = false
            }
        }
    }
}

@Composable
fun AddPartyScreen(onDone: () -> Unit) {
    val container = LocalContainer.current
    val vm: AddPartyViewModel = viewModel { AddPartyViewModel(container.repository) }
    val required = stringResource(R.string.field_required)

    Column(Modifier.fillMaxSize().background(OttoColors.Ground).imePadding()) {
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState()),
        ) {
          ScreenTitle(stringResource(R.string.party_new_title), onBack = onDone)
          Column(Modifier.padding(horizontal = ScreenPadding), verticalArrangement = Arrangement.spacedBy(16.dp)) {
           OttoCard {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            OttoField(vm.name, { vm.name = it }, stringResource(R.string.party_name), error = if (vm.showErrors && !vm.nameOk) required else null)
            FieldLabel(stringResource(R.string.party_type))
            Chips(
                options = listOf(
                    PartyType.KARIGAR to stringResource(R.string.party_type_karigar_one),
                    PartyType.SHOP to stringResource(R.string.party_type_shop_one),
                    PartyType.SPECIALIST to stringResource(R.string.party_type_specialist_one),
                ),
                selected = vm.type,
                onSelect = { vm.type = it },
            )
            FieldLabel(stringResource(R.string.party_language))
            Chips(
                options = listOf("ml", "hi", "bn", "ta", "en").map { it to languageLabel(it) },
                selected = vm.language,
                onSelect = { vm.language = it },
            )
            OttoField(
                vm.whatsapp, { vm.whatsapp = it }, stringResource(R.string.party_whatsapp),
                keyboardType = KeyboardType.Phone, placeholder = "+911000000000",
                error = if (vm.showErrors && !vm.whatsappOk) stringResource(R.string.field_invalid, "+911000000000") else null,
            )
            }
           }
           OttoCard {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            CardHeading(stringResource(R.string.terms_title))
            OttoField(
                vm.wastage, { vm.wastage = it }, stringResource(R.string.terms_wastage), keyboardType = KeyboardType.Decimal,
                error = if (vm.showErrors && vm.wastageBp == null) stringResource(R.string.field_invalid, "1.00") else null,
            )
            OttoField(
                vm.labour, { vm.labour = it }, stringResource(R.string.terms_labour), keyboardType = KeyboardType.Decimal,
                error = if (vm.showErrors && vm.labourPaise == null) stringResource(R.string.field_invalid, "350.00") else null,
            )
            OttoField(
                vm.paymentDays, { vm.paymentDays = it }, stringResource(R.string.terms_payment_days), keyboardType = KeyboardType.Number,
                error = if (vm.showErrors && vm.days == null) stringResource(R.string.field_invalid, "14") else null,
            )
            OttoField(
                vm.scaleGap, { vm.scaleGap = it }, stringResource(R.string.terms_scale_gap), keyboardType = KeyboardType.Decimal,
                error = if (vm.showErrors && vm.gapMg == null) stringResource(R.string.field_invalid, "0.250") else null,
            )
            FieldLabel(stringResource(R.string.terms_who_hallmarks))
            Chips(
                options = listOf("shop" to stringResource(R.string.hallmarks_shop), "maker" to stringResource(R.string.hallmarks_maker)),
                selected = vm.whoHallmarks,
                onSelect = { vm.whoHallmarks = it },
            )
            FieldLabel(stringResource(R.string.terms_purity))
            Chips(
                options = listOf(916, 750, 999, 925).map { it to purityLabel(it) },
                selected = vm.purity,
                onSelect = { vm.purity = it },
            )
            }
           }
           vm.error?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Bad)) }
           Spacer(Modifier.height(8.dp))
          }
        }
        Column(Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding()) {
            PrimaryButton(stringResource(R.string.action_save), onClick = { vm.save(onDone) }, loading = vm.busy)
        }
    }
}
