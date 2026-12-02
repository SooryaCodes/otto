package com.zevoralabs.otto.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.zevoralabs.otto.R
import com.zevoralabs.otto.ui.format.PhotoUrls
import com.zevoralabs.otto.ui.nav.LocalContainer
import com.zevoralabs.otto.ui.theme.OttoColors
import com.zevoralabs.otto.ui.theme.OttoShapes
import com.zevoralabs.otto.ui.theme.OttoType
import java.io.File

/** A weighing photo, rounded 14 dp: a file on this phone or a URL from the API. */
@Composable
fun WeighingThumb(photoUrl: String?, localPath: String? = null, size: Dp = 48.dp, modifier: Modifier = Modifier) {
    val settings by LocalContainer.current.settings.settings.collectAsStateWithLifecycle()
    val model: Any? = localPath?.let(::File)?.takeIf { it.exists() } ?: PhotoUrls.resolve(photoUrl, settings.baseUrl)
    if (model == null) {
        ThumbPlaceholder(modifier)
    } else {
        AsyncImage(
            model = model,
            contentDescription = stringResource(R.string.photo),
            contentScale = ContentScale.Crop,
            modifier = modifier.size(size).clip(OttoShapes.Row).background(OttoColors.Surface2),
        )
    }
}

/** A weighing: photo, the weight at heading size, what and when in ink-2, status on the right. */
@Composable
fun WeighingRow(
    weight: String?,
    note: String,
    photoUrl: String?,
    localPath: String? = null,
    onClick: (() -> Unit)? = null,
    status: @Composable () -> Unit,
) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 64.dp)
            .clip(OttoShapes.Row)
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 8.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        WeighingThumb(photoUrl, localPath)
        Spacer(Modifier.width(14.dp))
        // Status beside the weight, so the note gets the full width below: Malayalam and Tamil notes
        // were cut to "1 ഡിസം,..." when the status took a column of its own.
        Column(Modifier.weight(1f)) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Weight(weight, Modifier.weight(1f))
                Spacer(Modifier.width(12.dp))
                status()
            }
            Text(note, style = OttoType.Note, maxLines = 3, overflow = TextOverflow.Ellipsis)
        }
    }
}
