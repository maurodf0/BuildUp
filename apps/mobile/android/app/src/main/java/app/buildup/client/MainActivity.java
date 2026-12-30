package app.buildup.client;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(HealthHistoryPlugin.class);
        registerPlugin(ScreenPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Evita il lampo bianco all'avvio con il tema scuro.
        getBridge().getWebView().setBackgroundColor(getColor(R.color.app_background));
    }
}
