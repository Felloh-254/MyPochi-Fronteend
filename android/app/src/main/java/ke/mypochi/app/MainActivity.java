package ke.mypochi.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

import ke.mypochi.app.sms.MpesaSmsPlugin;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Local plugins must be registered before the bridge starts.
        registerPlugin(MpesaSmsPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
