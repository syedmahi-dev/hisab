package expo.modules.smsreader

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

// Captures incoming push notifications from bKash, Nagad, Rocket, and BD bank apps offline.
// Stores only wallet notifications in a Keystore AES-256-GCM encrypted queue until drained.
class WalletNotificationListener : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    isConnected = true
    var addedAny = false
    try {
      activeNotifications?.forEach { sbn ->
        if (enqueue(sbn)) addedAny = true
      }
    } catch (_: Exception) {
      // OEM builds may restrict activeNotifications briefly during bind.
    }
    if (addedAny) {
      onNewNotification?.invoke()
    }
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    isConnected = false
    requestRebind(applicationContext)
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (enqueue(sbn)) {
      onNewNotification?.invoke()
    }
  }

  private fun enqueue(sbn: StatusBarNotification?): Boolean {
    val pkg = sbn?.packageName ?: return false
    val sender = WalletAccessibilityService.PACKAGES[pkg] ?: return false
    val notification = sbn.notification ?: return false
    if ((notification.flags and (Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_ONGOING_EVENT)) != 0) return false
    val extras = notification.extras ?: return false

    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val titleBig = extras.getCharSequence(Notification.EXTRA_TITLE_BIG)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val plainText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim().orEmpty()
    val textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
      ?.mapNotNull { it?.toString()?.trim()?.takeIf { line -> line.isNotEmpty() } }
      .orEmpty()
    val messagingTexts = try {
      @Suppress("DEPRECATION")
      extras.getParcelableArray(Notification.EXTRA_MESSAGES)
        ?.mapNotNull { item ->
          (item as? android.os.Bundle)?.getCharSequence("text")?.toString()?.trim()?.takeIf { it.isNotEmpty() }
        }
        .orEmpty()
    } catch (_: Exception) {
      emptyList()
    }
    val ticker = notification.tickerText?.toString()?.trim().orEmpty()

    val parts = LinkedHashSet<String>()
    val bestTitle = titleBig.ifEmpty { title }
    val firstDetail = bigText.ifEmpty { plainText.ifEmpty { textLines.firstOrNull().orEmpty() } }
    if (bestTitle.isNotEmpty() && (firstDetail.isEmpty() || !firstDetail.startsWith(bestTitle, ignoreCase = true))) {
      parts.add(bestTitle)
    }
    if (bigText.isNotEmpty()) {
      parts.add(bigText)
    } else if (plainText.isNotEmpty()) {
      parts.add(plainText)
    }
    for (line in textLines) {
      if (parts.none { it.contains(line, ignoreCase = true) }) {
        parts.add(line)
      }
    }
    for (msg in messagingTexts) {
      if (parts.none { it.contains(msg, ignoreCase = true) }) {
        parts.add(msg)
      }
    }
    if (subText.isNotEmpty() && parts.none { it.contains(subText, ignoreCase = true) }) {
      parts.add(subText)
    }
    if (ticker.isNotEmpty() && parts.none { it.contains(ticker, ignoreCase = true) }) {
      parts.add(ticker)
    }

    val body = parts.joinToString("\n").trim()
    if (body.isEmpty()) return false
    return saveToQueue(applicationContext, sender, body, sbn.postTime)
  }

  companion object {
    private const val PREFS = "hisab_notif_queue"
    private const val KEY_ENC = "items_enc_v1"
    private const val KEY_LEGACY = "items"
    private const val MAX_ITEMS = 500
    private val lock = Any()

    @Volatile
    var isConnected: Boolean = false

    @Volatile
    var onNewNotification: (() -> Unit)? = null

    fun requestRebind(context: Context) {
      try {
        requestRebind(ComponentName(context, WalletNotificationListener::class.java))
      } catch (_: Exception) {
        // Ignore on devices where notification listener access was revoked or restricted.
      }
    }

    fun enqueueExternal(context: Context, sender: String, body: String, postTime: Long) {
      if (saveToQueue(context, sender, body, postTime)) {
        onNewNotification?.invoke()
      }
    }

    private fun readQueueLocked(prefs: android.content.SharedPreferences): JSONArray {
      val enc = prefs.getString(KEY_ENC, null)
      if (enc != null) {
        val dec = CryptoBox.decrypt(enc)
        if (dec != null) {
          return try {
            JSONArray(dec)
          } catch (_: Exception) {
            JSONArray()
          }
        }
      }
      // Seamless one-time read of legacy plaintext queue if present.
      val legacy = prefs.getString(KEY_LEGACY, null)
      if (legacy != null) {
        return try {
          JSONArray(legacy)
        } catch (_: Exception) {
          JSONArray()
        }
      }
      return JSONArray()
    }

    private fun saveToQueue(context: Context, sender: String, body: String, postTime: Long): Boolean {
      synchronized(lock) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val arr = readQueueLocked(prefs)
        val startIdx = (arr.length() - 25).coerceAtLeast(0)
        for (i in startIdx until arr.length()) {
          val prev = arr.optJSONObject(i) ?: continue
          if (
            prev.optString("sender") == sender &&
            prev.optString("body") == body &&
            kotlin.math.abs(postTime - prev.optLong("time")) <= 5000L
          ) {
            return false
          }
        }
        arr.put(
          JSONObject()
            .put("sender", sender)
            .put("time", postTime)
            .put("body", body)
        )
        val trimmed = if (arr.length() > MAX_ITEMS) {
          JSONArray().also { next ->
            for (i in arr.length() - MAX_ITEMS until arr.length()) {
              next.put(arr.get(i))
            }
          }
        } else {
          arr
        }
        prefs.edit()
          .putString(KEY_ENC, CryptoBox.encrypt(trimmed.toString()))
          .remove(KEY_LEGACY)
          .commit()
      }
      return true
    }

    fun drain(context: Context): List<Map<String, Any>> {
      val out = mutableListOf<Map<String, Any>>()
      synchronized(lock) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val arr = readQueueLocked(prefs)
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          val sender = obj.optString("sender")
          val body = obj.optString("body")
          val time = obj.optLong("time")
          if (sender.isNotEmpty() && body.isNotEmpty()) {
            out.add(
              mapOf(
                "sender" to sender,
                "time" to time.toDouble(),
                "body" to body
              )
            )
          }
        }
        prefs.edit().remove(KEY_ENC).remove(KEY_LEGACY).commit()
      }
      return out
    }
  }
}
