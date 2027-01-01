package com.dleanjeans.phoneaudio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executors
import kotlin.concurrent.thread
import kotlin.math.abs
import kotlin.math.max

/** Carries the service's events to the module */
object CaptureEvents {
  var sink: ((String, Bundle) -> Unit)? = null

  fun send(name: String, body: Bundle = Bundle()) {
    sink?.invoke(name, body)
  }
}

private const val SAMPLE_RATE = 16000
private const val CHANNEL = "phone-audio"
private const val NOTIFICATION = 7663
private const val WAV_HEADER = 44

/** Where the last capture is kept, to play it back */
fun recordingFile(context: Context) = File(context.cacheDir, "phone-audio.wav")

private fun wavHeader(dataBytes: Int): ByteArray =
  ByteBuffer.allocate(WAV_HEADER).order(ByteOrder.LITTLE_ENDIAN)
    .put("RIFF".toByteArray()).putInt(36 + dataBytes).put("WAVE".toByteArray())
    .put("fmt ".toByteArray()).putInt(16).putShort(1).putShort(1)
    .putInt(SAMPLE_RATE).putInt(SAMPLE_RATE * 2).putShort(2).putShort(16)
    .put("data".toByteArray()).putInt(dataBytes)
    .array()

/**
 * Records what other apps play and hands it to speech recognition through a pipe. Android only lets the
 * capture run while a foreground service of this kind does.
 */
class CaptureService : Service() {
  companion object {
    const val RESULT_CODE = "resultCode"
    const val RESULT_DATA = "resultData"
    const val LANGUAGE = "language"
    const val HINTS = "hints"
  }

  private val main = Handler(Looper.getMainLooper())
  private var projection: MediaProjection? = null
  private var record: AudioRecord? = null
  private var recognizer: SpeechRecognizer? = null

  @Volatile private var pipe: ParcelFileDescriptor.AutoCloseOutputStream? = null
  private var readSide: ParcelFileDescriptor? = null
  private var recording: Thread? = null

  // Apart from the recording, so a recognizer that stops reading can't stall it
  private val feed = Executors.newSingleThreadExecutor()

  @Volatile private var running = false
  private var language = "en"
  private var hints = ArrayList<String>()
  private var sessionStarted = 0L
  private var shortSessions = 0

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null || running || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      if (!running) stopSelf()
      return START_NOT_STICKY
    }
    try {
      startForeground(
        NOTIFICATION,
        notification(),
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE,
      )
      language = intent.getStringExtra(LANGUAGE) ?: "en"
      hints = intent.getStringArrayListExtra(HINTS) ?: ArrayList()
      val data = intent.getParcelableExtra(RESULT_DATA, Intent::class.java)!!
      val manager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
      val made = manager.getMediaProjection(intent.getIntExtra(RESULT_CODE, 0), data)!!
      projection = made
      made.registerCallback(
        object : MediaProjection.Callback() {
          override fun onStop() {
            if (running) fail("The capture was stopped.")
          }
        },
        main,
      )
      running = true
      startRecording(made)
      listen()
    } catch (e: Exception) {
      fail("Capture couldn't start: ${e.message}")
    }
    return START_NOT_STICKY
  }

  private fun notification(): Notification {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.createNotificationChannel(NotificationChannel(CHANNEL, "Listening to the song", NotificationManager.IMPORTANCE_LOW))
    return Notification.Builder(this, CHANNEL)
      .setContentTitle("Listening to the song")
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setOngoing(true)
      .build()
  }

  @Suppress("MissingPermission")
  private fun startRecording(from: MediaProjection) {
    val config = AudioPlaybackCaptureConfiguration.Builder(from)
      .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
      .addMatchingUsage(AudioAttributes.USAGE_GAME)
      .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
      .build()
    val format = AudioFormat.Builder()
      .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
      .setSampleRate(SAMPLE_RATE)
      .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
      .build()
    val size = max(AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), SAMPLE_RATE)
    val made = AudioRecord.Builder()
      .setAudioFormat(format)
      .setBufferSizeInBytes(size)
      .setAudioPlaybackCaptureConfig(config)
      .build()
    record = made
    made.startRecording()
    recording = thread(name = "phone-audio") {
      val file = RandomAccessFile(recordingFile(this@CaptureService), "rw")
      file.setLength(0)
      file.write(wavHeader(0))
      var saved = 0
      val buffer = ByteArray(3200)
      var peak = 0
      var told = SystemClock.elapsedRealtime()
      while (running) {
        val read = made.read(buffer, 0, buffer.size)
        if (read <= 0) continue
        var i = 0
        while (i + 1 < read) {
          val sample = (buffer[i].toInt() and 0xff) or (buffer[i + 1].toInt() shl 8)
          peak = max(peak, abs(sample.toShort().toInt()))
          i += 2
        }
        file.write(buffer, 0, read)
        saved += read
        val into = pipe
        if (into != null && !feed.isShutdown) {
          val copy = buffer.copyOf(read)
          feed.execute {
            try {
              into.write(copy)
            } catch (e: IOException) {
              // That session is over; the next one has its own pipe
            }
          }
        }
        // How loud the last second was: stays at 0 when the player doesn't let its sound be captured
        val now = SystemClock.elapsedRealtime()
        if (now - told >= 1000) {
          val body = Bundle().apply { putDouble("peak", peak / 32768.0) }
          main.post { if (running) CaptureEvents.send("onLevel", body) }
          peak = 0
          told = now
        }
      }
      // Now that its length is known
      file.seek(0)
      file.write(wavHeader(saved))
      file.close()
    }
  }

  private fun listen() {
    if (!running || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
    try {
      closeSession()
      val ends = ParcelFileDescriptor.createPipe()
      readSide = ends[0]
      pipe = ParcelFileDescriptor.AutoCloseOutputStream(ends[1])
      val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
        .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, ends[0])
        .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
        .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, SAMPLE_RATE)
        .putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
        .putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
        .putStringArrayListExtra(RecognizerIntent.EXTRA_BIASING_STRINGS, hints)
      val made = SpeechRecognizer.createSpeechRecognizer(this)
      recognizer = made
      made.setRecognitionListener(listener)
      sessionStarted = SystemClock.elapsedRealtime()
      made.startListening(intent)
    } catch (e: Exception) {
      fail("Speech recognition couldn't start: ${e.message}")
    }
  }

  private fun closeSession() {
    recognizer?.destroy()
    recognizer = null
    try {
      pipe?.close()
      readSide?.close()
    } catch (e: IOException) {
      // Already closed
    }
    pipe = null
    readSide = null
  }

  private fun sessionOver(code: Int) {
    if (!running) return
    CaptureEvents.send("onSessionEnd")
    shortSessions = if (SystemClock.elapsedRealtime() - sessionStarted < 1500) shortSessions + 1 else 0
    if (shortSessions >= 10) {
      fail("Speech recognition keeps stopping (error $code).")
      return
    }
    main.postDelayed({ listen() }, 200)
  }

  private fun result(results: Bundle?, isFinal: Boolean) {
    val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
    if (running && !text.isNullOrEmpty()) {
      CaptureEvents.send(
        "onResult",
        Bundle().apply {
          putString("transcript", text)
          putBoolean("isFinal", isFinal)
        },
      )
    }
  }

  private val listener = object : RecognitionListener {
    override fun onReadyForSpeech(params: Bundle?) {}
    override fun onBeginningOfSpeech() {}
    override fun onRmsChanged(rmsdB: Float) {}
    override fun onBufferReceived(buffer: ByteArray?) {}
    override fun onEndOfSpeech() {}
    override fun onEvent(eventType: Int, params: Bundle?) {}
    override fun onPartialResults(partialResults: Bundle?) = result(partialResults, false)
    override fun onSegmentResults(segmentResults: Bundle) = result(segmentResults, true)
    override fun onEndOfSegmentedSession() = sessionOver(0)

    override fun onResults(results: Bundle?) {
      result(results, true)
      sessionOver(0)
    }

    override fun onError(error: Int) {
      val message = when (error) {
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Speech recognition isn't allowed on this phone."
        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT, SpeechRecognizer.ERROR_SERVER ->
          "Speech recognition needs a connection."
        12, 13 -> "This phone can't recognize the song's language."
        else -> null
      }
      if (message != null) fail(message) else sessionOver(error)
    }
  }

  private fun fail(message: String) {
    CaptureEvents.send("onFail", Bundle().apply { putString("message", message) })
    running = false
    stopSelf()
  }

  override fun onDestroy() {
    running = false
    main.removeCallbacksAndMessages(null)
    try {
      record?.stop()
    } catch (e: IllegalStateException) {
      // Never started
    }
    recording?.join(1000)
    closeSession()
    feed.shutdownNow()
    record?.release()
    record = null
    projection?.stop()
    projection = null
    super.onDestroy()
  }
}
