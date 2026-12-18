package com.discordautomated.app

import android.content.Context

data class BotConfig(
    val token: String = "",
    val channelId: String = "",
    val userId: String = "",
    val emoji: String = "👍"
)

object Prefs {
    private const val NAME = "dc_auto_prefs"

    fun load(ctx: Context): BotConfig {
        val p = ctx.getSharedPreferences(NAME, Context.MODE_PRIVATE)
        return BotConfig(
            token = p.getString("token", "") ?: "",
            channelId = p.getString("channelId", "") ?: "",
            userId = p.getString("userId", "") ?: "",
            emoji = (p.getString("emoji", "👍") ?: "👍").ifBlank { "👍" }
        )
    }

    fun save(ctx: Context, cfg: BotConfig) {
        ctx.getSharedPreferences(NAME, Context.MODE_PRIVATE).edit()
            .putString("token", cfg.token)
            .putString("channelId", cfg.channelId)
            .putString("userId", cfg.userId)
            .putString("emoji", cfg.emoji.ifBlank { "👍" })
            .apply()
    }
}
