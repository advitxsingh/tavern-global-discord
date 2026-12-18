package com.discordautomated.app

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File

data class UpdateInfo(val version: String, val apkUrl: String)

object Updater {
    private const val API_URL = "https://api.github.com/repos/advitxsingh/tavern-global-discord/releases/latest"
    private val client = OkHttpClient()

    fun check(onResult: (UpdateInfo?) -> Unit) {
        val req = Request.Builder().url(API_URL).header("Accept", "application/vnd.github+json").build()
        Thread {
            try {
                client.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) return@Thread onResult(null)
                    val json = JSONObject(res.body?.string() ?: return@Thread onResult(null))
                    val remote = json.optString("tag_name").removePrefix("v").trim()
                    if (!isNewer(remote, BuildConfig.VERSION_NAME)) return@Thread onResult(null)

                    val assets = json.optJSONArray("assets") ?: return@Thread onResult(null)
                    for (i in 0 until assets.length()) {
                        val a = assets.getJSONObject(i)
                        if (a.optString("name").endsWith(".apk")) {
                            return@Thread onResult(UpdateInfo(remote, a.getString("browser_download_url")))
                        }
                    }
                    onResult(null)
                }
            } catch (_: Exception) {
                onResult(null)
            }
        }.start()
    }

    fun downloadAndInstall(ctx: Context, url: String, onDone: (String?) -> Unit) {
        Thread {
            try {
                val apkFile = File(ctx.cacheDir, "update.apk")
                client.newCall(Request.Builder().url(url).build()).execute().use { res ->
                    if (!res.isSuccessful) return@Thread onDone("Download failed: HTTP ${res.code}")
                    res.body?.byteStream()?.use { input ->
                        apkFile.outputStream().use { output -> input.copyTo(output) }
                    }
                }
                val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", apkFile)
                val intent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(uri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                ctx.startActivity(intent)
                onDone(null)
            } catch (e: Exception) {
                onDone(e.message ?: "Update failed")
            }
        }.start()
    }

    private fun isNewer(remote: String, local: String): Boolean {
        val r = remote.split(".").map { it.toIntOrNull() ?: 0 }
        val l = local.split(".").map { it.toIntOrNull() ?: 0 }
        for (i in 0 until maxOf(r.size, l.size)) {
            val rv = r.getOrElse(i) { 0 }
            val lv = l.getOrElse(i) { 0 }
            if (rv != lv) return rv > lv
        }
        return false
    }
}
