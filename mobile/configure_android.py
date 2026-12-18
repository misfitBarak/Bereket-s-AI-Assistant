import os

manifest_path = "android/app/src/main/AndroidManifest.xml"
with open(manifest_path, "r", encoding="utf-8") as f:
    manifest = f.read()

perms = [
    '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
    '<uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
]
insert_block = "\n    ".join(p for p in perms if p not in manifest)
if insert_block:
    manifest = manifest.replace("<application", f"    {insert_block}\n\n    <application", 1)

widget_receiver = """        <receiver
            android:name=".GsdTodayWidgetProvider"
            android:exported="true">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/gsd_today_widget_info" />
        </receiver>
    </application>"""

if "GsdTodayWidgetProvider" not in manifest:
    manifest = manifest.replace("</application>", widget_receiver, 1)

with open(manifest_path, "w", encoding="utf-8") as f:
    f.write(manifest)

res_dir = "android/app/src/main/res"
os.makedirs(os.path.join(res_dir, "xml"), exist_ok=True)
os.makedirs(os.path.join(res_dir, "drawable"), exist_ok=True)
os.makedirs(os.path.join(res_dir, "layout"), exist_ok=True)

with open(os.path.join(res_dir, "xml", "gsd_today_widget_info.xml"), "w", encoding="utf-8") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp"
    android:minHeight="110dp"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
    android:updatePeriodMillis="1800000"
    android:initialLayout="@layout/gsd_today_widget"
    android:resizeMode="horizontal|vertical"
    android:widgetCategory="home_screen" />
""")

with open(os.path.join(res_dir, "drawable", "widget_bg.xml"), "w", encoding="utf-8") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#EB0E101B" />
    <corners android:radius="20dp" />
    <stroke android:width="1dp" android:color="#33FFFFFF" />
</shape>
""")

with open(os.path.join(res_dir, "drawable", "widget_add_btn_bg.xml"), "w", encoding="utf-8") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="#6C63FF" />
    <corners android:radius="12dp" />
</shape>
""")

with open(os.path.join(res_dir, "layout", "gsd_today_widget.xml"), "w", encoding="utf-8") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:orientation="vertical"
    android:padding="14dp">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <TextView
            android:id="@+id/widget_title"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="Today"
            android:textColor="#F8FAFC"
            android:textSize="15sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/widget_count"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:paddingStart="8dp"
            android:paddingEnd="8dp"
            android:text="0/0"
            android:textColor="#94A3B8"
            android:textSize="12sp" />

        <TextView
            android:id="@+id/widget_add_btn"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:background="@drawable/widget_add_btn_bg"
            android:paddingStart="10dp"
            android:paddingEnd="10dp"
            android:paddingTop="5dp"
            android:paddingBottom="5dp"
            android:text="+ Add Task"
            android:textColor="#FFFFFF"
            android:textSize="11sp"
            android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/widget_empty"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:paddingTop="10dp"
        android:text="Nothing scheduled for today. Open GSD to sync."
        android:textColor="#94A3B8"
        android:textSize="12sp" />

    <TextView
        android:id="@+id/widget_task_1"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:paddingTop="6dp"
        android:singleLine="true"
        android:ellipsize="end"
        android:textColor="#F8FAFC"
        android:textSize="13sp"
        android:visibility="gone" />

    <TextView
        android:id="@+id/widget_task_2"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:paddingTop="4dp"
        android:singleLine="true"
        android:ellipsize="end"
        android:textColor="#F8FAFC"
        android:textSize="13sp"
        android:visibility="gone" />

    <TextView
        android:id="@+id/widget_task_3"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:paddingTop="4dp"
        android:singleLine="true"
        android:ellipsize="end"
        android:textColor="#F8FAFC"
        android:textSize="13sp"
        android:visibility="gone" />

    <TextView
        android:id="@+id/widget_task_4"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:paddingTop="4dp"
        android:singleLine="true"
        android:ellipsize="end"
        android:textColor="#F8FAFC"
        android:textSize="13sp"
        android:visibility="gone" />

    <TextView
        android:id="@+id/widget_task_5"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:paddingTop="4dp"
        android:singleLine="true"
        android:ellipsize="end"
        android:textColor="#F8FAFC"
        android:textSize="13sp"
        android:visibility="gone" />
</LinearLayout>
""")

java_dir = "android/app/src/main/java/com/bereket/gsd"
with open(os.path.join(java_dir, "GsdTodayWidgetProvider.java"), "w", encoding="utf-8") as f:
    f.write("""package com.bereket.gsd;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class GsdTodayWidgetProvider extends AppWidgetProvider {
    public static final String PREFS_NAME = "gsd_widget_prefs";
    public static final String KEY_TODAY_DATA = "today_data";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName cn = new ComponentName(context, GsdTodayWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(cn);
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    private static void updateWidget(Context context, AppWidgetManager manager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.gsd_today_widget);

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.putExtra("focus_add", false);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPending = PendingIntent.getActivity(
            context, 101, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, openPending);

        Intent addIntent = new Intent(context, MainActivity.class);
        addIntent.putExtra("focus_add", true);
        addIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent addPending = PendingIntent.getActivity(
            context, 102, addIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_add_btn, addPending);

        int[] taskIds = new int[] {
            R.id.widget_task_1,
            R.id.widget_task_2,
            R.id.widget_task_3,
            R.id.widget_task_4,
            R.id.widget_task_5
        };

        for (int id : taskIds) {
            views.setViewVisibility(id, View.GONE);
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_TODAY_DATA, null);
        if (raw == null || raw.isEmpty()) {
            views.setTextViewText(R.id.widget_count, "0/0");
            views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
        } else {
            try {
                JSONObject json = new JSONObject(raw);
                int total = json.optInt("total", 0);
                int completed = json.optInt("completed", 0);
                JSONArray tasks = json.optJSONArray("tasks");
                views.setTextViewText(R.id.widget_count, completed + "/" + total);

                if (tasks == null || tasks.length() == 0) {
                    views.setTextViewText(R.id.widget_empty, "Nothing scheduled for today.");
                    views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
                } else {
                    views.setViewVisibility(R.id.widget_empty, View.GONE);
                    int count = Math.min(tasks.length(), taskIds.length);
                    for (int i = 0; i < count; i++) {
                        JSONObject t = tasks.getJSONObject(i);
                        String title = t.optString("title", "");
                        boolean done = t.optBoolean("done", false);
                        views.setTextViewText(taskIds[i], (done ? "✓ " : "○ ") + title);
                        views.setTextColor(taskIds[i], Color.parseColor(done ? "#64748B" : "#F8FAFC"));
                        views.setViewVisibility(taskIds[i], View.VISIBLE);
                    }
                }
            } catch (Exception e) {
                views.setTextViewText(R.id.widget_count, "0/0");
                views.setViewVisibility(R.id.widget_empty, View.VISIBLE);
            }
        }

        manager.updateAppWidget(appWidgetId, views);
    }
}
""")

main_act_path = os.path.join(java_dir, "MainActivity.java")
if os.path.exists(main_act_path):
    java_code = """package com.bereket.gsd;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final int PERMISSION_REQUEST_CODE = 1001;
    private static final int MIC_PERMISSION_CODE = 1002;
    private PermissionRequest pendingWebPermissionRequest = null;

    public class GsdWidgetBridge {
        private final Context ctx;
        GsdWidgetBridge(Context ctx) { this.ctx = ctx; }

        @JavascriptInterface
        public void updateTodayTasks(String json) {
            SharedPreferences prefs = ctx.getSharedPreferences(GsdTodayWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(GsdTodayWidgetProvider.KEY_TODAY_DATA, json).apply();
            GsdTodayWidgetProvider.refreshAll(ctx);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestRuntimePermissions();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new GsdWidgetBridge(this), "GsdWidgetBridge");
            this.bridge.getWebView().setWebChromeClient(new BridgeWebChromeClient(this.bridge) {
                @Override
                public void onPermissionRequest(final PermissionRequest request) {
                    runOnUiThread(() -> {
                        if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                            request.grant(request.getResources());
                        } else {
                            pendingWebPermissionRequest = request;
                            ActivityCompat.requestPermissions(MainActivity.this, new String[]{Manifest.permission.RECORD_AUDIO}, MIC_PERMISSION_CODE);
                        }
                    });
                }
            });
        }
        handleWidgetIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWidgetIntent(intent);
    }

    private void handleWidgetIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra("focus_add", false)) {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().postDelayed(() -> {
                    this.bridge.getWebView().evaluateJavascript("window.dispatchEvent(new CustomEvent('gsd:focus-add'));", null);
                }, 600);
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == MIC_PERMISSION_CODE && pendingWebPermissionRequest != null) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                pendingWebPermissionRequest.grant(pendingWebPermissionRequest.getResources());
            } else {
                pendingWebPermissionRequest.deny();
            }
            pendingWebPermissionRequest = null;
        }
    }

    private void requestRuntimePermissions() {
        List<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), PERMISSION_REQUEST_CODE);
        }
    }
}
"""
    with open(main_act_path, "w", encoding="utf-8") as f:
        f.write(java_code)
