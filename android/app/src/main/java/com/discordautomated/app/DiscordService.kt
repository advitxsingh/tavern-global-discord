package com.discordautomated.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

data class BotState(
    val running: Boolean = false,
    val username: String? = null,
    val error: String? = null
)

class DiscordService : Service() {
    companion object {
        private const val CHANNEL_ID = "discord_auto_channel"
        private const val NOTIF_ID = 101
        val state = AtomicReference(BotState())
        var onStateChange: ((BotState) -> Unit)? = null

        private fun updateState(newState: BotState) {
            state.set(newState)
            onStateChange?.invoke(newState)
        }
    }

    private val client = OkHttpClient.Builder().readTimeout(0, TimeUnit.MILLISECONDS).build()
    private var ws: WebSocket? = null
    private var heartbeat: ScheduledExecutorService? = null
    private var seq: Int? = null
    private var selfUserId: String? = null
    @Volatile private var shouldRun = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(CHANNEL_ID, "Discord Automated", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val cfg = Prefs.load(this)
        if (cfg.token.isBlank() || cfg.channelId.isBlank()) {
            updateState(BotState(running = false, error = "Token and Channel ID are required."))
            stopSelf()
            return START_NOT_STICKY
        }

        shouldRun = true
        startForeground(NOTIF_ID, buildNotification("Connecting..."))
        updateState(BotState(running = true))
        connect(cfg.token)
        return START_STICKY
    }

    private fun connect(token: String) {
        ws?.cancel()
        heartbeat?.shutdownNow()
        val req = Request.Builder().url("wss://gateway.discord.gg/?v=10&encoding=json").build()
        ws = client.newWebSocket(req, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                handleGateway(webSocket, token, text)
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                if (code == 4004) {
                    shouldRun = false
                    updateState(BotState(running = false, error = "An invalid token was provided."))
                    stopSelf()
                }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                reconnectIfNeeded(token, if (code == 4004) "An invalid token was provided." else null)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                reconnectIfNeeded(token, t.message)
            }
        })
    }

    private fun reconnectIfNeeded(token: String, err: String?) {
        heartbeat?.shutdownNow()
        if (!shouldRun) return
        updateState(BotState(running = true, error = err))
        Executors.newSingleThreadScheduledExecutor().schedule({
            if (shouldRun) connect(token)
        }, 4, TimeUnit.SECONDS)
    }

    private fun handleGateway(webSocket: WebSocket, token: String, raw: String) {
        val json = JSONObject(raw)
        if (!json.isNull("s")) seq = json.getInt("s")

        when (json.optInt("op")) {
            10 -> {
                val interval = json.getJSONObject("d").getLong("heartbeat_interval")
                heartbeat?.shutdownNow()
                heartbeat = Executors.newSingleThreadScheduledExecutor()
                heartbeat?.scheduleAtFixedRate({
                    webSocket.send(JSONObject().put("op", 1).put("d", seq ?: JSONObject.NULL).toString())
                }, interval, interval, TimeUnit.MILLISECONDS)

                val props = JSONObject().put("os", "android").put("browser", "Discord Android").put("device", "android")
                val identify = JSONObject().put("op", 2).put("d", JSONObject().put("token", token).put("properties", props))
                webSocket.send(identify.toString())
            }
            0 -> {
                val event = json.optString("t")
                val d = json.optJSONObject("d") ?: return
                if (event == "READY") {
                    val user = d.optJSONObject("user")
                    selfUserId = user?.optString("id")
                    val name = user?.optString("username") ?: "Connected"
                    updateState(BotState(running = true, username = name))
                    getSystemService(NotificationManager::class.java).notify(NOTIF_ID, buildNotification("Active ($name)"))
                } else if (event == "MESSAGE_CREATE") {
                    val cfg = Prefs.load(this)
                    val chId = d.optString("channel_id")
                    val msgId = d.optString("id")
                    val authorId = d.optJSONObject("author")?.optString("id") ?: ""
                    if (chId == cfg.channelId && (cfg.userId.isBlank() || authorId == cfg.userId)) {
                        react(cfg.token, chId, msgId, cfg.emoji)
                    }
                }
            }
            7 -> webSocket.close(4000, "Reconnect")
        }
    }

    private fun react(token: String, channelId: String, messageId: String, rawEmoji: String) {
        val customMatch = Regex("""^<a?:([^:]+:\d+)>$""").find(rawEmoji.trim())
        val emojiPart = customMatch?.groupValues?.get(1) ?: rawEmoji.trim()
        val encoded = URLEncoder.encode(emojiPart, "UTF-8").replace("+", "%20")
        val url = "https://discord.com/api/v10/channels/$channelId/messages/$messageId/reactions/$encoded/@me"
        val req = Request.Builder()
            .url(url)
            .put("".toRequestBody(null))
            .header("Authorization", token)
            .header("Content-Length", "0")
            .build()

        client.newCall(req).enqueue(object : okhttp3.Callback {
            override fun onFailure(call: okhttp3.Call, e: java.io.IOException) {
                updateState(state.get().copy(error = e.message))
            }
            override fun onResponse(call: okhttp3.Call, response: Response) {
                if (!response.isSuccessful) {
                    updateState(state.get().copy(error = "React failed: HTTP ${response.code}"))
                }
                response.close()
            }
        })
    }

    private fun buildNotification(text: String): Notification {
        val pi = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Discord Automated")
            .setContentText(text)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(pi)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        shouldRun = false
        heartbeat?.shutdownNow()
        ws?.close(1000, "Stopped")
        updateState(BotState(running = false))
        super.onDestroy()
    }
}
