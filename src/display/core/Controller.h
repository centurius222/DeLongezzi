#ifndef CONTROLLER_H
#define CONTROLLER_H

#include "GaggiMateClient.h"
#include "PluginManager.h"
#include "Settings.h"
#include "SystemInfo.h"
#include <WiFi.h>
#include <display/core/ProfileManager.h>
#include <display/core/process/Process.h>
#include <mutex>
#include <vector>
#ifndef GAGGIMATE_HEADLESS
#include <display/drivers/Driver.h>
#include <display/ui/default/DefaultUI.h>
#endif

const IPAddress WIFI_AP_IP(4, 4, 4, 1); // the IP address the web server, Samsung requires the IP to be in public space
const IPAddress WIFI_SUBNET_MASK(255, 255, 255, 0); // no need to change: https://avinetworks.com/glossary/subnet-mask/

enum class VolumetricMeasurementSource { INACTIVE, FLOW_ESTIMATION, BLUETOOTH };

class Controller {
  public:
    Controller() = default;

    void setup();
    void connect();
    void loop();
    void loopLogic();
    void loopControl();

    void setMode(int newMode);
    void setTargetTemp(float temperature);
    void setPressureScale();
    void setPumpModelCoeffs();
    void setPidSettings();
    void setTargetGrindDuration(int duration);
    void setTargetGrindVolume(double volume);
    // Manual mode. Pressure is live — updateControl() reads it every cycle, so
    // it can change mid-shot. Weight is read once, when the process starts.
    void setManualPressureTarget(float pressure);
    void setManualWeightTarget(float grams);

    int getMode() const;
    // The mode a wake from standby returns to: Manual or Brew, whichever was on before
    // standby (Brew after Steam, Water or Grind, so it never wakes up steaming).
    int getWakeMode() const { return wakeMode; }

    float getTargetTemp() const;
    int getTargetGrindDuration() const;
    virtual float getManualPressureTarget() const { return settings.getTargetManualPressure(); }
    virtual float getManualWeightTarget() const { return settings.getTargetManualWeight(); }
    virtual float getCurrentTemp() const { return currentTemp; }
    bool isActive() const;
    bool isGrindActive() const;
    bool isUpdating() const;
    bool isAutotuning() const;
    // Up on the setup-portal fallback hotspot because the router wasn't reachable at boot.
    bool isPortalFallback() const { return portalFallback; }
    // Longest gap between shot-logic passes over the last minute or so (Diagnostics; the
    // pass is due every 100 ms, 200 ms in standby).
    unsigned long getLogicMaxGapMs() const { return logicGapPrev > logicGapNow ? logicGapPrev : logicGapNow; }
    bool isReady() const;
    bool isVolumetricAvailable() const;
    uint32_t getBrewRefusedSeq() const { return brewRefusedSeq; } // #223: the page says why BREW didn't start
    bool isSDCard() const { return sdcard; }
    virtual float getTargetPressure() const { return targetPressure; }
    virtual float getTargetFlow() const { return targetFlow; }
    virtual float getCurrentPressure() const { return pressure; }
    void setCurrentPressure(float bar) { pressure = bar; }
    virtual float getCurrentPuckFlow() const { return currentPuckFlow; }
    virtual float getCurrentPumpFlow() const { return currentPumpFlow; }
    virtual float getCurrentPumpPower() const { return currentPumpPower; }
    virtual float getCurrentHeaterPower() const { return currentHeaterPower; }
    virtual float getCurrentPuckResistance() const { return currentPuckResistance; }
    virtual float getCurrentCoffeeVolume() const { return currentCoffeeVolume; }

    bool isTaskHealthy() const { return is_task_healthy(eTaskGetState(logicTaskHandle)); }

    void autotune(int testTime, int samples, int heaterWattage);
    void startProcess(Process *process);
    // Dereferencing the returned pointers requires holding getProcessLock() — the
    // logic task and control entry points delete them at any time (GM-147).
    Process *getProcess() const { return currentProcess; }
    Process *getLastProcess() const { return lastProcess; }
    std::recursive_mutex &getProcessLock() const { return processMutex; }
    Settings &getSettings() { return settings; }
    ProfileManager *getProfileManager() { return profileManager; }
#ifndef GAGGIMATE_HEADLESS
    DefaultUI *getUI() const { return ui; }
#endif
    bool isErrorState() const { return error > 0; }
    int getError() const { return error; }

    // Event callback methods
    void updateLastAction();
    void raiseTemp();
    void lowerTemp();
    void raiseBrewTarget();
    void lowerBrewTarget();
    void raiseGrindTarget();
    void lowerGrindTarget();
    void activate();
    void deactivate();
    void clear();
    void activateGrind();
    void deactivateGrind();
    void activateStandby();
    void deactivateStandby();
    void wakeFromStandby(); // leave standby into getWakeMode()
    void onOTAUpdate();
    void onScreenReady();
    void onTargetToggle();
    void onTargetChange(ProcessTarget target);
    void onProfileSave() const;
    void onProfileSaveAsNew();
    void onVolumetricMeasurement(double measurement, VolumetricMeasurementSource source);
    void setVolumetricOverride(bool override) { volumetricOverride = override; }
    bool isBluetoothScaleHealthy() const;
    void onFlush();
    int getWaterLevel() const {
        float reversedLevel = static_cast<float>(settings.getEmptyTankDistance()) -
                              static_cast<float>(std::min(settings.getEmptyTankDistance(), tofDistance));
        float range = static_cast<float>(settings.getEmptyTankDistance() - settings.getFullTankDistance());
        return static_cast<int>(std::min(reversedLevel / range * 100.0f, 100.0f));
    };
    int getTofDistance() const { return tofDistance; }

    void onVolumetricDelete();
    bool isLowWaterLevel() const { return getWaterLevel() < 20; };

    SystemInfo getSystemInfo() const { return systemInfo; }

    GaggiMateClient *getClientController() { return &comms; }

  private:
    // Initialization methods
#ifndef GAGGIMATE_HEADLESS
    void setupPanel();
#endif
    void setupBluetooth();
    void onSystemInfo(const char *hardware, const char *version, uint32_t protocolVersion, bool dimming, bool pressure,
                      bool ledControl, bool tof, std::vector<uint32_t> addons);
    // Connected to a controller too old to speak the framed protocol: drive the
    // same path as a protocol-version mismatch (OTA recovery only). infoJson is
    // the legacy INFO characteristic contents (hardware/version/capabilities).
    void onIncompatibleController(const String &infoJson);
    void setupWifi();

    // Functional methods
    void updateControl();
    // Switch the BLE connection interval based on whether a process is running.
    // force re-applies even if the desired state is unchanged (use on connect).
    void applyConnectionPriority(bool force = false);

    // Process lifecycle (GM-147): the *Locked helpers assume processMutex is held and
    // collect the event ids to fire; the public wrappers dispatch them after unlocking
    // so plugin handlers never run under the lock (avoids lock-order inversions).
    bool isActiveLocked() const { return currentProcess != nullptr && currentProcess->isActive(); }
    void startProcessLocked(Process *process, std::vector<const char *> &events);
    void deactivateLocked(std::vector<const char *> &events);
    void clearLocked(std::vector<const char *> &events);
    void dispatchEvents(const std::vector<const char *> &events);

    // Event handlers
    void onTempRead(float temperature);

    void handleBrewButton(int brewButtonStatus);
    void handleSteamButton(int steamButtonStatus);
    void handleWaterButton(int buttonStatus);
    void handleProfileButton(int buttonStatus, String id);
    void handleProfileUpdate();

    // Private Attributes
#ifndef GAGGIMATE_HEADLESS
    DefaultUI *ui = nullptr;
    Driver *driver = nullptr;
#endif
    GaggiMateClient comms;
    hw_timer_t *timer = nullptr;
    Settings settings;
    PluginManager *pluginManager{};
    ProfileManager *profileManager{};

    int mode = MODE_BREW;
    int wakeMode = MODE_BREW;
    float currentTemp = 0;
    float pressure = 0.0f;
    float targetPressure = 0.0f;
    float currentPuckFlow = 0.0f;
    float currentPumpFlow = 0.0f;
    float currentPumpPower = 0.0f;
    float currentHeaterPower = 0.0f;
    float currentPuckResistance = 0.0f;
    float currentCoffeeVolume = 0.0f;
    float targetFlow = 0.0f;
    int tofDistance = 0;

    SystemInfo systemInfo{};

    // Last control values sent to the controller. updateControl() only
    // transmits components that differ from these (the controller is stateful
    // and delivery is acknowledged). Reset on (re)connect to force a full resend.
    BoilerCommand lastBoiler{};
    PumpCommand lastPump{};
    RelayCommand lastRelay{};
    bool lastAlt = false;
    bool controlStateSent = false;

    // BLE connection-interval priority: tight while a process runs, relaxed when
    // idle (frees radio airtime for Wi-Fi). Tracks the last requested state.
    bool connLowLatency = false;

    // Guards currentProcess/lastProcess lifecycle across tasks (UI, AsyncTCP, BLE
    // callbacks, logic task). Recursive: locked composites call locked primitives.
    mutable std::recursive_mutex processMutex;
    Process *currentProcess = nullptr;
    Process *lastProcess = nullptr;

    unsigned long grindActiveUntil = 0;
    unsigned long lastPing = 0;
    unsigned long lastProgress = 0;
    unsigned long lastAction = 0;
    unsigned long processStartedAt = 0; // for the Debug log's STOP line (#205)
    bool loaded = false;
    bool updating = false;
    bool autotuning = false;
    bool isApConnection = false;

    // Set when the router was unreachable at boot (setup-portal fallback,
    // 2026-10-13/14): the machine opened the portal hotspot alongside the STA
    // client; loop() tries the router once a minute with nobody on the hotspot
    // and restarts onto it once a try connects.
    bool portalFallback = false;
    unsigned long lastFallbackTry = 0;
    bool fallbackRestartPending = false;
    // WiFi up/down is signalled (flag only) from the Arduino WiFi event task and
    // acted on in loop(): doing server/socket/mDNS start-stop in that small-stack
    // callback corrupted the heap under load. See setupWifi() + loop().
    volatile bool wifiConnectedPending = false;
    volatile bool wifiDisconnectedPending = false;
    // Wi-Fi event task only (disconnect / got-IP handlers): one log line per outage (build 967)
    bool wifiDropLogged = false;
    bool initialized = false;
    bool screenReady = false;
    bool waitingForController = false;
    unsigned long connectStartTime = 0;
    // Re-send the config burst for a few seconds after a (re)connect (see loop()).
    unsigned long configResendUntil = 0;
    unsigned long lastConfigResend = 0;
    static const unsigned long CONFIG_RESEND_WINDOW_MS = 8000;
    static const unsigned long CONFIG_RESEND_INTERVAL_MS = 1000;
    bool volumetricOverride = false;
    bool processCompleted = false;
    bool steamReady = false;
    bool sdcard = false;
    int error = 0;

    // Bluetooth scale connection monitoring
    VolumetricMeasurementSource currentVolumetricSource = VolumetricMeasurementSource::INACTIVE;
    unsigned long lastBluetoothMeasurement = 0;
    volatile uint32_t brewRefusedSeq = 0; // #223: BREW refused (a weight-only profile, or Manual with STOP AT (985), no scale)
    // #227 (the owner): + and - in steam / hot water hold until standby or a restart; Settings keeps
    // the default. 0 = none; dropped too when the Settings value changes meanwhile (*Base: its value then).
    volatile float steamTempOverride = 0.0f;
    volatile int steamOverrideBase = 0;
    volatile float waterTempOverride = 0.0f;
    volatile int waterOverrideBase = 0;
    static const unsigned long BLUETOOTH_GRACE_PERIOD_MS = 1500; // 1.5 second grace period
    static const unsigned long CONTROLLER_WAITING_TIMEOUT_MS = 10000;

    xTaskHandle logicTaskHandle;
    volatile unsigned long logicGapNow = 0, logicGapPrev = 0;

    static void loopLogicTask(void *arg);
};

#endif // CONTROLLER_H
