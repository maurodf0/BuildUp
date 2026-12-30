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
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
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
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import kotlin.reflect.KClass
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Legge da Health Connect peso, sessioni di allenamento, sonno e totali giornalieri di passi e calorie. Non scrive nulla.
 * Percorsi, pasti, titoli e note non vengono restituiti: delle calorie mangiate esce solo il totale del giorno.
 * Il battito esce solo da `during`, come media e massimo di un allenamento, e l'app non lo invia a nessuno.
 */
@CapacitorPlugin(name = "HealthHistory")
class HealthHistoryPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var launcher: ActivityResultLauncher<Set<String>>? = null
    private var waiting: PluginCall? = null

    private val weight = HealthPermission.getReadPermission(WeightRecord::class)
    private val sessions = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
    private val steps = HealthPermission.getReadPermission(StepsRecord::class)
    private val sleep = HealthPermission.getReadPermission(SleepSessionRecord::class)
    private val burned = HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class)
    private val eaten = HealthPermission.getReadPermission(NutritionRecord::class)
    private val heart = HealthPermission.getReadPermission(HeartRateRecord::class)
    private val readable = setOf(weight, sessions, steps, sleep, burned, eaten, heart)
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
            val wanted = if (supportsHistory()) readable + history else readable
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
        val sleeps = JSArray()
        if (sleep in granted) all(client, SleepSessionRecord::class, maxOf(from, yearAgo())) {
            val awake = it.stages.filter { stage -> stage.stage in AWAKE }.sumOf { stage -> Duration.between(stage.startTime, stage.endTime).toMillis() }
            sleeps.put(JSObject().put("start", it.startTime.toEpochMilli()).put("end", it.endTime.toEpochMilli()).put("awake", awake).put("source", it.metadata.dataOrigin.packageName))
        }
        JSObject().put("weights", weights).put("sessions", found).put("sleeps", sleeps).put("daily", daily(client, granted, from))
    }

    /** Cosa hanno misurato le altre app durante un allenamento. Solo totali e medie, mai i singoli battiti. */
    @PluginMethod
    fun during(call: PluginCall) = settle(call) {
        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        val window = TimeRangeFilter.between(Instant.ofEpochMilli(call.getLong("from")!!), Instant.ofEpochMilli(call.getLong("to")!!))
        val result = JSObject()
        val sources = mutableSetOf<String>()
        // Una richiesta per voce: solo così si sa quale app ha misurato davvero e quale valore è una stima di riempimento.
        if (burned in granted) client.aggregate(AggregateRequest(setOf(TotalCaloriesBurnedRecord.ENERGY_TOTAL), window)).let {
            val value = it[TotalCaloriesBurnedRecord.ENERGY_TOTAL]
            if (value != null && it.dataOrigins.isNotEmpty()) {
                result.put("burned", value.inKilocalories)
                sources += it.dataOrigins.map { origin -> origin.packageName }
            }
        }
        if (steps in granted) client.aggregate(AggregateRequest(setOf(StepsRecord.COUNT_TOTAL), window)).let {
            val value = it[StepsRecord.COUNT_TOTAL]
            if (value != null) {
                result.put("steps", value)
                sources += it.dataOrigins.map { origin -> origin.packageName }
            }
        }
        if (heart in granted && call.getBoolean("heart", false) == true) client.aggregate(AggregateRequest(setOf(HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MAX), window)).let {
            val average = it[HeartRateRecord.BPM_AVG]
            val highest = it[HeartRateRecord.BPM_MAX]
            if (average != null && highest != null) {
                result.put("heartAvg", average).put("heartMax", highest)
                sources += it.dataOrigins.map { origin -> origin.packageName }
            }
        }
        result.put("sources", JSArray(sources.toList()))
    }

    private fun yearAgo() = Instant.now().minus(Duration.ofDays(365))

    /** Totali per giorno di calendario, al massimo dell'ultimo anno. Li somma Health Connect, che scarta i doppioni tra app diverse. */
    private suspend fun daily(client: HealthConnectClient, granted: Set<String>, from: Instant): JSArray {
        val list = JSArray()
        val metrics = buildSet {
            if (steps in granted) add(StepsRecord.COUNT_TOTAL)
            if (burned in granted) add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
            if (eaten in granted) add(NutritionRecord.ENERGY_TOTAL)
        }
        if (metrics.isEmpty()) return list
        // Si parte dal giorno intero successivo: un giorno letto a metà darebbe un totale troppo basso.
        val limit = maxOf(from, yearAgo())
        val first = limit.atZone(ZoneId.systemDefault()).toLocalDate().plusDays(1)
        val tomorrow = LocalDate.now().plusDays(1)
        for (metric in metrics) {
            val days = client.aggregateGroupByPeriod(
                AggregateGroupByPeriodRequest(setOf(metric), TimeRangeFilter.between(first.atStartOfDay(), tomorrow.atStartOfDay()), Period.ofDays(1)),
            )
            for (day in days) {
                // Senza un'app che le misura Health Connect restituisce una stima fissa del consumo a riposo: non è un dato.
                if (day.result.dataOrigins.isEmpty()) continue
                val entry = JSObject().put("day", day.startTime.toLocalDate().toString())
                day.result[StepsRecord.COUNT_TOTAL]?.let { entry.put("steps", it) }
                day.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.let { entry.put("burned", it.inKilocalories) }
                day.result[NutritionRecord.ENERGY_TOTAL]?.let { entry.put("eaten", it.inKilocalories) }
                list.put(entry)
            }
        }
        return list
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
            .put("steps", steps in granted)
            .put("sleep", sleep in granted)
            .put("burned", burned in granted)
            .put("eaten", eaten in granted)
            .put("heart", heart in granted)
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

    private companion object {
        val AWAKE = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED)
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
