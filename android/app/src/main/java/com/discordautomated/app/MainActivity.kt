package com.discordautomated.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat

class MainActivity : AppCompatActivity() {
    private lateinit var statusBadge: TextView
    private lateinit var errorText: TextView
    private lateinit var toggleBtn: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        }

        statusBadge = findViewById(R.id.statusBadge)
        errorText = findViewById(R.id.errorText)
        toggleBtn = findViewById(R.id.toggleBtn)
        val updateBtn = findViewById<Button>(R.id.updateBtn)
        val tokenInput = findViewById<EditText>(R.id.tokenInput)

        Updater.check { info ->
            if (info != null) {
                runOnUiThread {
                    updateBtn.text = "Update to v${info.version}"
                    updateBtn.visibility = View.VISIBLE
                    updateBtn.setOnClickListener {
                        updateBtn.isEnabled = false
                        updateBtn.text = "Downloading..."
                        Updater.downloadAndInstall(this, info.apkUrl) { err ->
                            runOnUiThread {
                                updateBtn.isEnabled = true
                                updateBtn.text = err ?: "Update to v${info.version}"
                            }
                        }
                    }
                }
            }
        }
        val channelInput = findViewById<EditText>(R.id.channelInput)
        val userInput = findViewById<EditText>(R.id.userInput)
        val emojiInput = findViewById<EditText>(R.id.emojiInput)

        val cfg = Prefs.load(this)
        channelInput.setText(cfg.channelId)
        userInput.setText(cfg.userId)
        emojiInput.setText(cfg.emoji)

        findViewById<Button>(R.id.saveBtn).setOnClickListener {
            val existing = Prefs.load(this)
            val newToken = tokenInput.text.toString().trim().ifEmpty { existing.token }
            Prefs.save(
                this,
                BotConfig(
                    token = newToken,
                    channelId = channelInput.text.toString().trim(),
                    userId = userInput.text.toString().trim(),
                    emoji = emojiInput.text.toString().trim().ifEmpty { "👍" }
                )
            )
            tokenInput.setText("")
            Toast.makeText(this, "Settings saved", Toast.LENGTH_SHORT).show()
        }

        toggleBtn.setOnClickListener {
            val intent = Intent(this, DiscordService::class.java)
            if (DiscordService.state.get().running) {
                stopService(intent)
            } else {
                ContextCompat.startForegroundService(this, intent)
            }
        }

        DiscordService.onStateChange = { s -> runOnUiThread { render(s) } }
        render(DiscordService.state.get())
    }

    override fun onDestroy() {
        DiscordService.onStateChange = null
        super.onDestroy()
    }

    private fun render(s: BotState) {
        statusBadge.text = if (s.running) (s.username ?: "STARTING...") else "OFF"
        statusBadge.setTextColor(Color.parseColor(if (s.running) "#4ade80" else "#fca5a5"))
        toggleBtn.text = if (s.running) "Turn OFF" else "Turn ON"
        toggleBtn.backgroundTintList = android.content.res.ColorStateList.valueOf(
            Color.parseColor(if (s.running) "#f23f42" else "#23a559")
        )
        if (s.error.isNullOrBlank()) {
            errorText.visibility = View.GONE
        } else {
            errorText.text = s.error
            errorText.visibility = View.VISIBLE
        }
    }
}
