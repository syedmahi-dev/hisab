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
    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
      ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim().orEmpty()
    val body = when {
      text.isEmpty() -> title
      title.isEmpty() || text.startsWith(title) -> text
      else -> "$title\n$text"
    }
    if (body.isEmpty()) return

    synchronized(lock) {
      val prefs = applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val arr = try {
        JSONArray(prefs.getString(KEY, "[]"))
      } catch (_: Exception) {
        JSONArray()
      }
      arr.put(
        JSONObject()
          .put("sender", sender)
          .put("time", sbn.postTime)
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
