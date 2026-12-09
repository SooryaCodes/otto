package com.zevoralabs.otto.data.papers

import com.zevoralabs.otto.data.api.ApiException
import com.zevoralabs.otto.data.model.Lot
import com.zevoralabs.otto.ui.format.HuidText
import com.zevoralabs.otto.ui.format.ReadingWeight
import java.util.concurrent.CopyOnWriteArrayList

/**
 * The papers endpoints over sample data, for the fake data source. Every answer is labelled
 * simulated. Sample rate: ₹11,250 a gram of 22K and ₹150 a gram of fine silver, the same
 * placeholders the API's sample workshop uses. Kerala's limit is ₹10 lakh with 3% GST counted in.
 */
class FakePapersApi(private val lot: suspend (String) -> Lot) : PapersApi {
    private val huids = CopyOnWriteArrayList(
        listOf(
            Huid("h-1", "A1B2C3", lotId = SAMPLE_LOT, purity = "22K 916", article = "Gold chain", weight = "98.900", centre = CENTRE, status = "in_stock"),
            Huid("h-2", "D4E5F6", lotId = "l-9", purity = "22K 916", article = "Earrings, pair", weight = "19.700", centre = CENTRE, status = "sold"),
        ),
    )

    /** The sample rates: gold saved for 22K (916), silver for 999, as the API's sample workshop keeps them. */
    override suspend fun settings(): PaperSettings = PaperSettings(
        pinCode = "680001",
        rates = PaperRates(
            gold = PaperRate(GOLD_RATE, 916, "22K 916", rupees(GOLD_RATE) + "/g"),
            silver = PaperRate(SILVER_RATE, 999, "Silver 999", rupees(SILVER_RATE) + "/g"),
            isToday = true,
        ),
    )

    override suspend fun checkEway(request: EwayRequest): EwayResult {
        var goods = 0L
        var weightMg = 0L
        for (item in request.items) {
            val l = lot(item.lotId)
            val mg = ReadingWeight.milligrams(item.weight) ?: throw ApiException(400, "BAD_DATA", "Weight needs three decimals, like 62.000")
            weightMg += mg
            val (rate, ratePurity) = if (l.metal == "silver") SILVER_RATE to 999L else GOLD_RATE to 916L
            goods += divRound(mg * rate * l.purityPpt, ratePurity * 1000)
        }
        val tax = divRound(goods * GST_BP, 10_000)
        val total = goods + tax
        val level = when {
            total >= THRESHOLD -> EwayResult.REQUIRED
            total * 10 >= THRESHOLD * 9 -> EwayResult.NEAR
            else -> "below"
        }
        val text = rupees(total)
        val message = when (level) {
            EwayResult.REQUIRED -> "E-way bill needed: $text with tax is at or above Kerala's ₹10,00,000.00 limit."
            EwayResult.NEAR -> "Close to the limit: $text with tax, against ₹10,00,000.00."
            else -> "No e-way bill needed: $text with tax, under ₹10,00,000.00."
        }
        val reason = when (request.purpose) {
            EwayRequest.ISSUE -> "3 Job Work"
            EwayRequest.HALLMARKING -> "0 Others: hallmarking"
            else -> "0 Others: return after job work"
        }
        return EwayResult(
            purpose = request.purpose,
            level = level,
            warn = level == EwayResult.REQUIRED,
            message = message,
            weight = "${weightMg / 1000}.${(weightMg % 1000).toString().padStart(3, '0')}",
            totalPaise = total,
            totalText = text,
            thresholdPaise = THRESHOLD,
            partA = PartA(
                fields = listOf(
                    PartAField("A.1", "GSTIN of Supplier", "32AAAAA0000A1Z5"),
                    PartAField("A.2", "Place of Dispatch (PIN)", "680001"),
                    PartAField("A.3", "GSTIN of Recipient", "URP"),
                    PartAField("A.4", "Place of Delivery (PIN)", "", toFill = true),
                    PartAField("A.5", "Document Number", "", toFill = true),
                    PartAField("A.7", "Value of Goods (₹)", "${total / 100}.${(total % 100).toString().padStart(2, '0')}"),
                    PartAField("A.8", "HSN Code", if (request.purpose == EwayRequest.ISSUE) "7108" else "7113"),
                    PartAField("A.9", "Reason for Transportation", reason),
                ),
            ),
            simulated = true,
        )
    }

    override suspend fun huids(lotId: String): List<Huid> = huids.filter { it.lotId == lotId }

    override suspend fun addHuids(lotId: String, data: NewHuids, receiptJpeg: ByteArray): List<Huid> {
        if (receiptJpeg.isEmpty()) throw ApiException(400, "PHOTO_MISSING", "Add a photo of the hallmarking centre's receipt")
        val l = lot(lotId)
        val codes = data.items.map { HuidText.normalize(it.huid) }
        if (codes.any { !HuidText.isValid(it) } || codes.toSet().size != codes.size) {
            throw ApiException(400, "BAD_HUID", "A HUID is six letters or digits, like AB12CD. Check the receipt and try again.")
        }
        if (huids.any { it.huid in codes }) throw ApiException(409, "HUID_TAKEN", "This HUID is already in Otto")
        val purity = if (l.metal == "silver") "Silver ${l.purityPpt}" else "${karat(l.purityPpt)} ${l.purityPpt}"
        val added = data.items.mapIndexed { i, item ->
            Huid("h-${huids.size + i + 1}", codes[i], lotId = lotId, metal = l.metal, purity = purity, article = item.article ?: l.item, weight = item.weight, centre = data.centre)
        }
        huids.addAll(added)
        return added
    }

    private fun karat(ppt: Int) = when (ppt) {
        999 -> "24K"
        916 -> "22K"
        750 -> "18K"
        585 -> "14K"
        else -> "Gold"
    }

    private fun divRound(n: Long, d: Long): Long = (n * 2 + d) / (d * 2)

    private fun rupees(paise: Long): String {
        val rupees = (paise / 100).toString()
        val last3 = rupees.takeLast(3)
        val rest = rupees.dropLast(3)
        val grouped = if (rest.isEmpty()) last3 else rest.reversed().chunked(2).joinToString(",").reversed() + "," + last3
        return "₹$grouped.${(paise % 100).toString().padStart(2, '0')}"
    }

    companion object {
        const val SAMPLE_LOT = "l-14"
        const val CENTRE = "Sample Hallmarking Centre"
        const val GOLD_RATE = 1_125_000L
        const val SILVER_RATE = 15_000L
        const val GST_BP = 300L
        const val THRESHOLD = 100_000_000L
    }
}
