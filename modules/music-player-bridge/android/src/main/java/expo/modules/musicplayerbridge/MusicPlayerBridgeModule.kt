package expo.modules.musicplayerbridge

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

class MusicPlayerBridgeModule : Module() {
  companion object {
    private const val MUSIC_PLAYER_PACKAGE = "com.antigravity.musicplayer"
    private const val MUSIC_PLAYER_RECEIVER = "expo.modules.audioequalizer.ExternalControlReceiver"
    private const val ACTION_REMOTE_COMMAND = "com.antigravity.musicplayer.ACTION_REMOTE_COMMAND"
    private const val ACTION_PLAYBACK_STATE = "com.antigravity.musicplayer.ACTION_PLAYBACK_STATE"
    private const val ORDERED_BROADCAST_TIMEOUT_MS = 3000L
    private const val GET_STATE_TIMEOUT_MS = 1500L
  }

  private var playbackStateReceiver: BroadcastReceiver? = null
  private var playbackStateReceiverContext: Context? = null
  private var isPlaybackReceiverRegistered = false

  private fun emptyPlaybackState(): Map<String, Any> = mapOf(
    "hasTrack" to false,
    "title" to "",
    "artist" to "",
    "isPlaying" to false,
    "timestamp" to 0.0
  )

  private fun extractPlaybackStateFromBundle(bundle: Bundle?): Map<String, Any> {
    if (bundle == null) return emptyPlaybackState()
    val title = bundle.getString("title") ?: ""
    val rawHasTrack = bundle.getBoolean("hasTrack", false)
    val hasTrack = rawHasTrack && title.isNotBlank()
    val artist = if (hasTrack) (bundle.getString("artist") ?: "") else ""
    val isPlaying = if (hasTrack) bundle.getBoolean("isPlaying", false) else false
    val timestamp = bundle.getLong("timestamp", 0L).toDouble()
    return mapOf(
      "hasTrack" to hasTrack,
      "title" to if (hasTrack) title else "",
      "artist" to artist,
      "isPlaying" to isPlaying,
      "timestamp" to timestamp
    )
  }

  private fun registerPlaybackStateReceiver(context: Context?) {
    if (isPlaybackReceiverRegistered || context == null) return
    val appCtx = context.applicationContext ?: context
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(ctx: Context?, intent: Intent?) {
        if (intent?.action != ACTION_PLAYBACK_STATE) return
        val payload = extractPlaybackStateFromBundle(intent.extras)
        try {
          sendEvent("onPlaybackStateChanged", payload)
        } catch (_: Exception) {}
      }
    }
    try {
      ContextCompat.registerReceiver(
        appCtx,
        receiver,
        IntentFilter(ACTION_PLAYBACK_STATE),
        ContextCompat.RECEIVER_EXPORTED
      )
      playbackStateReceiver = receiver
      playbackStateReceiverContext = appCtx
      isPlaybackReceiverRegistered = true
    } catch (_: Exception) {
      playbackStateReceiver = null
      playbackStateReceiverContext = null
      isPlaybackReceiverRegistered = false
    }
  }

  private fun unregisterPlaybackStateReceiver() {
    val receiver = playbackStateReceiver
    val ctx = playbackStateReceiverContext
    if (isPlaybackReceiverRegistered && receiver != null && ctx != null) {
      try {
        ctx.unregisterReceiver(receiver)
      } catch (_: Exception) {}
    }
    playbackStateReceiver = null
    playbackStateReceiverContext = null
    isPlaybackReceiverRegistered = false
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

    Events("onPlaybackStateChanged")

    OnCreate {
      registerPlaybackStateReceiver(appContext.reactContext)
    }

    OnDestroy {
      unregisterPlaybackStateReceiver()
    }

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

    AsyncFunction("getPlaybackState") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null || !isPackageInstalled(context)) {
        promise.resolve(emptyPlaybackState())
        return@AsyncFunction
      }

      val settled = AtomicBoolean(false)
      val mainHandler = Handler(Looper.getMainLooper())

      val timeoutRunnable = Runnable {
        if (settled.compareAndSet(false, true)) {
          promise.resolve(emptyPlaybackState())
        }
      }

      val resultReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
          if (settled.compareAndSet(false, true)) {
            mainHandler.removeCallbacks(timeoutRunnable)
            if (resultCode == Activity.RESULT_OK) {
              promise.resolve(extractPlaybackStateFromBundle(getResultExtras(false)))
            } else {
              promise.resolve(emptyPlaybackState())
            }
          }
        }
      }

      val broadcastIntent = Intent(ACTION_REMOTE_COMMAND).apply {
        setPackage(MUSIC_PLAYER_PACKAGE)
        component = ComponentName(MUSIC_PLAYER_PACKAGE, MUSIC_PLAYER_RECEIVER)
        putExtra("command", "get_state")
      }

      mainHandler.postDelayed(timeoutRunnable, GET_STATE_TIMEOUT_MS)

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
      } catch (_: Exception) {
        if (settled.compareAndSet(false, true)) {
          mainHandler.removeCallbacks(timeoutRunnable)
          promise.resolve(emptyPlaybackState())
        }
      }
    }
  }
}
