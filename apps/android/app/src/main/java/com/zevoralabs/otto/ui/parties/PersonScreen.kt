package com.zevoralabs.otto.ui.parties

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zevoralabs.otto.R
import com.zevoralabs.otto.data.OttoRepository
import com.zevoralabs.otto.data.model.MoneyEntry
import com.zevoralabs.otto.data.model.MoneyKind
import com.zevoralabs.otto.data.model.MoneyLine
import com.zevoralabs.otto.data.model.MoneyStatus
import com.zevoralabs.otto.data.model.NewMoneyEntry
import com.zevoralabs.otto.data.model.NewPayment
import com.zevoralabs.otto.data.model.Party
import com.zevoralabs.otto.data.model.PartyType
import com.zevoralabs.otto.data.model.PaymentMode
import com.zevoralabs.otto.data.model.Settlement
import com.zevoralabs.otto.data.model.SettlementPreview
import com.zevoralabs.otto.ui.components.CardHeading
import com.zevoralabs.otto.ui.components.Chips
import com.zevoralabs.otto.ui.components.EmptyState
import com.zevoralabs.otto.ui.components.ArtPiece
import com.zevoralabs.otto.ui.components.FieldLabel
import com.zevoralabs.otto.ui.components.FigureWeight
import com.zevoralabs.otto.ui.components.Weight
import com.zevoralabs.otto.ui.components.ListRow
import com.zevoralabs.otto.ui.components.LoadState
import com.zevoralabs.otto.ui.components.LoadingBox
import com.zevoralabs.otto.ui.components.OttoCard
import com.zevoralabs.otto.ui.components.OttoField
import com.zevoralabs.otto.ui.components.PrimaryButton
import com.zevoralabs.otto.ui.components.ScreenPadding
import com.zevoralabs.otto.ui.components.ScreenTitle
import com.zevoralabs.otto.ui.components.SecondaryButton
import com.zevoralabs.otto.ui.components.StatusDot
import com.zevoralabs.otto.ui.components.UiText
import com.zevoralabs.otto.ui.components.UpdatedNote
import com.zevoralabs.otto.ui.components.languageLabel
import com.zevoralabs.otto.ui.components.load
import com.zevoralabs.otto.ui.format.Dates
import com.zevoralabs.otto.ui.format.Units
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import java.util.UUID

/** What the person page shows: the person, a settlement as it stands today, his settlements, and money given. */
data class PersonData(
    val party: Party,
    val preview: SettlementPreview,
    val money: List<MoneyEntry>,
    val updatedAtMillis: Long,
    val fromCache: Boolean,
    val settlements: List<Settlement> = emptyList(),
)

class PersonViewModel(private val repo: OttoRepository, private val partyId: String) : ViewModel() {
    var state by mutableStateOf<LoadState<PersonData>>(LoadState.Loading)
        private set
    var refreshing by mutableStateOf(false)
        private set

    // The form: an advance or a part payment, in rupees, with a note.
    var kind by mutableStateOf(MoneyKind.ADVANCE)
    var amount by mutableStateOf("")
    var note by mutableStateOf("")
    var showErrors by mutableStateOf(false)
    var busy by mutableStateOf(false)
        private set
    var result by mutableStateOf<UiText?>(null)
        private set

    /** One id per entry, so a retry after a dropped connection returns the first entry instead of a second. */
    private var clientId = UUID.randomUUID().toString()

    // His silver labour rate, set or changed here; he is told on WhatsApp.
    var silverRate by mutableStateOf("")
    var silverOpen by mutableStateOf(false)
    var silverBusy by mutableStateOf(false)
        private set
    var silverNote by mutableStateOf<UiText?>(null)
        private set
    val silverPaise: Long? get() = Units.rupeesToPaise(silverRate.replace(",", ""))?.takeIf { it >= 0 }

    // A payment against a settlement he approved: amount, how, an optional reference, TDS only if taken off.
    var payFor by mutableStateOf<String?>(null)
    var payAmount by mutableStateOf("")
    var payMode by mutableStateOf(PaymentMode.CASH)
    var payReference by mutableStateOf("")
    var payTds by mutableStateOf("")
    var payBusy by mutableStateOf(false)
        private set
    var payNote by mutableStateOf<UiText?>(null)
        private set
    var payShowErrors by mutableStateOf(false)
    private var payClientId = UUID.randomUUID().toString()
    val payPaise: Long? get() = Units.rupeesToPaise(payAmount.replace(",", ""))?.takeIf { it > 0 }
    /** Empty is no TDS; anything typed must be rupees. */
    val payTdsPaise: Long? get() = if (payTds.isBlank()) 0L else Units.rupeesToPaise(payTds.replace(",", ""))

    fun saveSilverRate() {
        val paise = silverPaise
        if (paise == null) {
            silverNote = UiText.Res(R.string.terms_bad_rate)
            return
        }
        if (silverBusy) return
        viewModelScope.launch {
            silverBusy = true
            silverNote = null
            try {
                repo.setSilverRate(partyId, paise)
                silverRate = ""
                silverOpen = false
                silverNote = UiText.Res(R.string.terms_rate_saved)
                refresh()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                silverNote = UiText.of(e)
            } finally {
                silverBusy = false
            }
        }
    }

    /** Opens the payment form for one settlement; one form at a time. */
    fun openPayment(settlementId: String) {
        payFor = settlementId
        payNote = null
        payShowErrors = false
    }

    fun recordPayment(settlementId: String) {
        payShowErrors = true
        val paise = payPaise ?: return
        val tds = payTdsPaise ?: return
        if (payBusy) return
        viewModelScope.launch {
            payBusy = true
            payNote = null
            try {
                repo.recordPayment(settlementId, NewPayment(paise, payMode, payReference.trim().take(60).ifBlank { null }, tds.takeIf { it > 0 }, payClientId))
                payClientId = UUID.randomUUID().toString()
                payAmount = ""
                payReference = ""
                payTds = ""
                payShowErrors = false
                payNote = UiText.Res(R.string.pay_recorded)
                refresh()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                payNote = UiText.of(e)
            } finally {
                payBusy = false
            }
        }
    }

    // The privacy notice, when they still need to read it: shown here, then recorded as shown in person.
    var noticeOpen by mutableStateOf(false)
    var noticeText by mutableStateOf<NoticeTextState?>(null)
        private set
    var noticeBusy by mutableStateOf(false)
        private set
    var noticeDone by mutableStateOf(false)
        private set
    var noticeError by mutableStateOf<UiText?>(null)
        private set

    /** GET /notice?lang= in the person's own language. */
    fun loadNotice(lang: String, force: Boolean = false) {
        val current = noticeText
        if (!force && (current is NoticeTextState.Ready || current == NoticeTextState.Loading)) return
        noticeText = NoticeTextState.Loading
        viewModelScope.launch {
            noticeText = try {
                NoticeTextState.Ready(repo.notice(lang))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                NoticeTextState.Failed
            }
        }
    }

    /** POST /parties/:id/notice { channel: 'in_person' }, once the owner has shown the words above. */
    fun recordNotice() {
        if (noticeBusy || noticeText !is NoticeTextState.Ready) return
        viewModelScope.launch {
            noticeBusy = true
            noticeError = null
            try {
                repo.noticeShownInPerson(partyId)
                noticeDone = true
                noticeOpen = false
                refresh()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                noticeError = UiText.of(e)
            } finally {
                noticeBusy = false
            }
        }
    }

    val amountPaise: Long? get() = Units.rupeesToPaise(amount.replace(",", ""))?.takeIf { it > 0 }

    init {
        refresh()
    }

    fun refresh(pulled: Boolean = false) {
        viewModelScope.launch {
            refreshing = pulled
            state = load {
                val parties = repo.parties()
                val party = parties.value.firstOrNull { it.id == partyId } ?: error("Not found")
                val preview = repo.settlementPreview(partyId)
                val money = repo.money(partyId)
                val settlements = runCatching { repo.settlements(partyId).value }.getOrDefault(emptyList())
                com.zevoralabs.otto.data.Loaded(
                    PersonData(party, preview.value, money.value, parties.updatedAtMillis, parties.fromCache || preview.fromCache || money.fromCache, settlements),
                    parties.updatedAtMillis,
                    parties.fromCache || preview.fromCache || money.fromCache,
                )
            }
            refreshing = false
        }
    }

    fun record() {
        showErrors = true
        val paise = amountPaise ?: return
        if (busy) return
        viewModelScope.launch {
            busy = true
            result = null
            try {
                repo.recordMoney(NewMoneyEntry(partyId, kind, paise, note.trim().ifBlank { null }, clientId))
                clientId = UUID.randomUUID().toString()
                amount = ""
                note = ""
                showErrors = false
                result = UiText.Res(R.string.money_recorded)
                refresh()
            } catch (e: Exception) {
                result = UiText.of(e)
            } finally {
                busy = false
            }
        }
    }
}

@Composable
fun moneyKindLabel(kind: String): String = when (kind) {
    MoneyKind.PART_PAYMENT -> stringResource(R.string.money_kind_part_payment)
    MoneyKind.PAYMENT -> stringResource(R.string.money_kind_payment)
    else -> stringResource(R.string.money_kind_advance)
}

/** Status of money given, as the owner reads it: waiting for his OK, he said OK, he said Problem. */
@Composable
fun MoneyStatusDot(status: String, modifier: Modifier = Modifier) = when (status) {
    MoneyStatus.LOCKED -> StatusDot(OttoColors.Good, stringResource(R.string.money_status_locked), modifier)
    MoneyStatus.DISPUTED -> StatusDot(OttoColors.Bad, stringResource(R.string.money_status_disputed), modifier)
    else -> StatusDot(OttoColors.Watch, stringResource(R.string.money_status_pending), modifier)
}

/**
 * One person, for the owner: the gold he holds (the biggest thing), what a settlement would pay
 * him today with each advance he signed for taken off on its own line, and the form to give money.
 * Money counts only after his OK, so nothing here is queued offline.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PersonScreen(partyId: String, onBack: () -> Unit) {
    val container = LocalContainer.current
    val vm: PersonViewModel = viewModel(key = "person-$partyId") { PersonViewModel(container.repository, partyId) }

    PullToRefreshBox(vm.refreshing, { vm.refresh(true) }, Modifier.fillMaxSize().imePadding()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            when (val s = vm.state) {
                LoadState.Loading -> {
                    item { ScreenTitle("", onBack = onBack) }
                    item { LoadingBox() }
                }
                is LoadState.Failed -> {
                    item { ScreenTitle("", onBack = onBack) }
                    item { OttoCard(Modifier.padding(horizontal = ScreenPadding)) { EmptyState(s.message.asString(), actionLabel = stringResource(R.string.action_retry), onAction = { vm.refresh() }, art = ArtPiece.Bead) } }
                }
                is LoadState.Ready -> {
                    val data = s.value
                    item { ScreenTitle(data.party.name, note = languageLabel(data.party.language) + " · " + data.party.whatsapp, onBack = onBack) }
                    item {
                        Column(
                            Modifier
                                .padding(horizontal = ScreenPadding)
                                .fillMaxWidth()
                                .clip(OttoShapes.Card)
                                .background(OttoColors.GoldWash)
                                .padding(20.dp),
                        ) {
                            Text(stringResource(R.string.money_gold_with), style = OttoType.Note)
                            Spacer(Modifier.height(8.dp))
                            FigureWeight(data.party.balance?.heldFine)
                            // Silver is its own account: shown apart, never added into the gold figure.
                            data.party.silver?.let { silver ->
                                Spacer(Modifier.height(8.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(stringResource(R.string.money_silver_with), style = OttoType.Note)
                                    Spacer(Modifier.width(8.dp))
                                    Weight(silver.heldFine, style = OttoType.BodyStrong)
                                }
                            }
                        }
                    }
                    // Nothing they confirm counts until they read the notice: shown here, before everything else.
                    if (data.party.notice.needed || vm.noticeDone) item { PersonNoticeCard(vm, data.party, Modifier.padding(horizontal = ScreenPadding)) }
                    // Away days and voice receipts (the Planner), for the people who do the work.
                    if (data.party.type != PartyType.SHOP) item { PersonPlannerSections(partyId, Modifier.padding(horizontal = ScreenPadding)) }
                    item { SettlementCard(data.preview, Modifier.padding(horizontal = ScreenPadding)) }
                    if (data.settlements.isNotEmpty()) item { SettlementsCard(vm, data.settlements, Modifier.padding(horizontal = ScreenPadding)) }
                    // Advances and part payments are for the people who do the work: the API refuses them for a shop.
                    if (data.party.type != PartyType.SHOP) item { GiveMoneyCard(vm, Modifier.padding(horizontal = ScreenPadding)) }
                    if (data.party.type != PartyType.SHOP) item { TermsCard(vm, data.party, Modifier.padding(horizontal = ScreenPadding)) }
                    item { MoneyGivenCard(data.money, Modifier.padding(horizontal = ScreenPadding)) }
                    item { UpdatedNote(s, Modifier.padding(horizontal = ScreenPadding)) }
                }
            }
        }
    }
}

/** The notice still to read: their name and why, the words in their language, then "I showed this notice". */
@Composable
private fun PersonNoticeCard(vm: PersonViewModel, party: Party, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.notice_title))
        if (vm.noticeDone && !party.notice.needed) {
            StatusDot(OttoColors.Good, stringResource(R.string.notice_recorded))
        } else {
            Text(stringResource(R.string.notice_needed_note, party.name), style = OttoType.Note)
            Spacer(Modifier.height(12.dp))
            NoticeStep(
                vm.noticeOpen,
                { open -> vm.noticeOpen = open; if (open) vm.loadNotice(party.language) },
                vm.noticeText,
                onRetry = { vm.loadNotice(party.language, force = true) },
            )
            if (vm.noticeOpen && vm.noticeText is NoticeTextState.Ready) {
                Spacer(Modifier.height(8.dp))
                SecondaryButton(stringResource(R.string.notice_i_showed), { vm.recordNotice() }, Modifier.fillMaxWidth(), enabled = !vm.noticeBusy)
                Text(
                    stringResource(R.string.notice_i_showed_note, languageLabel(party.language)),
                    style = OttoType.Note,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
            vm.noticeError?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Bad), modifier = Modifier.padding(top = 8.dp)) }
        }
    }
}

@Composable
private fun AmountRow(label: String, amount: String, color: Color = OttoColors.Ink) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = OttoType.Body.copy(color = OttoColors.Ink2), modifier = Modifier.weight(1f))
        Text(amount, style = OttoType.BodyStrong.copy(color = color), maxLines = 1)
    }
}

@Composable
private fun moneyLineLabel(line: MoneyLine): String = moneyKindLabel(line.kind) + ", " + Dates.day(line.date)

@Composable
private fun SettlementCard(preview: SettlementPreview, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.money_settlement_now))
        Text(stringResource(R.string.money_settlement_hint), style = OttoType.Note)
        Spacer(Modifier.height(12.dp))
        if (preview.lines.isEmpty()) Text(stringResource(R.string.money_no_labour), style = OttoType.Note)
        preview.lines.forEach { l ->
            if (l.labourMissing) {
                AmountRow(stringResource(R.string.money_labour_line, l.ref, l.item, l.piece), stringResource(R.string.terms_no_rate), OttoColors.Ink2)
            } else {
                AmountRow(stringResource(R.string.money_labour_line, l.ref, l.item, l.piece), l.labour)
            }
        }
        preview.money.lines.forEach { l -> AmountRow(moneyLineLabel(l), l.amountText) }
        if (preview.silverLabourMissing) Text(stringResource(R.string.money_silver_missing), style = OttoType.Note, modifier = Modifier.padding(top = 8.dp))
        // Nothing to settle: the sentence says so; a big "₹0.00" under it says nothing more.
        val nothing = preview.lines.isEmpty() && preview.money.lines.isEmpty() && preview.netPaise == 0L
        if (!nothing) {
            Spacer(Modifier.height(12.dp))
            Column(
                Modifier
                    .fillMaxWidth()
                    .clip(OttoShapes.Row)
                    .background(OttoColors.Surface2)
                    .padding(16.dp),
            ) {
                Text(stringResource(if (preview.netPaise < 0) R.string.money_given_ahead else R.string.money_to_pay), style = OttoType.Note)
                Text(preview.net.removePrefix("-"), style = OttoType.Title)
            }
        }
        val notCounted = preview.money.waiting + preview.money.disputed
        if (notCounted.isNotEmpty()) {
            Spacer(Modifier.height(12.dp))
            Text(stringResource(R.string.money_not_counted), style = OttoType.Note)
            notCounted.forEach { l -> AmountRow(moneyLineLabel(l), l.amountText.removePrefix("-"), OttoColors.Ink2) }
        }
    }
}

@Composable
private fun GiveMoneyCard(vm: PersonViewModel, modifier: Modifier) {
    OttoCard(modifier) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            CardHeading(stringResource(R.string.money_give))
            FieldLabel(stringResource(R.string.money_what))
            Chips(
                options = listOf(
                    MoneyKind.ADVANCE to stringResource(R.string.money_kind_advance),
                    MoneyKind.PART_PAYMENT to stringResource(R.string.money_kind_part_payment),
                ),
                selected = vm.kind,
                onSelect = { vm.kind = it },
            )
            OttoField(
                vm.amount, { vm.amount = it }, stringResource(R.string.money_amount), keyboardType = KeyboardType.Decimal, placeholder = "2000",
                error = if (vm.showErrors && vm.amountPaise == null) stringResource(R.string.money_bad_amount) else null,
            )
            OttoField(vm.note, { vm.note = it.take(200) }, stringResource(R.string.money_note), placeholder = stringResource(R.string.money_note_placeholder))
            vm.result?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Ink)) }
            PrimaryButton(stringResource(R.string.money_record), onClick = { vm.record() }, loading = vm.busy)
            Text(stringResource(R.string.money_record_hint), style = OttoType.Note)
        }
    }
}

@Composable
private fun MoneyGivenCard(entries: List<MoneyEntry>, modifier: Modifier) {
    OttoCard(modifier, padding = false) {
        Column(Modifier.padding(8.dp)) {
            Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) { CardHeading(stringResource(R.string.money_given)) }
            if (entries.isEmpty()) EmptyState(stringResource(R.string.money_none))
            entries.forEach { e ->
                ListRow(
                    title = e.amountText,
                    note = listOfNotNull(moneyKindLabel(e.kind), e.mode?.let { paymentModeLabel(it) }, Dates.day(e.date), e.note).joinToString(" · "),
                    trailing = { MoneyStatusDot(e.status) },
                )
            }
        }
    }
}

@Composable
fun paymentModeLabel(mode: String): String = when (mode) {
    PaymentMode.BANK_TRANSFER -> stringResource(R.string.pay_mode_bank_transfer)
    PaymentMode.UPI -> stringResource(R.string.pay_mode_upi)
    else -> stringResource(R.string.pay_mode_cash)
}

@Composable
private fun settlementStatusLabel(status: String): String = when (status) {
    Settlement.APPROVED -> stringResource(R.string.settlement_status_approved)
    Settlement.QUESTIONED -> stringResource(R.string.settlement_status_questioned)
    Settlement.SENT -> stringResource(R.string.settlement_status_sent)
    else -> stringResource(R.string.settlement_status_draft)
}

/**
 * His settlements, newest first. Once he approved one: paid (he said OK), what waits for his OK and
 * what is left, with a form to record a payment against it. A payment waits for his OK like any money.
 */
@Composable
private fun SettlementsCard(vm: PersonViewModel, settlements: List<Settlement>, modifier: Modifier) {
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.settlements_title))
        settlements.take(5).forEach { s ->
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Text(stringResource(R.string.settlement_of, Dates.dayOf(s.createdAt)), style = OttoType.BodyStrong, modifier = Modifier.weight(1f))
                Text(s.net, style = OttoType.BodyStrong, maxLines = 1)
            }
            StatusDot(if (s.status == Settlement.APPROVED) OttoColors.Good else if (s.status == Settlement.QUESTIONED) OttoColors.Bad else OttoColors.Watch, settlementStatusLabel(s.status))
            s.payment?.let { p ->
                Spacer(Modifier.height(8.dp))
                Column(
                    Modifier.fillMaxWidth().clip(OttoShapes.Row).background(OttoColors.GoldWash).padding(16.dp),
                ) {
                    AmountRow(stringResource(R.string.settlement_paid), p.paid)
                    AmountRow(stringResource(R.string.settlement_left), p.left)
                    if (p.waitingPaise > 0) Text(stringResource(R.string.settlement_waiting, p.waiting), style = OttoType.Note)
                }
                p.payments.forEach { e ->
                    ListRow(
                        title = e.amountText,
                        note = listOfNotNull(e.mode?.let { paymentModeLabel(it) }, Dates.day(e.date), e.reference, e.tdsText?.let { "TDS $it" }).joinToString(" · "),
                        trailing = { MoneyStatusDot(e.status) },
                    )
                }
                if (p.leftPaise == 0L) {
                    StatusDot(OttoColors.Good, stringResource(R.string.settlement_all_paid))
                } else if (p.openPaise > 0) {
                    Spacer(Modifier.height(8.dp))
                    if (vm.payFor != s.id) {
                        SecondaryButton(stringResource(R.string.pay_record), { vm.openPayment(s.id) }, Modifier.fillMaxWidth())
                    } else {
                        PaymentForm(vm, s.id, p.openPaise)
                    }
                }
                if (vm.payFor == s.id || (vm.payFor == null && vm.payNote != null)) vm.payNote?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Ink), modifier = Modifier.padding(top = 8.dp)) }
            }
        }
    }
}

@Composable
private fun PaymentForm(vm: PersonViewModel, settlementId: String, openPaise: Long) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        OttoField(
            vm.payAmount, { vm.payAmount = it }, stringResource(R.string.money_amount), keyboardType = KeyboardType.Decimal,
            placeholder = Units.paiseToRupeesInput(openPaise),
            error = if (vm.payShowErrors && vm.payPaise == null) stringResource(R.string.money_bad_amount) else null,
        )
        FieldLabel(stringResource(R.string.pay_mode))
        Chips(
            options = PaymentMode.all.map { it to paymentModeLabel(it) },
            selected = vm.payMode,
            onSelect = { vm.payMode = it },
        )
        OttoField(vm.payReference, { vm.payReference = it.take(60) }, stringResource(R.string.pay_reference), placeholder = "UTR 0001")
        OttoField(
            vm.payTds, { vm.payTds = it }, stringResource(R.string.pay_tds), keyboardType = KeyboardType.Decimal, placeholder = "0",
            error = if (vm.payShowErrors && vm.payTdsPaise == null) stringResource(R.string.money_bad_amount) else null,
        )
        Text(stringResource(R.string.pay_tds_hint), style = OttoType.Note)
        SecondaryButton(stringResource(R.string.pay_button), { vm.recordPayment(settlementId) }, Modifier.fillMaxWidth(), enabled = !vm.payBusy)
        Text(stringResource(R.string.money_record_hint), style = OttoType.Note)
    }
}

/** His terms as Otto settles them: gold labour, silver labour (its own rate, set here), wastage, payment days. */
@Composable
private fun TermsCard(vm: PersonViewModel, party: Party, modifier: Modifier) {
    val t = party.terms ?: return
    OttoCard(modifier) {
        CardHeading(stringResource(R.string.terms_title))
        Spacer(Modifier.height(8.dp))
        AmountRow(stringResource(R.string.terms_labour_gold), stringResource(R.string.terms_per_gram, Units.rupeesText(t.labourPaisePerGram)))
        val silver = t.silverLabourPaisePerGram
        if (silver == null) {
            Text(stringResource(R.string.terms_labour_silver), style = OttoType.Body.copy(color = OttoColors.Ink2), modifier = Modifier.padding(top = 4.dp))
            StatusDot(OttoColors.Watch, stringResource(R.string.terms_silver_not_set))
        } else {
            AmountRow(stringResource(R.string.terms_labour_silver), stringResource(R.string.terms_per_gram, Units.rupeesText(silver)))
        }
        AmountRow(stringResource(R.string.terms_wastage), Units.bpToPercent(t.wastageBp))
        AmountRow(stringResource(R.string.terms_payment_days), t.paymentDays.toString())
        Spacer(Modifier.height(8.dp))
        if (!vm.silverOpen) {
            SecondaryButton(stringResource(if (silver == null) R.string.terms_set_silver else R.string.terms_change_silver), { vm.silverOpen = true }, Modifier.fillMaxWidth())
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OttoField(
                    vm.silverRate, { vm.silverRate = it }, stringResource(R.string.terms_silver_rate), keyboardType = KeyboardType.Decimal,
                    placeholder = silver?.let { Units.paiseToRupeesInput(it) } ?: "15",
                )
                SecondaryButton(stringResource(R.string.terms_save_rate), { vm.saveSilverRate() }, Modifier.fillMaxWidth(), enabled = !vm.silverBusy)
                Text(stringResource(R.string.terms_rate_hint), style = OttoType.Note)
            }
        }
        vm.silverNote?.let { Text(it.asString(), style = OttoType.Note.copy(color = OttoColors.Ink), modifier = Modifier.padding(top = 8.dp)) }
    }
}
