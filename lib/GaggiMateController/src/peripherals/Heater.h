#ifndef HEATER_H
#define HEATER_H
#include "Autotune/Autotune.h"
#include "Max31855Thermocouple.h"
#include "TemperatureSensor.h"
#include <SimplePID/SimplePID.h>
#include <atomic>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>

constexpr float MAX_AUTOTUNE_TEMP = 125.0f;
constexpr float TUNER_OUTPUT_SPAN = 1000.0f;

using heater_error_callback_t = std::function<void()>;
using heater_autotune_fail_callback_t = std::function<void()>;
// Kff = combinedKff = output units per watt (disturbance feedforward), derived
// in Heater::loopAutotune as 1000 / heaterWattage when wattage > 0; 0 when the
// caller didn't supply a wattage.
using pid_result_callback_t = std::function<void(float Kp, float Ki, float Kd, float Kff)>;

class Heater {
  public:
    Heater(TemperatureSensor *sensor, uint8_t heaterPin, const heater_error_callback_t &error_callback,
           const pid_result_callback_t &pid_callback, const heater_autotune_fail_callback_t &autotune_fail_callback = nullptr);
    void setup();
    void loop();

    void setSetpoint(float setpoint);
    // A shot is running (Manual or profile, not a flush, hot water or steam): the feedforward's
    // signal on a machine without a brew valve (#226)
    void setShotActive(bool on) { shotActive = on; }
    float getSetpoint() { return setpoint; };
    float getDutyCycle() const { return output / TUNER_OUTPUT_SPAN * 100.0f; }
    void setTunings(float Kp, float Ki, float Kd);
    void autotune(int testTimeSec, int windowSize, int heaterWattage);

    // Thermal feedforward control
    void setThermalFeedforward(float *pumpFlowPtr = nullptr, float incomingWaterTemp = 23.0f, int *valveStatusPtr = nullptr);
    void setFeedforwardScale(float combinedKff); // Set combined Kff value (output units per watt)

    // Diagnostics bench test: when forced, Heater::loop() holds the SSR pin
    // HIGH (100% duty) regardless of PID/setpoint; false returns to normal
    // control (pin forced LOW while setpoint==0). Used only by the
    // GaggiMateController diag-test path, which time-boxes and clears it.
    void setForcedOutput(bool forced) { forcedOutput = forced; }

    // Heat-up check (Settings > Machine, on by default): the stuck-sensor shutdown
    // in loopPid(). The last trip is kept until a restart so the page can show it.
    // With a mains pulse counter it only runs while mains is present (a board on
    // USB alone can't heat and must not trip).
    void setMainsCounter(const volatile long *counter) { mainsCounter = counter; }
    struct RiseTrip {
        bool tripped = false;
        unsigned long at = 0; // millis() of the trip
        float from = 0.0f, to = 0.0f, target = 0.0f;
    };
    void setRiseCheck(bool on) { riseCheck = on; }
    bool isRiseCheck() const { return riseCheck; }
    RiseTrip getRiseTrip() const { return riseTrip; }

  private:
    void setupPid();
    void setupAutotune(int testTimeSec, int windowSize, int heaterWattage);
    void loopPid();
    void loopAutotune();
    float softPwm(uint32_t windowSize);
    void plot(float optimumOutput, float outputScale, uint8_t everyNth);
    float calculateDisturbanceFeedforwardGain();
    float calculateSafetyScaling(float tempError);
    // Stuck-sensor check: full power for this long must raise the reading by this much.
    static constexpr unsigned long NO_RISE_TIMEOUT_MS = 60000;
    static constexpr float NO_RISE_MIN_C = 5.0f;
    unsigned long fullPowerSince = 0;
    float fullPowerStartTemp = 0.0f;
    volatile bool riseCheck = false;
    RiseTrip riseTrip;
    const volatile long *mainsCounter = nullptr;
    long lastMainsCount = 0;
    unsigned long mainsWindowStart = 0;
    bool mainsPresent = false; // until the first full second is counted
    TemperatureSensor *sensor;
    uint8_t heaterPin;
    xTaskHandle taskHandle;
    SimplePID *simplePid = nullptr;
    Autotune *autotuner = nullptr;

    heater_error_callback_t error_callback;
    pid_result_callback_t pid_callback;
    heater_autotune_fail_callback_t autotune_fail_callback;

    float temperature = 0.0f;
    float output = 0.0f;
    float setpoint = 0.0f;
    // A target jump of this much in one step is a mode change: the PID starts fresh (#224)
    static constexpr float PID_RESET_JUMP_C = 10.0f;
    std::atomic<bool> pidResetPending{false};
    std::atomic<bool> shotActive{false};
    // The feedforward works up to this far over target (#226; the original: 1 C)
    static constexpr float FF_OVER_TARGET_C = 5.0f;
    bool forcedOutput = false;
    float Kp = 2.4;
    float Ki = 40;
    float Kd = 10;
    int plotCount = 0;

    bool relayStatus = false;
    unsigned long windowStartTime = 0;

    // Autotune variables
    bool startup = true;
    bool autotuning = false;
    // Stashed at autotune-start (BLE field 3) so loopAutotune can derive
    // combinedKff = 1000 / wattage on completion. 0 ⇒ caller didn't supply
    // wattage (older display firmware) ⇒ skip combinedKff derivation.
    int autotuneHeaterWattage = 0;

    // Thermal feedforward variables
    float *pumpFlowRate = nullptr;
    int *valveStatus = nullptr;
    float lastSafetyFactor = 1.0f; // For smooth safety scaling transitions
    float incomingWaterTemp = 23.0f;
    float heaterEfficiency = 0.95f; // 95% efficiency (immersion heater)
    float heatLossWatts = 5.0f;     // 5W heat loss (well-insulated boiler)
    float combinedKff = 0.0f;       // Combined feedforward gain (output units per watt) - disabled by default

    // Thermal model constants
    static constexpr float WATER_DENSITY = 1.0f;        // g/ml
    static constexpr float WATER_SPECIFIC_HEAT = 4.18f; // J/(g·°C)

    const char *LOG_TAG = "Heater";
    static void loopTask(void *arg);
};

#endif // HEATER_H
