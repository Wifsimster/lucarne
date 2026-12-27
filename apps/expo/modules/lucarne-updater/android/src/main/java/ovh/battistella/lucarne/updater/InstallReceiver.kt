package ovh.battistella.lucarne.updater

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import expo.modules.kotlin.Promise
import java.util.concurrent.ConcurrentHashMap

class InstallReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val sessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
    val promise = pending.remove(sessionId)
    when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
      PackageInstaller.STATUS_SUCCESS -> promise?.resolve("installed")
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        val confirmation = confirmationOf(intent)
        if (intent.getBooleanExtra(EXTRA_INTERACTIVE, false) && confirmation != null) {
          context.startActivity(confirmation.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          promise?.resolve("prompt")
        } else {
          runCatching { context.packageManager.packageInstaller.abandonSession(sessionId) }
          promise?.resolve("refused")
        }
      }
      else -> promise?.reject(
        "ERR_INSTALL",
        "$status ${intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)}",
        null
      )
    }
  }

  private fun confirmationOf(intent: Intent): Intent? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(Intent.EXTRA_INTENT)
    }

  companion object {
    const val EXTRA_INTERACTIVE = "interactive"
    val pending = ConcurrentHashMap<Int, Promise>()
  }
}
