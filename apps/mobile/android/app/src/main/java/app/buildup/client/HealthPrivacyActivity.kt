package app.buildup.client

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Android la apre da "Norme sulla privacy" nei permessi di Health Connect. */
class HealthPrivacyActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.privacy_url)))) }
        finish()
    }
}
