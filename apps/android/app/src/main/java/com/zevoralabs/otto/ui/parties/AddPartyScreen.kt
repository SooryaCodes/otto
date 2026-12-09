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
import androidx.compose.runtime.LaunchedEffect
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
import com.zevoralabs.otto.data.GuardianCheck
import com.zevoralabs.otto.data.GuardianProblem
import com.zevoralabs.otto.data.GuardianRefusal
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.NewGuardian
import com.zevoralabs.otto.data.model.NewParty
import com.zevoralabs.otto.data.model.NoticeShown
import com.zevoralabs.otto.data.model.OptInChannel
import com.zevoralabs.otto.data.model.OptInChoice
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.ShownText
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
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/** The opt-in words for one language: loading, shown, or not reachable. */
sealed interface OptInWordsState {
    data object Loading : OptInWordsState
    data class Ready(val text: ShownText) : OptInWordsState
    data object Failed : OptInWordsState
}

class AddPartyViewModel(private val repo: OttoRepository) : ViewModel() {
    var name by mutableStateOf("")
    var type by mutableStateOf(PartyType.KARIGAR)
    var language by mutableStateOf("ml")
    var whatsapp by mutableStateOf("+91")
    var wastage by mutableStateOf("1.00")
    var labour by mutableStateOf("350.00")
    /** Silver labour per gram; empty when he does no silver work. Silver lots carry no labour until it is set. */
    var silverLabour by mutableStateOf("")
    var paymentDays by mutableStateOf("14")
    var whoHallmarks by mutableStateOf("shop")
    var scaleGap by mutableStateOf("0.250")
    var purity by mutableStateOf(916)
    var showErrors by mutableStateOf(false)
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<UiText?>(null)
        private set

    // Under 18: a guardian's name and their own number (GuardianCheck, same rule as the API).
    var under18 by mutableStateOf(false)
    var guardianName by mutableStateOf("")
    var guardianWhatsapp by mutableStateOf("+91")

    // WhatsApp opt-in, sent only when ticked.
    var optInSelf by mutableStateOf(false)
    var optInSelfChannel by mutableStateOf(OptInChannel.IN_PERSON)
    var optInGuardian by mutableStateOf(false)
    var optInGuardianChannel by mutableStateOf(OptInChannel.IN_PERSON)

    /** The words, keyed by the language they were asked for. */
    private var words by mutableStateOf<Pair<String, OptInWordsState>?>(null)
    private var wordsJob: Job? = null

    /** Set after an under-18 person is saved, to say their guardian has been asked. */
    var created by mutableStateOf<Party?>(null)
        private set

    /** A shop is never under 18. */
    val minor get() = under18 && type != PartyType.SHOP
    val guardianProblems: List<GuardianProblem>
        get() = GuardianCheck.problems(minor, guardianName, guardianWhatsapp.replace(" ", ""), whatsapp.replace(" ", ""))

    /** The guardian fields as they were sent, so each of the API's problems shows until its own field changes. */
    private data class GuardianInput(val minor: Boolean, val name: String, val number: String, val own: String)
    private fun guardianInput() = GuardianInput(minor, guardianName.trim(), guardianWhatsapp.replace(" ", ""), whatsapp.replace(" ", ""))
    private var refused by mutableStateOf<Pair<GuardianInput, GuardianRefusal>?>(null)

    /**
     * The API's 400 GUARDIAN_NEEDED, kept to what still applies: the name problem while the name is
     * as sent, the number problems while both numbers are, the general sentence while nothing changed.
     */
    val apiRefusal: GuardianRefusal?
        get() {
            val (sent, refusal) = refused ?: return null
            val now = guardianInput()
            if (sent.minor != now.minor) return null
            val still = refusal.problems.filter { problem ->
                when (problem) {
                    GuardianProblem.NAME_NEEDED -> sent.name == now.name
                    GuardianProblem.NUMBER_NEEDED, GuardianProblem.SAME_NUMBER -> sent.number == now.number && sent.own == now.own
                }
            }
            return GuardianRefusal(still, unknown = refusal.unknown && sent == now)
        }

    /** Every problem to show under the guardian's fields: this app's check once Save is pressed, and the API's answer. */
    val shownGuardianProblems: Set<GuardianProblem>
        get() = buildSet {
            if (showErrors) addAll(guardianProblems)
            apiRefusal?.let { addAll(it.problems) }
        }

    // The privacy notice, shown in person while adding them.
    var noticeOpen by mutableStateOf(false)
    private var notice by mutableStateOf<Pair<String, NoticeTextState>?>(null)
    private var noticeJob: Job? = null

    /** The language the notice was shown in when "I showed this notice" was turned on. */
    private var noticeShownIn by mutableStateOf<String?>(null)

    /** The notice in the person's current language, or null before it is asked for. */
    val noticeNow: NoticeTextState? get() = notice?.takeIf { it.first == language }?.second

    /** On only for the language it was shown in: change the language and it must be shown again. */
    val noticeShown: Boolean get() = noticeShownIn == language

    fun setNoticeShown(on: Boolean) {
        noticeShownIn = if (on && noticeNow is NoticeTextState.Ready) language else null
    }

    /** GET /notice?lang= in the person's language. Asked again when the language changes. */
    fun loadNotice(force: Boolean = false) {
        val lang = language
        val current = noticeNow
        if (!force && (current is NoticeTextState.Ready || current == NoticeTextState.Loading)) return
        noticeJob?.cancel()
        notice = lang to NoticeTextState.Loading
        noticeJob = viewModelScope.launch {
            val result = try {
                NoticeTextState.Ready(repo.notice(lang))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                NoticeTextState.Failed
            }
            if (notice?.first == lang) notice = lang to result
        }
    }
    val wantsOptIn get() = optInSelf || (minor && optInGuardian)

    /** The opt-in words for the person's current language, or null before they are asked for. */
    val wordsNow: OptInWordsState? get() = words?.takeIf { it.first == language }?.second

    /** GET /whatsapp/opt-in-words in the person's language. Asked again when the language changes. */
    fun loadWords(force: Boolean = false) {
        val lang = language
        val current = wordsNow
        if (!force && (current is OptInWordsState.Ready || current == OptInWordsState.Loading)) return
        wordsJob?.cancel()
        words = lang to OptInWordsState.Loading
        wordsJob = viewModelScope.launch {
            val result = try {
                OptInWordsState.Ready(repo.optInWords(lang))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                OptInWordsState.Failed
            }
            if (words?.first == lang) words = lang to result
        }
    }

    val nameOk get() = name.isNotBlank()
    val whatsappOk get() = Regex("^\\+\\d{10,15}$").matches(whatsapp.replace(" ", ""))
    val wastageBp get() = Units.percentToBp(wastage)
    val labourPaise get() = Units.rupeesToPaise(labour)
    /** Null for empty (not set); a value must be rupees, checked in [silverOk]. */
    val silverPaise get() = silverLabour.trim().takeIf { it.isNotEmpty() }?.let { Units.rupeesToPaise(it) }
    val silverOk get() = silverLabour.isBlank() || silverPaise != null
    val days get() = paymentDays.trim().toIntOrNull()?.takeIf { it in 0..365 }
    val gapMg get() = Units.gramsToMg(scaleGap)

    fun save(onDone: () -> Unit) {
        showErrors = true
        val bp = wastageBp
        val paise = labourPaise
        val d = days
        val gap = gapMg
        if (!nameOk || !whatsappOk || bp == null || paise == null || d == null || gap == null || !silverOk || busy) return
        // Opt-in counts only for words the person was shown.
        if (guardianProblems.isNotEmpty() || (wantsOptIn && wordsNow !is OptInWordsState.Ready)) return
        val minor = minor
        val sent = guardianInput()
        viewModelScope.launch {
            busy = true
            error = null
            try {
                val party = repo.createParty(
                    NewParty(
                        name = name.trim(),
                        type = type,
                        language = language,
                        whatsapp = whatsapp.replace(" ", ""),
                        terms = Terms(bp, paise, d, whoHallmarks, gap, purity, silverLabourPaisePerGram = silverPaise),
                        under18 = minor,
                        guardian = if (minor) {
                            NewGuardian(
                                name = guardianName.trim(),
                                whatsapp = guardianWhatsapp.replace(" ", ""),
                                optIn = if (optInGuardian) OptInChoice(optInGuardianChannel) else null,
                            )
                        } else {
                            null
                        },
                        optIn = if (optInSelf) OptInChoice(optInSelfChannel) else null,
                        noticeShown = if (noticeShown) NoticeShown(OptInChannel.IN_PERSON) else null,
                    ),
                )
                if (party.under18) created = party else onDone()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                // GUARDIAN_NEEDED goes under the guardian's fields, in the user's language.
                val refusal = GuardianRefusal.of(e)
                if (refusal != null) {
                    refused = sent to refusal
                    error = null
                } else {
                    error = UiText.of(e)
                }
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
    LaunchedEffect(vm.wantsOptIn, vm.language) { if (vm.wantsOptIn) vm.loadWords() }
    LaunchedEffect(vm.noticeOpen, vm.language) { if (vm.noticeOpen) vm.loadNotice() }

    vm.created?.let { party ->
        GuardianAsked(party, onDone)
        return
    }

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
            if (vm.type != PartyType.SHOP) {
                ToggleRow(
                    stringResource(R.string.party_under18), vm.under18, { vm.under18 = it },
                    note = stringResource(R.string.party_under18_note),
                )
            }
            }
           }
           if (vm.minor) GuardianCard(vm)
           NoticeCard(vm)
           OptInCard(vm)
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
            // Silver has its own rate. Empty: no silver labour until it is set (never the gold rate).
            OttoField(
                vm.silverLabour, { vm.silverLabour = it }, stringResource(R.string.terms_silver_labour), keyboardType = KeyboardType.Decimal,
                placeholder = "15",
                error = if (vm.showErrors && !vm.silverOk) stringResource(R.string.field_invalid, "15.00") else null,
            )
            Text(stringResource(R.string.terms_silver_labour_hint), style = OttoType.Note)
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

/** After saving someone under 18: their guardian has been asked, and nothing can be given until they say OK. */
@Composable
private fun GuardianAsked(party: Party, onDone: () -> Unit) {
    val guardian = party.guardian?.name.orEmpty()
    Column(Modifier.fillMaxSize().background(OttoColors.Ground)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            ScreenTitle(stringResource(R.string.guardian_asked_title))
            OttoCard(Modifier.padding(horizontal = ScreenPadding)) {
                Text(stringResource(R.string.guardian_asked_body, guardian, party.name), style = OttoType.Body)
                Spacer(Modifier.height(12.dp))
                GuardianStatusDot(party.guardian?.status)
            }
        }
        Column(Modifier.padding(horizontal = ScreenPadding, vertical = 12.dp).navigationBarsPadding()) {
            PrimaryButton(stringResource(R.string.action_done), onClick = onDone)
        }
    }
}
