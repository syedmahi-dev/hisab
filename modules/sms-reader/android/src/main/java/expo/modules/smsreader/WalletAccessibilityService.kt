package expo.modules.smsreader

import android.accessibilityservice.AccessibilityService
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

// Strictly read-only, offline AccessibilityService scoped ONLY to whitelisted financial apps.
// Never clicks, types, intercepts keystrokes, or reads PIN/OTP/login screens.
// Captures ONLY single transaction detail/confirmation screens (never scrolling list screens).
// Diagnostic logs contain ONLY outcome codes and app labels — never names, amounts, TrxIDs, or text.
class WalletAccessibilityService : AccessibilityService() {
  private var overlay: ReceiptOverlay? = null
  private val savedKeys = object : LinkedHashMap<String, Long>(64, 0.75f, true) {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Long>?): Boolean = size > 120
  }
  private var lastDupOverlayKey: String = ""
  private var lastDupOverlayAt: Long = 0L

  override fun onServiceConnected() {
    super.onServiceConnected()
    isConnected = true
    overlay = ReceiptOverlay(this)
    Log.i(TAG, "connected")
  }

  override fun onDestroy() {
    super.onDestroy()
    overlay?.detach()
    overlay = null
    isConnected = false
    Log.i(TAG, "destroyed")
  }

  override fun onInterrupt() {
    // Read-only passive service; nothing to interrupt.
  }

  private fun record(outcome: String, sender: String, capturedAt: Long = 0L) {
    lastOutcome = outcome
    lastApp = sender
    lastEventAt = System.currentTimeMillis()
    if (capturedAt > 0L) lastCapturedAt = capturedAt
    Log.i(TAG, "$outcome:$sender")
  }

  private fun detectKindLabel(lines: Collection<String>): String {
    for (raw in lines.take(4)) {
      val line = raw.trim()
      if (NOISE_LINE_RE.matches(line)) continue
      when {
        RECHARGE_TITLE_RE.containsMatchIn(line) -> return "Recharge"
        BILL_TITLE_RE.containsMatchIn(line) -> return "Bill Pay"
        PAYMENT_TITLE_RE.containsMatchIn(line) -> return "Payment"
        SENT_TITLE_RE.containsMatchIn(line) -> return "Send Money"
        CASHOUT_TITLE_RE.containsMatchIn(line) -> return "Cash Out"
        CASHIN_TITLE_RE.containsMatchIn(line) -> return "Cash In"
        RECEIVED_TITLE_RE.containsMatchIn(line) -> return "Received"
      }
    }
    return "Receipt"
  }

  private fun extractTrxIds(lines: List<String>): Set<String> {
    val ids = LinkedHashSet<String>()
    for (i in lines.indices) {
      val line = lines[i]
      TRX_INLINE_RE.findAll(line).forEach { m ->
        ids.add(m.groupValues[1].uppercase())
      }
      if (TRX_LABEL_ONLY_RE.matches(line) && i + 1 < lines.size) {
        val next = lines[i + 1].trim()
        if (TRX_TOKEN_RE.matches(next)) ids.add(next.uppercase())
      }
    }
    return ids
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    val pkg = event?.packageName?.toString() ?: return
    val sender = PACKAGES[pkg] ?: return
    val type = event.eventType
    if (
      type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
      type != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
    ) {
      return
    }

    val activeRoot = try {
      rootInActiveWindow
    } catch (_: Exception) {
      null
    }
    val fallbackSource = if (activeRoot == null) {
      try {
        event.source
      } catch (_: Exception) {
        null
      }
    } else {
      null
    }
    val root = activeRoot ?: fallbackSource
    if (root == null) {
      record("skip_null_root", sender)
      return
    }

    try {
      // Preserve order and allow identical labels only when not immediately repeated by Flutter semantics.
      val lines = ArrayList<String>(48)
      var hasPasswordNode = false
      var visited = 0

      fun addLine(raw: String) {
        val v = raw.trim()
        if (v.isEmpty()) return
        if (lines.lastOrNull() == v) return
        lines.add(v)
      }

      fun walk(node: AccessibilityNodeInfo?, depth: Int) {
        if (node == null || depth > 14 || visited > 140 || hasPasswordNode) return
        visited += 1
        if (node.isPassword) {
          hasPasswordNode = true
          return
        }
        val t = node.text?.toString()?.trim()
        if (!t.isNullOrEmpty() && t.length <= 220) {
          addLine(t)
        } else {
          val desc = node.contentDescription?.toString()?.trim()
          if (!desc.isNullOrEmpty() && desc.length <= 160) {
            addLine(desc)
          }
        }
        val count = node.childCount
        for (i in 0 until count) {
          if (hasPasswordNode || visited > 140) break
          val child = node.getChild(i)
          try {
            walk(child, depth + 1)
          } finally {
            @Suppress("DEPRECATION")
            child?.recycle()
          }
        }
      }

      walk(root, 0)
      if (hasPasswordNode) {
        record("skip_password", sender)
        return
      }
      if (lines.isEmpty()) {
        record("skip_empty", sender)
        return
      }

      val body = lines.joinToString("\n").trim()
      if (body.length < 18) {
        record("skip_short", sender)
        return
      }
      val lower = body.lowercase()

      // Hard abort on any PIN / OTP / password / login / card-security screen.
      if (SENSITIVE_RE.containsMatchIn(lower)) {
        record("skip_sensitive", sender)
        return
      }

      // Reject scrolling transaction lists immediately (prevents mixing multiple rows into one receipt).
      val trxIds = extractTrxIds(lines)
      if (trxIds.size > 1) {
        record("skip_list", sender)
        return
      }
      val hasSheetMarker = SHEET_MARKER_RE.containsMatchIn(body)
      if (LIST_CHROME_RE.containsMatchIn(body) && !hasSheetMarker) {
        record("skip_list", sender)
        return
      }

      // Capture ONLY clear single-transaction confirmation / receipt screens that contain an amount.
      if (!RECEIPT_RE.containsMatchIn(body)) {
        record("skip_no_receipt", sender)
        return
      }
      if (!AMOUNT_RE.containsMatchIn(body)) {
        record("skip_no_amount", sender)
        return
      }

      // Avoid capturing promotional/home screens that merely mention "Payment" + "Offer".
      if (HOME_PROMO_RE.containsMatchIn(body) && trxIds.isEmpty()) {
        record("skip_home_promo", sender)
        return
      }

      val trxId = trxIds.firstOrNull().orEmpty()
      val now = System.currentTimeMillis()
      val key = if (trxId.isNotEmpty()) "$sender|trx:$trxId" else "$sender|hash:${body.hashCode()}"
      val kindLabel = detectKindLabel(lines)

      val alreadySaved = synchronized(savedKeys) {
        val prev = savedKeys[key]
        if (prev != null && (trxId.isNotEmpty() || now - prev < 60_000L)) {
          true
        } else {
          savedKeys[key] = now
          false
        }
      }

      if (alreadySaved) {
        // Show calm "Already saved" blink at most once per 12s for the same receipt.
        if (key != lastDupOverlayKey || now - lastDupOverlayAt > 12_000L) {
          lastDupOverlayKey = key
          lastDupOverlayAt = now
          overlay?.showSaved(kindLabel, duplicate = true)
          record("duplicate", sender)
        }
        return
      }

      WalletNotificationListener.enqueueExternal(applicationContext, sender, body, now)
      overlay?.showSaved(kindLabel, duplicate = false)
      record("captured", sender, capturedAt = now)
    } finally {
      @Suppress("DEPRECATION")
      root.recycle()
    }
  }

  companion object {
    private const val TAG = "HisabA11y"

    @Volatile
    var isConnected: Boolean = false

    @Volatile
    var lastOutcome: String = ""

    @Volatile
    var lastApp: String = ""

    @Volatile
    var lastEventAt: Long = 0L

    @Volatile
    var lastCapturedAt: Long = 0L

    private val SENSITIVE_RE = Regex(
      """\b(enter\s+(?:your\s+)?pin|pin\s+number|your\s+pin|confirm\s+pin|password|verification\s+code|otp|one[\s-]?time|login\s+code|cvv|card\s+number)\b|পিন\s*দিন|পিন\s*নম্বর|পাসওয়ার্ড|পাসওয়ার্ড|ওটিপি|লগইন""",
      RegexOption.IGNORE_CASE
    )
    private val TRX_INLINE_RE = Regex(
      """(?:T(?:rx|xn)\s?ID|Transaction\s+ID|ট্রানজেকশন\s*আইডি)\s*:?\s*([A-Z0-9]{6,})""",
      RegexOption.IGNORE_CASE
    )
    private val TRX_LABEL_ONLY_RE = Regex(
      """^(?:T(?:rx|xn)\s?ID|Transaction\s+ID|ট্রানজেকশন\s*আইডি)\s*:?$""",
      RegexOption.IGNORE_CASE
    )
    private val TRX_TOKEN_RE = Regex("""^[A-Z0-9]{6,18}$""", RegexOption.IGNORE_CASE)
    private val LIST_CHROME_RE = Regex(
      """ট্রানজেকশন\s*খুঁজুন|নাম্বার\s+দিয়ে\s+খুঁজুন|নাম্বার\s+দিয়ে\s+খুঁজুন|গত\s+[০-৯0-9]+\s+দিনের\s+লেনদেন|search\s+by\s+trx|last\s+\d+\s+days\s+transactions""",
      RegexOption.IGNORE_CASE
    )
    private val SHEET_MARKER_RE = Regex(
      """(?:^|\n)\s*(?:একাউন্ট|Account|মার্চেন্ট|Merchant|এজেন্ট|Agent|রেফারেন্স|Reference|চার্জ|পরিমাণ)\s*(?:\n|:|$)|(?:payment|send\s?money|cash[\s-]?out|cash[\s-]?in|recharge|bill\s+pay|transfer|transaction)\s+successful|সফল\s+হ(?:য়|য়)েছে|সম্পন্ন\s+হ(?:য়|য়)েছে""",
      RegexOption.IGNORE_CASE
    )
    private val RECEIPT_RE = Regex(
      """\b(payment\s+successful|send\s?money\s+successful|cash[\s-]?out\s+successful|cash[\s-]?in\s+successful|mobile\s+recharge\s+successful|recharge\s+successful|bill\s+pay\s+successful|transfer\s+successful|transaction\s+successful|payment\s+confirmed|you\s+have\s+(?:paid|sent|received)|trx\s?id|txn\s?id|transaction\s+id|new\s+balance|payment\s+receipt)\b|পেমেন্ট\s+সফল|সেন্ড\s*মানি\s+সফল|ক্যাশ\s*আউট\s+সফল|ক্যাশ\s*ইন\s+সফল|রিচার্জ\s+সফল|বিল\s+পে\s+সফল|সফল\s+হয়েছে|সফল\s+হয়েছে|সম্পন্ন\s+হয়েছে|সম্পন্ন\s+হয়েছে|ট্রানজেকশন\s*আইডি|নতুন\s+ব্যালেন্স""",
      RegexOption.IGNORE_CASE
    )
    private val AMOUNT_RE = Regex(
      """(?:Tk\.?|BDT|৳|টাকা|\$|USD)\s*[\d,০-৯]+(?:\.[\d০-৯]+)?|[\d,০-৯]+(?:\.[\d০-৯]+)?\s*(?:BDT|Tk\.?|৳|টাকা|USD)""",
      RegexOption.IGNORE_CASE
    )
    private val HOME_PROMO_RE = Regex(
      """\b(my\s+offers|coupons|rewards|discover|quick\s+features)\b|মাই\s*অফারস|কুপন|রিওয়ার্ডস|রিওয়ার্ডস|কুইক\s*ফিচারসমূহ""",
      RegexOption.IGNORE_CASE
    )

    private val NOISE_LINE_RE = Regex("""^(?:বন্ধ|close|scrim|back|শে(?:য়|য়)ার|share)$""", RegexOption.IGNORE_CASE)
    private val RECHARGE_TITLE_RE = Regex("""recharge|রিচার্জ""", RegexOption.IGNORE_CASE)
    private val BILL_TITLE_RE = Regex("""pay\s+bill|bill\s+pay|পে\s*বিল|বিল\s+পে""", RegexOption.IGNORE_CASE)
    private val PAYMENT_TITLE_RE = Regex("""payment|পেমেন্ট|qr\s*payment""", RegexOption.IGNORE_CASE)
    private val SENT_TITLE_RE = Regex("""send\s?money|সেন্ড\s*মানি""", RegexOption.IGNORE_CASE)
    private val CASHOUT_TITLE_RE = Regex("""cash[\s-]?out|ক্যাশ\s*আউট""", RegexOption.IGNORE_CASE)
    private val CASHIN_TITLE_RE = Regex("""cash[\s-]?in|add\s+money|ক্যাশ\s*ইন|অ্যাড\s*মানি""", RegexOption.IGNORE_CASE)
    private val RECEIVED_TITLE_RE = Regex("""received|রিসিভড|মানি\s*রিসিভ""", RegexOption.IGNORE_CASE)

    // Whitelisted BD MFS, banking, and payment apps.
    val PACKAGES = mapOf(
      "com.bKash.customerapp" to "bKash",
      "com.konasl.nagad" to "Nagad",
      "com.dbbl.mbs.apps.main" to "Rocket",
      "bd.com.upay.customer" to "Upay",
      "com.tappay.customer" to "Tap",
      "com.abbank.abdirect" to "AB BANK",
      "com.ibbl.cellfin" to "IBBL",
      "com.bracbank.astha" to "BRAC BANK",
      "com.thecitybank.citytouch" to "CITY BANK",
      "com.ebl.skybanking" to "EBL",
      "com.dbbl.nexus.pay" to "DBBL",
      "com.mtb.smartbanking" to "MTB",
      "com.ucb.unet" to "UCB",
      "com.primebank.myprime" to "PRIME BANK",
      "com.bankasia.smartapp" to "BANK ASIA",
      "com.pubalibank.pi" to "PUBALI BANK",
      "com.sonalibank.ewallet" to "SONALI BANK",
      "com.dhakabank.go" to "DHAKA BANK",
      "com.tbl.tapp" to "TRUST BANK",
      "com.ificbank.amarbank" to "IFIC",
      "com.jamunabank.justpay" to "JAMUNA BANK",
      "com.eximbankbd.aiser" to "EXIM BANK",
      "com.mercantilebank.rainbow" to "MERCANTILE",
      "com.onebank.okwallet" to "ONE BANK",
      "com.nrbcbank.planet" to "NRBC",
      "com.redotpay" to "RedotPay",
      "com.pathao.user" to "Pathao Pay",
    )
  }
}
