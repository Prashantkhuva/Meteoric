package com.meteoric.meteoric_admin

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import io.flutter.embedding.android.FlutterFragmentActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import androidx.core.content.FileProvider
import java.io.File

class MainActivity : FlutterFragmentActivity() {
    private val updaterChannel = "meteoric/updater"
    private val shareChannel = "meteoric/share"

    override fun onCreate(savedInstanceState: Bundle?) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // No system fade: the app's first frame shows the same mark in the same
            // place. The short wait covers the empty frame before Flutter draws.
            splashScreen.setOnExitAnimationListener { it.postDelayed(it::remove, 100) }
        }
        super.onCreate(savedInstanceState)
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            updaterChannel
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "canInstallPackages" -> {
                    val canInstall = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        packageManager.canRequestPackageInstalls()
                    } else {
                        true
                    }
                    result.success(canInstall)
                }
                "requestInstallPermission" -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                            data = Uri.parse("package:$packageName")
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        startActivity(intent)
                    }
                    result.success(true)
                }
                "installApk" -> {
                    try {
                        val path = call.arguments as String
                        val file = File(path)
                        if (!file.exists()) {
                            result.error("FILE_NOT_FOUND", "APK not found at $path", null)
                            return@setMethodCallHandler
                        }
                        // Check install permission on Android O+
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                            !packageManager.canRequestPackageInstalls()
                        ) {
                            result.error(
                                "INSTALL_PERMISSION_DENIED",
                                "Install unknown apps permission not granted",
                                null
                            )
                            return@setMethodCallHandler
                        }
                        val uri = FileProvider.getUriForFile(
                            this,
                            "$packageName.fileprovider",
                            file
                        )
                        val intent = Intent(Intent.ACTION_VIEW)
                            .setDataAndType(uri, "application/vnd.android.package-archive")
                            .addFlags(
                                Intent.FLAG_GRANT_READ_URI_PERMISSION or
                                    Intent.FLAG_ACTIVITY_NEW_TASK
                            )
                        startActivity(intent)
                        result.success(true)
                    } catch (e: Exception) {
                        result.error("INSTALL_ERROR", e.message, null)
                    }
                }
                "restartApp" -> {
                    result.success(true)
                    scheduleRestart()
                }
                else -> result.notImplemented()
            }
        }

        MethodChannel(
            flutterEngine.dartExecutor.binaryMessenger,
            shareChannel
        ).setMethodCallHandler { call, result ->
            when (call.method) {
                "shareFile" -> {
                    try {
                        val args = call.arguments as Map<*, *>
                        val name = args["name"] as String
                        val mime = args["mime"] as String
                        val content = args["content"] as String
                        val dir = File(cacheDir, "exports").apply {
                            if (!exists()) mkdirs()
                        }
                        val file = File(dir, name)
                        file.writeText(content)
                        val uri = FileProvider.getUriForFile(
                            this,
                            "$packageName.fileprovider",
                            file
                        )
                        val intent = Intent(Intent.ACTION_SEND)
                            .setType(mime)
                            .putExtra(Intent.EXTRA_STREAM, uri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        startActivity(
                            Intent.createChooser(intent, "Share").addFlags(
                                Intent.FLAG_ACTIVITY_NEW_TASK
                            )
                        )
                        result.success(true)
                    } catch (e: Exception) {
                        result.error("SHARE_ERROR", e.message, null)
                    }
                }
                "shareFileB64" -> {
                    try {
                        val args = call.arguments as Map<*, *>
                        val name = args["name"] as String
                        val mime = args["mime"] as String
                        val b64 = args["b64"] as String
                        val bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
                        val dir = File(cacheDir, "exports").apply {
                            if (!exists()) mkdirs()
                        }
                        val file = File(dir, name)
                        file.writeBytes(bytes)
                        val uri = FileProvider.getUriForFile(
                            this,
                            "$packageName.fileprovider",
                            file
                        )
                        val intent = Intent(Intent.ACTION_SEND)
                            .setType(mime)
                            .putExtra(Intent.EXTRA_STREAM, uri)
                            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                        startActivity(
                            Intent.createChooser(intent, "Share").addFlags(
                                Intent.FLAG_ACTIVITY_NEW_TASK
                            )
                        )
                        result.success(true)
                    } catch (e: Exception) {
                        result.error("SHARE_ERROR", e.message, null)
                    }
                }
                "openUrl" -> {
                    try {
                        val url = call.arguments as String
                        startActivity(
                            Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(
                                Intent.FLAG_ACTIVITY_NEW_TASK
                            )
                        )
                        result.success(true)
                    } catch (e: Exception) {
                        result.error("OPEN_ERROR", e.message, null)
                    }
                }
                else -> result.notImplemented()
            }
        }
    }

    private fun scheduleRestart() {
        // Give the MethodChannel reply time to flush before the process dies.
        Handler(Looper.getMainLooper()).postDelayed({
            try {
                val launch = packageManager.getLaunchIntentForPackage(packageName)
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    val alarm = getSystemService(Context.ALARM_SERVICE) as AlarmManager
                    val pending = PendingIntent.getActivity(
                        this,
                        0,
                        launch,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    alarm.set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + 250, pending)
                }
            } catch (_: Exception) {
                // No relaunch — worst case user taps the icon.
            }
            finishAndRemoveTask()
            Runtime.getRuntime().exit(0)
        }, 150)
    }
}
