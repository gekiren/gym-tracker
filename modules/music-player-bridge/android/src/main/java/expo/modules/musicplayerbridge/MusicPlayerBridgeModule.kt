package expo.modules.musicplayerbridge

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

class MusicPlayerBridgeModule : Module() {
  companion object {
    private const val MUSIC_PLAYER_PACKAGE = "com.antigravity.musicplayer"
    private const val MUSIC_PLAYER_RECEIVER = "expo.modules.audioequalizer.ExternalControlReceiver"
    private const val ACTION_REMOTE_COMMAND = "com.antigravity.musicplayer.ACTION_REMOTE_COMMAND"
    private const val ORDERED_BROADCAST_TIMEOUT_MS = 3000L
  }

  private fun isPackageInstalled(context: Context): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        context.packageManager.getPackageInfo(
          MUSIC_PLAYER_PACKAGE,
          PackageManager.PackageInfoFlags.of(0)
        )
      } else {
        @Suppress("DEPRECATION")
        context.packageManager.getPackageInfo(MUSIC_PLAYER_PACKAGE, 0)
      }
      true
    } catch (_: PackageManager.NameNotFoundException) {
      false
    } catch (_: Exception) {
      false
    }
  }

  override fun definition() = ModuleDefinition {
    Name("MusicPlayerBridge")

    Function("isMusicPlayerInstalled") {
      val context = appContext.reactContext ?: return@Function false
      isPackageInstalled(context)
    }

    AsyncFunction("sendRemoteCommand") { command: String, playlistId: String?, shuffle: Boolean, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(
          mapOf(
            "success" to false,
            "mode" to "error",
            "error" to "React context unavailable"
          )
        )
        return@AsyncFunction
      }

      if (!isPackageInstalled(context)) {
        promise.resolve(
          mapOf(
            "success" to false,
            "mode" to "not_installed"
          )
        )
        return@AsyncFunction
      }

      val settled = AtomicBoolean(false)
      val mainHandler = Handler(Looper.getMainLooper())

      fun launchColdFallback() {
        try {
          val launchIntent = context.packageManager.getLaunchIntentForPackage(MUSIC_PLAYER_PACKAGE)
          if (launchIntent == null) {
            promise.resolve(
              mapOf(
                "success" to false,
                "mode" to "error",
                "error" to "Launch intent not found"
              )
            )
            return
          }

          launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
          launchIntent.putExtra("command", command)
          launchIntent.putExtra("remoteCommand", command)
          if (!playlistId.isNullOrEmpty()) {
            launchIntent.putExtra("playlistId", playlistId)
          }
          launchIntent.putExtra("shuffle", shuffle)
          launchIntent.putExtra("autoReturn", true)

          val activity = appContext.currentActivity
          if (activity != null) {
            activity.startActivity(launchIntent)
          } else {
            context.startActivity(launchIntent)
          }

          promise.resolve(
            mapOf(
              "success" to true,
              "mode" to "cold"
            )
          )
        } catch (e: Exception) {
          promise.resolve(
            mapOf(
              "success" to false,
              "mode" to "error",
              "error" to (e.message ?: "Failed to launch music player")
            )
          )
        }
      }

      val timeoutRunnable = Runnable {
        if (settled.compareAndSet(false, true)) {
          launchColdFallback()
        }
      }

      val resultReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
          if (settled.compareAndSet(false, true)) {
            mainHandler.removeCallbacks(timeoutRunnable)
            if (resultCode == Activity.RESULT_OK) {
              promise.resolve(
                mapOf(
                  "success" to true,
                  "mode" to "warm"
                )
              )
            } else {
              launchColdFallback()
            }
          }
        }
      }

      val broadcastIntent = Intent(ACTION_REMOTE_COMMAND).apply {
        setPackage(MUSIC_PLAYER_PACKAGE)
        component = ComponentName(MUSIC_PLAYER_PACKAGE, MUSIC_PLAYER_RECEIVER)
        putExtra("command", command)
        if (!playlistId.isNullOrEmpty()) {
          putExtra("playlistId", playlistId)
        }
        putExtra("shuffle", shuffle)
        putExtra("autoReturn", false)
      }

      mainHandler.postDelayed(timeoutRunnable, ORDERED_BROADCAST_TIMEOUT_MS)

      try {
        context.sendOrderedBroadcast(
          broadcastIntent,
          null,
          resultReceiver,
          mainHandler,
          Activity.RESULT_CANCELED,
          null,
          null
        )
      } catch (e: Exception) {
        if (settled.compareAndSet(false, true)) {
          mainHandler.removeCallbacks(timeoutRunnable)
          launchColdFallback()
        }
      }
    }
  }
}
