package ovh.battistella.lucarne.updater

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

private const val TIMEOUT_MS = 30_000
private const val MAX_BYTES = 200L * 1024 * 1024

class UpdaterModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val apk: File
    get() = File(File(context.cacheDir, "updates").apply { mkdirs() }, "lucarne.apk")

  override fun definition() = ModuleDefinition {
    Name("LucarneUpdater")

    Function("canInstall") {
      Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()
    }

    Function("askPermission") {
      askPermission()
    }

    AsyncFunction("download") Coroutine { url: String, sha256: String ->
      withContext(Dispatchers.IO) { download(url, sha256) }
    }

    AsyncFunction("install") { interactive: Boolean, promise: Promise ->
      install(interactive, promise)
    }

    AsyncFunction("discard") {
      apk.delete()
      Unit
    }
  }

  private fun askPermission() {
    val own = Uri.fromParts("package", context.packageName, null)
    val screens = listOf(
      Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, own),
      Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES),
      Intent(Settings.ACTION_SECURITY_SETTINGS),
      Intent(Settings.ACTION_SETTINGS)
    )
    screens.firstOrNull { screen ->
      runCatching { context.startActivity(screen.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess
    }
  }

  private fun download(address: String, sha256: String) {
    if (apk.exists() && digestOf(apk) == sha256) return
    val url = URL(address)
    if (url.protocol != "https") throw IOException("adresse refusée")
    val partial = File(apk.parentFile, "lucarne.part")
    val connection = url.openConnection() as HttpURLConnection
    connection.connectTimeout = TIMEOUT_MS
    connection.readTimeout = TIMEOUT_MS
    try {
      if (connection.responseCode != HttpURLConnection.HTTP_OK) throw IOException("HTTP ${connection.responseCode}")
      connection.inputStream.use { input ->
        partial.outputStream().use { output ->
          val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
          var total = 0L
          while (true) {
            val read = input.read(buffer)
            if (read < 0) break
            total += read
            if (total > MAX_BYTES) throw IOException("fichier trop gros")
            output.write(buffer, 0, read)
          }
        }
      }
      if (digestOf(partial) != sha256) throw IOException("empreinte différente")
      apk.delete()
      if (!partial.renameTo(apk)) throw IOException("fichier non enregistré")
    } finally {
      connection.disconnect()
      partial.delete()
    }
  }

  private fun digestOf(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
      while (true) {
        val read = input.read(buffer)
        if (read < 0) break
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }

  private fun install(interactive: Boolean, promise: Promise) {
    val installer = context.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(context.packageName)
    params.setSize(apk.length())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val sessionId = installer.createSession(params)
    try {
      installer.openSession(sessionId).use { session ->
        session.openWrite("lucarne.apk", 0, apk.length()).use { output ->
          apk.inputStream().use { it.copyTo(output) }
          session.fsync(output)
        }
        val intent = Intent(context, InstallReceiver::class.java)
          .putExtra(InstallReceiver.EXTRA_INTERACTIVE, interactive)
        val mutable = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0
        val callback = PendingIntent.getBroadcast(
          context,
          sessionId,
          intent,
          PendingIntent.FLAG_UPDATE_CURRENT or mutable
        )
        InstallReceiver.pending[sessionId] = promise
        session.commit(callback.intentSender)
      }
    } catch (error: Exception) {
      InstallReceiver.pending.remove(sessionId)
      runCatching { installer.abandonSession(sessionId) }
      throw error
    }
  }
}
