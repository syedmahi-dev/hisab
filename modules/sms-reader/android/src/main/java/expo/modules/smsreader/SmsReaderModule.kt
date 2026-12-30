package expo.modules.smsreader

import android.content.Intent
import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.provider.Telephony
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Android only gives SMS to native code, so this one file has to be Kotlin.
// It only reads. It never sends, changes or deletes a message.
class SmsReaderModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
    override fun onChange(selfChange: Boolean) {
      sendEvent("onSms", mapOf("changed" to true))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("SmsReader")

    Events("onSms")

    AsyncFunction("read") { senders: List<String>, after: Double ->
      val found = mutableListOf<Map<String, Any>>()
      val match = senders.joinToString(" OR ") { "address LIKE ?" }
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        arrayOf("address", "date", "body"),
        "date > ? AND ($match)",
        arrayOf(after.toLong().toString()) + senders,
        "date ASC"
      )?.use { row ->
        while (row.moveToNext()) {
          found.add(
            mapOf(
              "sender" to (row.getString(0) ?: ""),
              "time" to row.getLong(1).toDouble(),
              "body" to (row.getString(2) ?: "")
            )
          )
        }
      }
      return@AsyncFunction found
    }

    AsyncFunction("drainNotifications") {
      return@AsyncFunction WalletNotificationListener.drain(context)
    }

    Function("isNotificationAccessEnabled") {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      return@Function enabled?.contains(context.packageName) == true
    }

    Function("isNotificationListenerConnected") {
      return@Function WalletNotificationListener.isConnected
    }

    Function("requestNotificationRebind") {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      if (enabled?.contains(context.packageName) == true && !WalletNotificationListener.isConnected) {
        WalletNotificationListener.requestRebind(context)
      }
    }

    Function("openNotificationSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    OnStartObserving("onSms") {
      WalletNotificationListener.onNewNotification = {
        sendEvent("onSms", mapOf("changed" to true))
      }
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      if (enabled?.contains(context.packageName) == true && !WalletNotificationListener.isConnected) {
        WalletNotificationListener.requestRebind(context)
      }
      try {
        context.contentResolver.registerContentObserver(Telephony.Sms.CONTENT_URI, true, observer)
      } catch (_: SecurityException) {
        // SMS access was turned off. The app reads again the next time it opens.
      }
    }

    OnStopObserving("onSms") {
      WalletNotificationListener.onNewNotification = null
      context.contentResolver.unregisterContentObserver(observer)
    }
  }
}
