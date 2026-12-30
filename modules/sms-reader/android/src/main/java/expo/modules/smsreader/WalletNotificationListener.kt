package expo.modules.smsreader

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

// Captures incoming push notifications from bKash, Nagad, Rocket, and BD bank apps offline.
// Stores only wallet notifications in a local SharedPreferences queue until the JS layer drains them.
class WalletNotificationListener : NotificationListenerService() {
  override fun onListenerConnected() {
    super.onListenerConnected()
    isConnected = true
    // Pick up any active wallet notifications already sitting in the shade when rebinding.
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
    val sender = PACKAGES[pkg] ?: return false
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
    if (parts.isEmpty() && subText.isNotEmpty()) parts.add(subText)
    if (parts.isEmpty() && ticker.isNotEmpty()) parts.add(ticker)

    val body = parts.joinToString("\n").trim()
    if (body.isEmpty()) return false

    val postTime = sbn.postTime
    synchronized(lock) {
      val prefs = applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val arr = try {
        JSONArray(prefs.getString(KEY, "[]"))
      } catch (_: Exception) {
        JSONArray()
      }
      // Deduplicate against recent entries so activeNotifications rescans never queue twice.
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
      prefs.edit().putString(KEY, trimmed.toString()).apply()
    }
    return true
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
