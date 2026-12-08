package com.zevoralabs.otto.ui.home

import com.zevoralabs.otto.data.model.BoardKarigar
import com.zevoralabs.otto.data.model.PartyRef
import org.junit.Assert.assertEquals
import org.junit.Test

class GoldSplitTest {
    private fun row(name: String, held: String) = BoardKarigar(party = PartyRef(id = name, name = name), heldFine = held)

    @Test
    fun biggestHolderFirstSoTheLegendNamesThem() {
        // The board comes in name order; Manoj holds the least but sorts second.
        val board = listOf(row("Biswajit", "56.792"), row("Manoj", "0.331"), row("Ravi", "45.910"), row("Test Anil", "60.725"), row("Rahul", "0.000"))
        val parts = GoldSplit.parts(board)
        assertEquals(listOf("Test Anil", "Biswajit", "Ravi", "Manoj"), parts.map { it.first.party.name })
        assertEquals(listOf(60_725L, 56_792L, 45_910L, 331L), parts.map { it.second })
    }

    @Test
    fun readsWeightsAsWholeMilligrams() {
        assertEquals(45_910L, GoldSplit.milligrams("45.910"))
        assertEquals(45_900L, GoldSplit.milligrams("45.9"))
        assertEquals(0L, GoldSplit.milligrams("-1.000"))
    }
}
