package com.swoopdive.app.phone

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import com.swoopdive.app.R
import com.swoopdive.app.Way

/** The notice that stands while SwoopDive works, with a Stop of its own. */
object Notice {
    private const val CHANNEL = "work"; private const val ID = 1
    fun allowed(c: Context) = Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    /** [waits]: the person looks at something else, and the work goes on when they are back. */
    fun show(c: Context, waits: Boolean = false) {
        val m = c.getSystemService(NotificationManager::class.java)
        m.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.notice_channel), NotificationManager.IMPORTANCE_LOW))
        val open = PendingIntent.getActivity(c, 0, Way.seen(c), PendingIntent.FLAG_IMMUTABLE)
        val stop = PendingIntent.getBroadcast(c, 0, Intent(c, StopReceiver::class.java), PendingIntent.FLAG_IMMUTABLE)
        // Not what the job is: a notice can be read on the locked screen.
        m.notify(ID, Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.ic_notice).setContentTitle(c.getString(if (waits) R.string.notice_waits else R.string.notice_title)).setContentText(c.getString(if (waits) R.string.notice_waits_text else R.string.notice_text)).setOngoing(true).setShowWhen(true).setUsesChronometer(true)
            .setContentIntent(open).addAction(Notification.Action.Builder(null, c.getString(R.string.stop), stop).build()).setCategory(Notification.CATEGORY_SERVICE).build())
    }
    fun remove(c: Context) = c.getSystemService(NotificationManager::class.java).cancel(ID)
}
class StopReceiver : BroadcastReceiver() { override fun onReceive(c: Context, i: Intent) { Desk.live?.stop() } }
