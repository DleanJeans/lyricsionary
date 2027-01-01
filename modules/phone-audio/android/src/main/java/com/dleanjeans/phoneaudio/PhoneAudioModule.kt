package com.dleanjeans.phoneaudio

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.media.projection.MediaProjectionConfig
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val REQUEST_CAPTURE = 7663

/** Recognizes the speech in what the phone itself is playing, earbuds or not (LYR-663). Android 13+ */
class PhoneAudioModule : Module() {
  private var pending: Promise? = null
  private var player: MediaPlayer? = null
  private var language = "en"
  private var hints: List<String> = emptyList()

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PhoneAudio")
    Events("onResult", "onLevel", "onSessionEnd", "onFail", "onPlayed")

    OnCreate {
      CaptureEvents.sink = { name: String, body: Bundle -> sendEvent(name, body) }
    }

    OnDestroy {
      stopPlaying()
      stop()
      CaptureEvents.sink = null
    }

    // Asks for the screen capture permission, then starts. Resolves false when it's turned down.
    AsyncFunction("start") { lang: String, words: List<String>, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        promise.reject("ERR_PHONE_AUDIO", "Phone audio needs Android 13 or newer.", null)
      } else {
        stopPlaying()
        stop()
        pending = promise
        language = lang
        hints = words
        val manager = activity.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        // The whole screen, so the player's sound is included whichever app it is
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
          manager.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
        } else {
          manager.createScreenCaptureIntent()
        }
        activity.startActivityForResult(intent, REQUEST_CAPTURE)
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stop") { stop() }.runOnQueue(Queues.MAIN)

    // Plays the last capture; false when there's none
    AsyncFunction("playRecording") {
      stopPlaying()
      val file = recordingFile(context)
      if (file.length() <= 44) {
        false
      } else {
        val made = MediaPlayer()
        made.setDataSource(file.absolutePath)
        made.setOnCompletionListener {
          stopPlaying()
          sendEvent("onPlayed", Bundle())
        }
        made.prepare()
        made.start()
        player = made
        true
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("stopPlaying") { stopPlaying() }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      val promise = pending
      if (payload.requestCode == REQUEST_CAPTURE && promise != null) {
        pending = null
        val data = payload.data
        if (payload.resultCode == Activity.RESULT_OK && data != null) {
          val intent = Intent(context, CaptureService::class.java)
            .putExtra(CaptureService.RESULT_CODE, payload.resultCode)
            .putExtra(CaptureService.RESULT_DATA, data)
            .putExtra(CaptureService.LANGUAGE, language)
            .putStringArrayListExtra(CaptureService.HINTS, ArrayList(hints))
          try {
            context.startForegroundService(intent)
            promise.resolve(true)
          } catch (e: Exception) {
            promise.reject("ERR_PHONE_AUDIO", e.message ?: "Capture couldn't start.", e)
          }
        } else {
          promise.resolve(false)
        }
      }
    }
  }

  private fun stopPlaying() {
    player?.release()
    player = null
  }

  private fun stop() {
    pending?.resolve(false)
    pending = null
    appContext.reactContext?.let { it.stopService(Intent(it, CaptureService::class.java)) }
  }
}
