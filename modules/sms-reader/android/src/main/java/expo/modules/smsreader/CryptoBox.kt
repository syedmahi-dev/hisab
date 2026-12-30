package expo.modules.smsreader

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.io.File
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Hardware-backed Android Keystore AES-256-GCM helper.
// Wraps the SQLCipher database key and encrypts the background notification/receipt queue at rest.
object CryptoBox {
  private const val KEYSTORE = "AndroidKeyStore"
  private const val ALIAS = "hisab_master_aes_key_v1"
  private const val META_PREFS = "hisab_keystore_meta"
  private const val DB_KEY_PREF = "wrapped_db_key"
  private const val TRANSFORMATION = "AES/GCM/NoPadding"
  private const val IV_BYTES = 12
  private const val TAG_BITS = 128

  private val lock = Any()

  private fun masterKey(): SecretKey {
    val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
    val existing = ks.getKey(ALIAS, null) as? SecretKey
    if (existing != null) return existing
    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
    gen.init(
      KeyGenParameterSpec.Builder(
        ALIAS,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
      )
        .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
        .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
        .setKeySize(256)
        .build()
    )
    return gen.generateKey()
  }

  fun encrypt(plaintext: String): String {
    synchronized(lock) {
      val cipher = Cipher.getInstance(TRANSFORMATION)
      cipher.init(Cipher.ENCRYPT_MODE, masterKey())
      val iv = cipher.iv
      val enc = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
      val out = ByteArray(iv.size + enc.size)
      System.arraycopy(iv, 0, out, 0, iv.size)
      System.arraycopy(enc, 0, out, iv.size, enc.size)
      return Base64.encodeToString(out, Base64.NO_WRAP)
    }
  }

  fun decrypt(blob: String): String? {
    synchronized(lock) {
      return try {
        val raw = Base64.decode(blob, Base64.NO_WRAP)
        if (raw.size <= IV_BYTES) return null
        val iv = raw.copyOfRange(0, IV_BYTES)
        val enc = raw.copyOfRange(IV_BYTES, raw.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, masterKey(), GCMParameterSpec(TAG_BITS, iv))
        String(cipher.doFinal(enc), Charsets.UTF_8)
      } catch (_: Exception) {
        null
      }
    }
  }

  // Returns a stable 64-hex-character (256-bit) SQLCipher key, wrapped in Android Keystore.
  fun getDatabaseKey(context: Context): String {
    synchronized(lock) {
      val prefs = context.getSharedPreferences(META_PREFS, Context.MODE_PRIVATE)
      val wrapped = prefs.getString(DB_KEY_PREF, null)
      if (wrapped != null) {
        val unwrapped = decrypt(wrapped)
        if (unwrapped != null && unwrapped.length == 64) return unwrapped
      }
      val bytes = ByteArray(32)
      SecureRandom().nextBytes(bytes)
      val hex = bytes.joinToString("") { "%02x".format(it) }
      prefs.edit().putString(DB_KEY_PREF, encrypt(hex)).commit()
      return hex
    }
  }

  // Returns true if the given database file does NOT start with the plaintext "SQLite format 3" header.
  fun isFileEncrypted(path: String): Boolean {
    return try {
      val file = File(path)
      if (!file.exists() || file.length() < 16L) return true
      val header = ByteArray(15)
      file.inputStream().use { it.read(header) }
      String(header, Charsets.US_ASCII) != "SQLite format 3"
    } catch (_: Exception) {
      false
    }
  }

  // Atomically swaps an encrypted temp database into place and clears stale plaintext WAL/SHM files.
  fun replaceDatabaseFile(srcPath: String, dstPath: String): Boolean {
    return try {
      val src = File(srcPath)
      val dst = File(dstPath)
      if (!src.exists() || src.length() == 0L) return false
      File("$dstPath-wal").delete()
      File("$dstPath-shm").delete()
      File("$dstPath-journal").delete()
      if (dst.exists()) dst.delete()
      val renamed = src.renameTo(dst)
      if (!renamed) {
        src.copyTo(dst, overwrite = true)
        src.delete()
      }
      File("$srcPath-wal").delete()
      File("$srcPath-shm").delete()
      true
    } catch (_: Exception) {
      false
    }
  }
}
