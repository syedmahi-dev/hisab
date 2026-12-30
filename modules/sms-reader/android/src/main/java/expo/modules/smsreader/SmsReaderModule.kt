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

// Android only gives SMS, Notification Listener, Accessibility, and Keystore to native code.
// Strictly read-only, zero network access, encrypted at rest.
class SmsReaderModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
    override fun onChange(selfChange: Boolean) {
      try {
        sendEvent("onSms", mapOf("changed" to true))
      } catch (_: Exception) {
        // React context may be tearing down.
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("SmsReader")

    Events("onSms")

    AsyncFunction("read") { senders: List<String>, after: Double ->
      val found = mutableListOf<Map<String, Any>>()
      val match = senders.joinToString(" OR ") { "address LIKE ?" }
      val withSubId = try {
        context.contentResolver.query(
          Telephony.Sms.Inbox.CONTENT_URI,
          arrayOf("address", "date", "body", "sub_id"),
          "date > ? AND ($match)",
          arrayOf(after.toLong().toString()) + senders,
          "date ASC"
        )
      } catch (_: Exception) {
        null
      }
      if (withSubId != null) {
        withSubId.use { row ->
          while (row.moveToNext()) {
            val item = mutableMapOf<String, Any>(
              "sender" to (row.getString(0) ?: ""),
              "time" to row.getLong(1).toDouble(),
              "body" to (row.getString(2) ?: "")
            )
            if (!row.isNull(3)) {
              val sid = row.getInt(3)
              if (sid >= 0) item["subId"] = sid
            }
            found.add(item)
          }
        }
      } else {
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
      }
      return@AsyncFunction found
    }

    AsyncFunction("drainNotifications") {
      return@AsyncFunction WalletNotificationListener.drain(context)
    }

    Function("getDatabaseKey") {
      return@Function CryptoBox.getDatabaseKey(context)
    }

    Function("isFileEncrypted") { path: String ->
      return@Function CryptoBox.isFileEncrypted(path)
    }

    Function("replaceDatabaseFile") { srcPath: String, dstPath: String ->
      return@Function CryptoBox.replaceDatabaseFile(srcPath, dstPath)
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

    Function("isAccessibilityEnabled") {
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
      return@Function enabled?.contains("${context.packageName}/") == true ||
        enabled?.contains("WalletAccessibilityService") == true
    }

    Function("getAccessibilityStatus") {
      val enabled = Settings.Secure.getString(context.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES)
      val isEnabled = enabled?.contains("${context.packageName}/") == true ||
        enabled?.contains("WalletAccessibilityService") == true
      return@Function mapOf(
        "enabled" to isEnabled,
        "connected" to WalletAccessibilityService.isConnected,
        "lastOutcome" to WalletAccessibilityService.lastOutcome,
        "lastApp" to WalletAccessibilityService.lastApp,
        "lastCapturedAt" to WalletAccessibilityService.lastCapturedAt.toDouble()
      )
    }

    Function("openAccessibilitySettings") {
      val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    OnStartObserving("onSms") {
      WalletNotificationListener.onNewNotification = {
        try {
          sendEvent("onSms", mapOf("changed" to true))
        } catch (_: Exception) {
          // React context may be tearing down when a background event arrives.
        }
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
