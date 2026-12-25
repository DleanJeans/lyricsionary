package com.dleanjeans.phoneplayer

import android.app.SearchManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.provider.MediaStore

/** The app's notification listener (react-native-android-notification-listener): its permission is what lets the app see media sessions */
private const val LISTENER = "com.lesimoes.androidnotificationlistener.RNAndroidNotificationListener"

/** Music apps that may not say they are audio apps */
private val MUSIC_APPS = setOf(
  "com.spotify.music",
  "com.google.android.youtube",
  "com.google.android.apps.youtube.music",
  "com.amazon.mp3",
  "com.apple.android.music",
  "deezer.android.app",
  "com.soundcloud.android",
  "com.aspiro.tidal",
  "com.pandora.android",
)

/** Reads and controls the music app playing on this phone, through Android's media sessions */
class PhonePlayer(private val context: Context) {
  private fun isMusicApp(packageName: String): Boolean {
    if (packageName in MUSIC_APPS) return true
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    return try {
      context.packageManager.getApplicationInfo(packageName, 0).category == ApplicationInfo.CATEGORY_AUDIO
    } catch (e: Exception) {
      false
    }
  }

  private fun appName(packageName: String): String = try {
    val manager = context.packageManager
    manager.getApplicationLabel(manager.getApplicationInfo(packageName, 0)).toString()
  } catch (e: Exception) {
    ""
  }

  /** Playing, or about to: a seek or a new song buffers for a moment */
  private fun isPlaying(controller: MediaController): Boolean = when (controller.playbackState?.state) {
    PlaybackState.STATE_PLAYING,
    PlaybackState.STATE_BUFFERING,
    PlaybackState.STATE_CONNECTING,
    PlaybackState.STATE_FAST_FORWARDING,
    PlaybackState.STATE_REWINDING,
    PlaybackState.STATE_SKIPPING_TO_NEXT,
    PlaybackState.STATE_SKIPPING_TO_PREVIOUS -> true
    else -> false
  }

  /** The music app playing, else the one used last (Android lists them in that order); null without the permission */
  private fun controller(): MediaController? {
    val manager = context.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager ?: return null
    val sessions = try {
      manager.getActiveSessions(ComponentName(context, LISTENER))
    } catch (e: SecurityException) {
      return null
    }
    val music = sessions.filter { it.packageName != context.packageName && isMusicApp(it.packageName) }
    return music.firstOrNull { isPlaying(it) } ?: music.firstOrNull()
  }

  private fun positionMs(state: PlaybackState?): Double {
    if (state == null || state.position < 0) return 0.0
    if (state.state != PlaybackState.STATE_PLAYING || state.lastPositionUpdateTime <= 0) return state.position.toDouble()
    // The app reports its position now and then: moved along to this moment
    val since = SystemClock.elapsedRealtime() - state.lastPositionUpdateTime
    return state.position + since * state.playbackSpeed.toDouble()
  }

  /** What's playing, or null when no music app is open or the permission is missing */
  fun state(): Map<String, Any>? {
    val controller = controller() ?: return null
    val metadata = controller.metadata ?: return null
    val title = metadata.getText(MediaMetadata.METADATA_KEY_TITLE)?.toString()
      ?: metadata.getText(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)?.toString()
      ?: return null
    val artist = metadata.getText(MediaMetadata.METADATA_KEY_ARTIST)?.toString()
      ?: metadata.getText(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)?.toString()
      ?: metadata.getText(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)?.toString()
      ?: ""
    return mapOf(
      "packageName" to controller.packageName,
      "appName" to appName(controller.packageName),
      "title" to title,
      "artist" to artist,
      "durationMs" to metadata.getLong(MediaMetadata.METADATA_KEY_DURATION).coerceAtLeast(0).toDouble(),
      "positionMs" to positionMs(controller.playbackState),
      "isPlaying" to isPlaying(controller),
    )
  }

  private fun can(controller: MediaController, action: Long): Boolean =
    ((controller.playbackState?.actions ?: 0L) and action) != 0L

  /** False when no music app is open */
  fun play(): Boolean {
    (controller() ?: return false).transportControls.play()
    return true
  }

  fun pause(): Boolean {
    (controller() ?: return false).transportControls.pause()
    return true
  }

  /** False when no music app is open, or the one open can't be moved to a moment of the song */
  fun seekTo(positionMs: Double): Boolean {
    val controller = controller() ?: return false
    if (!can(controller, PlaybackState.ACTION_SEEK_TO)) return false
    controller.transportControls.seekTo(positionMs.toLong())
    return true
  }

  private fun songExtras(title: String, artist: String) = Bundle().apply {
    putString(MediaStore.EXTRA_MEDIA_FOCUS, MediaStore.Audio.Media.ENTRY_CONTENT_TYPE)
    putString(MediaStore.EXTRA_MEDIA_TITLE, title)
    if (artist.isNotEmpty()) putString(MediaStore.EXTRA_MEDIA_ARTIST, artist)
  }

  /** Asks the open music app to find and play a song, staying in this app. False when it doesn't take searches */
  fun playFromSearch(title: String, artist: String): Boolean {
    val controller = controller() ?: return false
    if (!can(controller, PlaybackState.ACTION_PLAY_FROM_SEARCH)) return false
    controller.transportControls.playFromSearch("$title $artist".trim(), songExtras(title, artist))
    return true
  }

  /** Opens a music app on a song: the one used last when it takes searches, else the phone's own choice. False when none does */
  fun openAndPlay(title: String, artist: String): Boolean {
    val intent = Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
      putExtras(songExtras(title, artist))
      putExtra(SearchManager.QUERY, "$title $artist".trim())
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    val lastUsed = controller()?.packageName
    val choices = listOfNotNull(lastUsed?.let { Intent(intent).setPackage(it) }, intent)
    for (choice in choices) {
      if (choice.resolveActivity(context.packageManager) == null) continue
      try {
        context.startActivity(choice)
        return true
      } catch (e: Exception) {
        // The app refused: the phone's own choice is tried next
      }
    }
    return false
  }
}
