package expo.modules.radioprint

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.ParcelUuid
import android.telephony.CellInfo
import android.telephony.CellInfoGsm
import android.telephony.CellInfoLte
import android.telephony.CellInfoNr
import android.telephony.CellInfoWcdma
import android.telephony.TelephonyManager
import android.telephony.CellIdentityNr
import android.telephony.CellSignalStrengthNr
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * RadioPrint native module (Android only).
 *
 * Returns what this phone hears: Wi-Fi access points, cell towers and Bluetooth LE devices,
 * and advertises the Hearby rotating id. Raw ids go to JavaScript only, where they are
 * hashed with the epoch key and dropped. Nothing here talks to the network.
 *
 * Callers must hold the runtime permissions (the JS side asks, after explaining why).
 * Wi-Fi scans are throttled by Android (4 per 2 minutes in the foreground); the JS ScanGate
 * mirrors that limit and this module falls back to the cached results.
 *
 * Spec: .kiro/specs/radioprint/design.md §2.7. Not yet run on a device.
 */
class RadioPrintModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("No React context")

  private var advertiseCallback: AdvertiseCallback? = null

  override fun definition() = ModuleDefinition {
    Name("RadioPrint")

    Function("isSupported") {
      Build.VERSION.SDK_INT >= 23 &&
        context.packageManager.hasSystemFeature("android.hardware.wifi")
    }

    // Wi-Fi: [{ id: bssid, rssi: dBm }]
    @Suppress("DEPRECATION")
    AsyncFunction("scanWifi") { promise: Promise ->
      try {
        val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        // startScan is throttled; ignore its result and read whatever the system has.
        val started = try { wifi.startScan() } catch (_: SecurityException) { false }
        Handler(Looper.getMainLooper()).postDelayed({
          try {
            @SuppressLint("MissingPermission")
            val results = wifi.scanResults
            promise.resolve(results.map { mapOf("id" to it.BSSID, "rssi" to it.level) }
              .filter { (it["id"] as String?)?.isNotEmpty() == true })
          } catch (e: SecurityException) {
            promise.reject("E_PERMISSION", "Location or nearby-devices permission missing", e)
          }
        }, if (started) 2500L else 0L)
      } catch (e: Exception) {
        promise.reject("E_WIFI", e.message, e)
      }
    }

    // Cells: [{ id: "mcc-mnc-area-cell", rssi: dBm }]
    AsyncFunction("getCells") { promise: Promise ->
      try {
        val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as TelephonyManager
        @SuppressLint("MissingPermission")
        val cells: List<CellInfo> = tm.allCellInfo ?: emptyList()
        val out = ArrayList<Map<String, Any>>()
        for (c in cells) {
          when (c) {
            is CellInfoLte -> {
              val i = c.cellIdentity
              out.add(mapOf("id" to "lte-${i.mccString}-${i.mncString}-${i.tac}-${i.ci}", "rssi" to c.cellSignalStrength.dbm))
            }
            is CellInfoGsm -> {
              val i = c.cellIdentity
              out.add(mapOf("id" to "gsm-${i.mccString}-${i.mncString}-${i.lac}-${i.cid}", "rssi" to c.cellSignalStrength.dbm))
            }
            is CellInfoWcdma -> {
              val i = c.cellIdentity
              out.add(mapOf("id" to "wcdma-${i.mccString}-${i.mncString}-${i.lac}-${i.cid}", "rssi" to c.cellSignalStrength.dbm))
            }
            else -> if (Build.VERSION.SDK_INT >= 29 && c is CellInfoNr) {
              val i = c.cellIdentity as CellIdentityNr
              out.add(mapOf("id" to "nr-${i.mccString}-${i.mncString}-${i.tac}-${i.nci}", "rssi" to (c.cellSignalStrength as CellSignalStrengthNr).dbm))
            }
          }
        }
        promise.resolve(out)
      } catch (e: SecurityException) {
        promise.reject("E_PERMISSION", "Location permission missing", e)
      } catch (e: Exception) {
        promise.reject("E_CELL", e.message, e)
      }
    }

    // Bluetooth LE: [{ id: address or Hearby token, rssi, hearby: Boolean }]
    AsyncFunction("scanBle") { durationMs: Int, promise: Promise ->
      try {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        val scanner = bm.adapter?.bluetoothLeScanner
        if (scanner == null) { promise.resolve(emptyList<Map<String, Any>>()); return@AsyncFunction }
        val seen = HashMap<String, Map<String, Any>>()
        val hearbyUuid = ParcelUuid.fromString(HEARBY_SERVICE_UUID)
        val cb = object : ScanCallback() {
          override fun onScanResult(callbackType: Int, r: ScanResult) {
            val data = r.scanRecord?.getServiceData(hearbyUuid)
            val isHearby = data != null
            val id = if (data != null) data.joinToString("") { "%02x".format(it) } else r.device.address
            seen[id] = mapOf("id" to id, "rssi" to r.rssi, "hearby" to isHearby)
          }
        }
        val settings = ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        @SuppressLint("MissingPermission")
        scanner.startScan(emptyList<ScanFilter>(), settings, cb)
        Handler(Looper.getMainLooper()).postDelayed({
          try { @SuppressLint("MissingPermission") scanner.stopScan(cb) } catch (_: Exception) {}
          promise.resolve(seen.values.toList())
        }, durationMs.toLong().coerceIn(500L, 8000L))
      } catch (e: SecurityException) {
        promise.reject("E_PERMISSION", "Nearby-devices permission missing", e)
      } catch (e: Exception) {
        promise.reject("E_BLE", e.message, e)
      }
    }

    // Advertise the Hearby rotating id (hex string, up to 16 bytes) as service data.
    AsyncFunction("startAdvertising") { tokenHex: String, promise: Promise ->
      try {
        val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
        val adv = bm.adapter?.bluetoothLeAdvertiser
        if (adv == null) { promise.reject("E_UNSUPPORTED", "BLE advertising not supported", null); return@AsyncFunction }
        stopAdvertisingInternal()
        val bytes = tokenHex.chunked(2).take(16).map { it.toInt(16).toByte() }.toByteArray()
        val data = AdvertiseData.Builder()
          .setIncludeDeviceName(false)
          .addServiceData(ParcelUuid.fromString(HEARBY_SERVICE_UUID), bytes)
          .build()
        val settings = AdvertiseSettings.Builder()
          .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
          .setConnectable(false)
          .build()
        val cb = object : AdvertiseCallback() {
          override fun onStartSuccess(s: AdvertiseSettings) { promise.resolve(true) }
          override fun onStartFailure(code: Int) { promise.reject("E_ADVERTISE", "Advertise failed: $code", null) }
        }
        advertiseCallback = cb
        @SuppressLint("MissingPermission")
        adv.startAdvertising(settings, data, cb)
      } catch (e: SecurityException) {
        promise.reject("E_PERMISSION", "Bluetooth advertise permission missing", e)
      } catch (e: Exception) {
        promise.reject("E_ADVERTISE", e.message, e)
      }
    }

    Function("stopAdvertising") { stopAdvertisingInternal() }

    OnDestroy { stopAdvertisingInternal() }
  }

  @SuppressLint("MissingPermission")
  private fun stopAdvertisingInternal() {
    val cb = advertiseCallback ?: return
    try {
      val bm = context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
      bm.adapter?.bluetoothLeAdvertiser?.stopAdvertising(cb)
    } catch (_: Exception) {}
    advertiseCallback = null
  }

  companion object {
    /** Hearby's own 128-bit service UUID for the rotating id advert. */
    const val HEARBY_SERVICE_UUID = "6e7a1c10-4d3b-4b8e-9c55-0e1a7f3d2b90"
  }
}
