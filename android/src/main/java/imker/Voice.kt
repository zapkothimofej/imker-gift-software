package imker.android

import android.annotation.SuppressLint
import android.media.*
import android.util.Base64
import androidx.compose.runtime.*
import com.google.gson.JsonObject
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.*
import kotlinx.coroutines.*
import okhttp3.*
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody.Companion.toRequestBody

class Voice(private val ru: Boolean) {
    enum class Phase {
        Starting,
        Recording,
        Transcribing,
    }

    var phase by mutableStateOf(Phase.Starting)
        private set

    var seconds by mutableIntStateOf(0)
        private set

    var level by mutableFloatStateOf(0f)
        private set

    var connected by mutableStateOf(false)
        private set

    var fallback by mutableStateOf(false)
        private set

    @Volatile private var aborted = false
    @Volatile private var tokenCall: Call? = null
    @Volatile private var upload: Call? = null
    @Volatile var stop = false

    fun cancel() {
        aborted = true
        stop = true
        socket?.cancel()
        answer.complete("")
        tokenCall?.cancel()
        upload?.cancel()
    }

    private fun checkActive() {
        if (aborted) throw CancellationException("Diktat")
    }

    private val language = if (ru) "ru" else "de"
    private val pcm = ByteArrayOutputStream()
    private val answer = CompletableDeferred<String>()
    private val live = CompletableDeferred<WebSocket>()
    @Volatile private var socket: WebSocket? = null

    private fun connect(partial: (String) -> Unit) {
        val token =
            Network.post(
                    "scribe-token",
                    Network.body(emptyMap<String, String>()),
                    mapOf("X-Imker-Dictation" to "live"),
                    onCall = {
                        tokenCall = it
                        checkActive()
                    },
                )["token"]
                .asString
        val url =
            "https://api.elevenlabs.io/v1/speech-to-text/realtime"
                .toHttpUrl()
                .newBuilder()
                .addQueryParameter("token", token)
                .addQueryParameter("model_id", "scribe_v3_live")
                .addQueryParameter("language_code", language)
                .addQueryParameter("audio_format", "pcm_16000")
                .addQueryParameter("commit_strategy", "manual")
                .build()
        checkActive()
        socket =
            Network.client.newWebSocket(
                Request.Builder().url(url).build(),
                object : WebSocketListener() {
                    private var accepted = ""

                    override fun onMessage(webSocket: WebSocket, text: String) {
                        try {
                            val event = json.fromJson(text, JsonObject::class.java)
                            when (event["message_type"].asString) {
                                "session_started" -> {
                                    connected = true
                                    live.complete(webSocket)
                                }
                                "partial_transcript" -> partial(accepted + event["text"].asString)
                                "committed_transcript" -> {
                                    accepted += event["text"].asString + " "
                                    partial(accepted)
                                    if (stop) answer.complete(accepted.trim())
                                }
                                else -> answer.complete("")
                            }
                        } catch (_: Exception) {
                            answer.complete("")
                        }
                    }

                    override fun onFailure(
                        webSocket: WebSocket,
                        t: Throwable,
                        response: Response?,
                    ) {
                        answer.complete("")
                    }
                },
            )
    }

    private fun send(ws: WebSocket, bytes: ByteArray, first: Boolean, commit: Boolean = false) {
        val data =
            mutableMapOf<String, Any>(
                "message_type" to "input_audio_chunk",
                "audio_base_64" to Base64.encodeToString(bytes, Base64.NO_WRAP),
                "sample_rate" to 16000,
                "commit" to commit,
            )
        if (first)
            data["previous_text"] =
                if (ru) "Осмотр улья на пасеке." else "Durchsicht am Bienenstand."
        if (!ws.send(json.toJson(data))) answer.complete("")
    }

    @SuppressLint("MissingPermission")
    suspend fun record(partial: (String) -> Unit): String =
        withContext(Dispatchers.IO) {
            val mic =
                AudioRecord(
                    MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    16000,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    maxOf(
                        16000,
                        AudioRecord.getMinBufferSize(
                            16000,
                            AudioFormat.CHANNEL_IN_MONO,
                            AudioFormat.ENCODING_PCM_16BIT,
                        ),
                    ),
                )
            val connecting = launch {
                try {
                    connect(partial)
                } catch (_: Exception) {
                    answer.complete("")
                }
            }
            try {
                mic.startRecording()
                check(mic.recordingState == AudioRecord.RECORDSTATE_RECORDING)
                phase = Phase.Recording
                var sent = 0
                val frame = ByteArray(3200)
                while (!stop && pcm.size() < MAX_PCM) {
                    ensureActive()
                    val count = mic.read(frame, 0, minOf(frame.size, MAX_PCM - pcm.size()))
                    check(count > 0)
                    pcm.write(frame, 0, count)
                    seconds = pcm.size() / 32000
                    var sum = 0.0
                    for (i in 0 until count - 1 step 2) {
                        val sample = (frame[i].toInt() and 255) or (frame[i + 1].toInt() shl 8)
                        sum += sample.toDouble() * sample
                    }
                    val rms = sqrt(sum / max(1, count / 2)) / 32768.0
                    level =
                        ((20 * log10(rms.coerceAtLeast(.00001)) + 50) / 38)
                            .coerceIn(0.0, 1.0)
                            .toFloat()
                    fallback = answer.isCompleted
                    if (live.isCompleted && !answer.isCompleted) {
                        val data =
                            if (sent == pcm.size() - count) frame.copyOf(count)
                            else pcm.toByteArray().copyOfRange(sent, pcm.size())
                        send(live.await(), data, sent == 0)
                        sent = pcm.size()
                    }
                }
                stop = true
                mic.stop()
                checkActive()
                phase = Phase.Transcribing
                ensureActive()
                if (sent > 0 && !answer.isCompleted)
                    send(live.await(), ByteArray(6400), false, true)
                val text = if (sent > 0) withTimeoutOrNull(4500) { answer.await() } else null
                if (text.isNullOrBlank()) retry() else text
            } finally {
                mic.release()
                tokenCall?.cancel()
                withContext(NonCancellable) {
                    connecting.join()
                    socket?.cancel()
                }
            }
        }

    fun retry(): String {
        checkActive()
        phase = Phase.Transcribing
        val wav = transcriptionWav(pcm.toByteArray())
        val form =
            MultipartBody.Builder()
                .setType(MultipartBody.FORM)
                .addFormDataPart("language", language)
                .addFormDataPart(
                    "audio",
                    "note.wav",
                    wav.toRequestBody("audio/wav".toMediaType()),
                )
                .build()
        return Network.post(
                "transcribe",
                form,
                onCall = {
                    upload = it
                    checkActive()
                },
            )["text"]
            .asString
            .trim()
            .also {
                require(it.isNotBlank())
            }
    }
}

internal const val MAX_PCM = 180 * 32000

internal fun transcriptionWav(raw: ByteArray): ByteArray {
    val reduce = raw.size + 44 > 4_000_000
    val rate = if (reduce) 8000 else 16000
    val n = if (reduce) raw.size / 4 * 2 else raw.size
    require(n > 0)
    val wav = ByteBuffer.allocate(44 + n).order(ByteOrder.LITTLE_ENDIAN)
    wav.put("RIFF".toByteArray())
        .putInt(36 + n)
        .put("WAVEfmt ".toByteArray())
        .putInt(16)
        .putShort(1)
        .putShort(1)
        .putInt(rate)
        .putInt(rate * 2)
        .putShort(2)
        .putShort(16)
        .put("data".toByteArray())
        .putInt(n)
    if (!reduce) wav.put(raw)
    else {
        // Average adjacent PCM16 samples before decimating for the 4 MB fallback.
        val input = ByteBuffer.wrap(raw).order(ByteOrder.LITTLE_ENDIAN)
        while (input.remaining() >= 4) wav.putShort(
            ((input.short.toInt() + input.short.toInt()) / 2).toShort()
        )
    }
    return wav.array()
}
