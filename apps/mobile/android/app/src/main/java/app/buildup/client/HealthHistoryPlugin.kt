package app.buildup.client

import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.time.Duration
import java.time.Instant
import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Legge da Health Connect solo peso e sessioni di allenamento, e non scrive nulla.
 * Calorie, percorsi, battito, titoli e note delle sessioni non vengono richiesti né restituiti.
 */
@CapacitorPlugin(name = "HealthHistory")
class HealthHistoryPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var launcher: ActivityResultLauncher<Set<String>>? = null
    private var waiting: PluginCall? = null

    private val weight = HealthPermission.getReadPermission(WeightRecord::class)
    private val sessions = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    private val history = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

    override fun load() {
        launcher = bridge.registerForActivityResult(PermissionController.createRequestPermissionResultContract()) {
            waiting?.let { call -> settle(call) { status() } }
            waiting = null
        }
    }

    override fun handleOnDestroy() {
        scope.cancel()
    }

    @PluginMethod
    fun status(call: PluginCall) = settle(call) { status() }

    /** Apre la schermata dei permessi di Android e risponde quando si chiude. */
    @PluginMethod
    fun connect(call: PluginCall) {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) return settle(call) { status() }
        try {
            val wanted = if (supportsHistory()) setOf(weight, sessions, history) else setOf(weight, sessions)
            waiting?.reject("replaced")
            waiting = call
            launcher!!.launch(wanted)
        } catch (e: Exception) {
            waiting = null
            fail(call, e)
        }
    }

    @PluginMethod
    fun read(call: PluginCall) = settle(call) {
        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        val asked = Instant.ofEpochMilli(call.getLong("from") ?: 0L)
        // Senza il permesso sullo storico Health Connect rifiuta tutto ciò che precede i 30 giorni.
        val from = if (history in granted) asked else maxOf(asked, Instant.now().minus(Duration.ofDays(30)))
        val weights = JSArray()
        val found = JSArray()
        if (weight in granted) all(client, WeightRecord::class, from) {
            weights.put(JSObject().put("at", it.time.toEpochMilli()).put("kg", it.weight.inKilograms))
        }
        if (sessions in granted) all(client, ExerciseSessionRecord::class, from) {
            found.put(
                JSObject().put("id", it.metadata.id).put("kind", kind(it.exerciseType)).put("start", it.startTime.toEpochMilli())
                    .put("end", it.endTime.toEpochMilli()).put("source", it.metadata.dataOrigin.packageName),
            )
        }
        JSObject().put("weights", weights).put("sessions", found)
    }

    /** Impostazioni di Health Connect, oppure la sua pagina sul Play Store se manca o va aggiornato. */
    @PluginMethod
    fun openSettings(call: PluginCall) {
        val ready = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
        val intent = if (ready) Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS)
        else Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata"))
        try {
            activity.startActivity(intent)
            call.resolve()
        } catch (e: Exception) {
            fail(call, e)
        }
    }

    private fun supportsHistory() = HealthConnectClient.getOrCreate(context).features
        .getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) == HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

    private suspend fun status(): JSObject {
        val sdk = HealthConnectClient.getSdkStatus(context)
        val ready = sdk == HealthConnectClient.SDK_AVAILABLE
        val granted = if (ready) HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions() else emptySet()
        return JSObject()
            .put("available", if (ready) "yes" else if (sdk == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) "update" else "no")
            .put("weight", weight in granted)
            .put("sessions", sessions in granted)
            .put("history", history in granted)
            .put("historySupported", ready && supportsHistory())
    }

    private suspend fun <T : Record> all(client: HealthConnectClient, type: KClass<T>, from: Instant, each: (T) -> Unit) {
        var page: String? = null
        do {
            val response = client.readRecords(ReadRecordsRequest(type, TimeRangeFilter.after(from), pageSize = 1000, pageToken = page))
            response.records.forEach(each)
            page = response.pageToken
            // Fino ad Android 13 l'ultima pagina risponde con un testo vuoto, non con null.
        } while (!page.isNullOrEmpty())
    }

    private fun settle(call: PluginCall, job: suspend () -> JSObject) {
        scope.launch {
            try {
                call.resolve(job())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                fail(call, e)
            }
        }
    }

    /** Solo il tipo di errore: i messaggi potrebbero contenere dati. */
    private fun fail(call: PluginCall, e: Exception) {
        Log.w("HealthHistory", e.javaClass.simpleName)
        call.reject("health_connect", e.javaClass.simpleName)
    }

    private fun kind(type: Int): String = when (type) {
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS -> "strength"
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "cycling"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL, ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "swimming"
        ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_BOOT_CAMP -> "hiit"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "yoga"
        ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "pilates"
        ExerciseSessionRecord.EXERCISE_TYPE_ROWING, ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "rowing"
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "elliptical"
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING, ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE -> "stairs"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
        ExerciseSessionRecord.EXERCISE_TYPE_DANCING -> "dancing"
        ExerciseSessionRecord.EXERCISE_TYPE_SKIING, ExerciseSessionRecord.EXERCISE_TYPE_SNOWBOARDING -> "skiing"
        ExerciseSessionRecord.EXERCISE_TYPE_ROCK_CLIMBING -> "climbing"
        ExerciseSessionRecord.EXERCISE_TYPE_SOCCER, ExerciseSessionRecord.EXERCISE_TYPE_BASKETBALL, ExerciseSessionRecord.EXERCISE_TYPE_VOLLEYBALL,
        ExerciseSessionRecord.EXERCISE_TYPE_RUGBY, ExerciseSessionRecord.EXERCISE_TYPE_HANDBALL -> "team"
        ExerciseSessionRecord.EXERCISE_TYPE_TENNIS, ExerciseSessionRecord.EXERCISE_TYPE_TABLE_TENNIS, ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON,
        ExerciseSessionRecord.EXERCISE_TYPE_SQUASH, ExerciseSessionRecord.EXERCISE_TYPE_RACQUETBALL -> "racket"
        ExerciseSessionRecord.EXERCISE_TYPE_MARTIAL_ARTS, ExerciseSessionRecord.EXERCISE_TYPE_BOXING -> "martial"
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "stretching"
        else -> "other"
    }
}
