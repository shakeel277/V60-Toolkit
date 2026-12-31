#!/bin/bash
# Android closes a call without its permission only on a real phone, so the calls in the source are held against the manifest here.
cd "$(dirname "$0")/.."; bad=0
need() { grep -rqE "$1" src --include=*.java || return 0; grep -q "android.permission.$2\"" AndroidManifest.xml && echo "  ok  $2" || { echo "FAILED: $2 is missing in AndroidManifest.xml, needed for $1"; bad=1; }; }
echo "Permissions in the manifest"
need 'setRequiredNetworkType|setRequiredNetwork\(|ConnectivityManager' ACCESS_NETWORK_STATE
need 'setPersisted' RECEIVE_BOOT_COMPLETED
need 'openConnection|HttpURLConnection' INTERNET
need 'newWakeLock' WAKE_LOCK
need 'startForeground' FOREGROUND_SERVICE
need 'startForeground' FOREGROUND_SERVICE_DATA_SYNC
need 'NotificationManager' POST_NOTIFICATIONS
need 'PackageInstaller' REQUEST_INSTALL_PACKAGES
need 'getInstalledPackages' QUERY_ALL_PACKAGES
need 'BiometricPrompt' USE_BIOMETRIC
need 'isExternalStorageManager' MANAGE_EXTERNAL_STORAGE
need 'CallLog|call_log/calls' WRITE_CALL_LOG
need 'ContactsContract' READ_CONTACTS
need 'ContactsContract' WRITE_CONTACTS
need 'Vibrator|VibrationEffect' VIBRATE
need 'WifiManager' ACCESS_WIFI_STATE
need 'setExact|setAlarmClock' SCHEDULE_EXACT_ALARM
exit $bad
