package expo.modules.smsreader

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

// Captures incoming push notifications from bKash, Nagad, and Rocket apps offline.
// Stores only wallet notifications in a local SharedPreferences queue until the JS layer drains them.
class WalletNotificationListener : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    val pkg = sbn?.packageName ?: return
    val sender = PACKAGES[pkg] ?: return
    val notification = sbn.notification ?: return
    if ((notification.flags and (Notification.FLAG_GROUP_SUMMARY or Notification.FLAG_ONGOING_EVENT)) != 0) return
    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
    val plainText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
    val textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
      ?.mapNotNull { it?.toString()?.trim()?.takeIf { line -> line.isNotEmpty() } }
      .orEmpty()

    val parts = LinkedHashSet<String>()
    val firstDetail = bigText.ifEmpty { plainText.ifEmpty { textLines.firstOrNull().orEmpty() } }
    if (title.isNotEmpty() && (firstDetail.isEmpty() || !firstDetail.startsWith(title, ignoreCase = true))) {
      parts.add(title)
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
    val body = parts.joinToString("\n").trim()
    if (body.isEmpty()) return

    val postTime = sbn.postTime
    synchronized(lock) {
      val prefs = applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val arr = try {
        JSONArray(prefs.getString(KEY, "[]"))
      } catch (_: Exception) {
        JSONArray()
      }
      if (arr.length() > 0) {
        val last = arr.optJSONObject(arr.length() - 1)
        if (
          last != null &&
          last.optString("sender") == sender &&
          last.optString("body") == body &&
          kotlin.math.abs(postTime - last.optLong("time")) <= 3000L
        ) {
          return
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
      prefs.edit().putString(KEY, trimmed.toString()).apply()
    }

    onNewNotification?.invoke()
  }

  companion object {
    private const val PREFS = "hisab_notif_queue"
    private const val KEY = "items"
    private const val MAX_ITEMS = 500
    private val lock = Any()
    private val PACKAGES = mapOf(
      "com.bKash.customerapp" to "bKash",
      "com.konasl.nagad" to "Nagad",
      "com.dbbl.mbs.apps.main" to "Rocket",
      "com.abbank.abdirect" to "AB BANK",
      "com.ibbl.cellfin" to "IBBL",
      "com.bracbank.astha" to "BRAC BANK",
      "com.thecitybank.citytouch" to "CITY BANK",
      "com.ebl.skybanking" to "EBL",
      "com.dbbl.nexus.pay" to "DBBL",
      "com.mtb.smartbanking" to "MTB",
      "com.ucb.unet" to "UCB",
      "com.primebank.myprime" to "PRIME BANK",
    )

    @Volatile
    var onNewNotification: (() -> Unit)? = null

    fun drain(context: Context): List<Map<String, Any>> {
      val out = mutableListOf<Map<String, Any>>()
      synchronized(lock) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY, null) ?: return out
        val arr = try {
          JSONArray(raw)
        } catch (_: Exception) {
          prefs.edit().remove(KEY).apply()
          return out
        }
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
        prefs.edit().remove(KEY).apply()
      }
      return out
    }
  }
}
