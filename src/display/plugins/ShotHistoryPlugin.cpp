#include "ShotHistoryPlugin.h"
#include <display/core/debugLog.h>

#include <LittleFS.h>
#include <SD_MMC.h>
#include <cmath>
#include <cstddef>
#include <display/core/Controller.h>
#include <display/core/ProfileManager.h>
#include <display/core/process/BrewProcess.h>
#include <display/core/process/ManualProcess.h>
#include <display/core/utils.h>
#include <display/models/shot_log_format.h>
#include <display/util/PsramAllocator.h>

// The web plugin's free figure (#177; REVIEW_980.md #5/#6): what a file takes in LittleFS, and a
// file's change moved onto the figure. Only for the built-in storage (not an SD card).
extern size_t webStoredBytes(size_t bytes);
extern void webStorageFileChanged(size_t before, size_t after);

namespace {
size_t fileSizeOf(FS *fs, const String &path) {
    if (!fs->exists(path))
        return 0;
    File f = fs->open(path, "r");
    if (!f)
        return 0;
    const size_t n = f.size();
    f.close();
    return n;
}
constexpr float TEMP_SCALE = 10.0f;
constexpr float PRESSURE_SCALE = 10.0f;
constexpr float FLOW_SCALE = 100.0f;
constexpr float WEIGHT_SCALE = 10.0f;
constexpr float RESISTANCE_SCALE = 100.0f;

constexpr uint16_t TEMP_MAX_VALUE = 2000;    // 200.0 °C
constexpr uint16_t PRESSURE_MAX_VALUE = 200; // 20.0 bar
constexpr uint16_t WEIGHT_MAX_VALUE = 10000; // 1000.0 g
constexpr uint16_t RESISTANCE_MAX_VALUE = 0xFFFF;
constexpr int16_t FLOW_MIN_VALUE = -2000; // -20.00 ml/s
constexpr int16_t FLOW_MAX_VALUE = 2000;  //  20.00 ml/s

// Largest believable change in scale weight within one sample interval. A real
// espresso never adds >5 g in 250 ms (that is already 20 ml/s, the saturation
// point of the vf field); anything larger is a scale/BLE glitch and must not be
// folded into the flow EMA, where a single bad reading would otherwise pin vf at
// the ±20 floor for seconds while the EMA bleeds off. See GM-110.
constexpr float MAX_PLAUSIBLE_WEIGHT_DELTA = 5.0f; // grams per sample

uint16_t encodeUnsigned(float value, float scale, uint16_t maxValue) {
    if (!std::isfinite(value)) {
        return 0;
    }
    float scaled = value * scale;
    if (scaled < 0.0f) {
        scaled = 0.0f;
    }
    scaled += 0.5f;
    uint32_t fixed = static_cast<uint32_t>(scaled);
    if (fixed > maxValue) {
        fixed = maxValue;
    }
    return static_cast<uint16_t>(fixed);
}

int16_t encodeSigned(float value, float scale, int16_t minValue, int16_t maxValue) {
    if (!std::isfinite(value)) {
        return 0;
    }
    float scaled = value * scale;
    if (scaled >= 0.0f) {
        scaled += 0.5f;
    } else {
        scaled -= 0.5f;
    }
    int32_t fixed = static_cast<int32_t>(scaled);
    if (fixed < minValue) {
        fixed = minValue;
    }
    if (fixed > maxValue) {
        fixed = maxValue;
    }
    return static_cast<int16_t>(fixed);
}

String padId(String id, int length = 6) {
    while (id.length() < length) {
        id = "0" + id;
    }
    return id;
}
} // namespace

ShotHistoryPlugin ShotHistory;

void ShotHistoryPlugin::setup(Controller *c, PluginManager *pm) {
    controller = c;
    pluginManager = pm;
    if (controller->isSDCard()) {
        fs = &SD_MMC;
        ESP_LOGI("ShotHistoryPlugin", "Logging shot history to SD card");
    }
    pm->on("controller:brew:start", [this](Event const &) { startRecording(); });
    pm->on("controller:brew:end", [this](Event const &) { endRecording(); });
    pm->on("controller:brew:clear", [this](Event const &) { endExtendedRecording(); });
    // Manual-mode runs, only when Settings > General > "Save Manual shots" is on.
    pm->on("controller:manual:start", [this](Event const &) {
        if (controller->getSettings().isSaveManualShots()) {
            startRecording(true);
        }
    });
    pm->on("controller:manual:end", [this](Event const &) {
        if (recording && manualShot) {
            endRecording();
        }
    });
    pm->on("controller:manual:clear", [this](Event const &) {
        if (manualShot) {
            endExtendedRecording();
        }
    });
    pm->on("controller:volumetric-measurement:estimation:change",
           [this](Event const &event) { currentEstimatedWeight = event.getFloat("value"); });
    pm->on("controller:volumetric-measurement:bluetooth:change",
           [this](Event const &event) { currentBluetoothWeight = event.getFloat("value"); });
    pm->on("boiler:currentTemperature:change", [this](Event const &event) { currentTemperature = event.getFloat("value"); });
    pm->on("pump:puck-resistance:change", [this](Event const &event) { currentPuckResistance = event.getFloat("value"); });
    // Initialize rebuild state
    rebuildInProgress = false;
    // Leftover from the abandoned separate recent-shots index; aggregates now live in index.bin.
    if (fs->exists("/h/recent.bin")) {
        fs->remove("/h/recent.bin");
    }
    removeInterruptedShots();
    xTaskCreatePinnedToCore(loopTask, "ShotHistoryPlugin::loop", configMINIMAL_STACK_SIZE * 6, this, 1, &taskHandle, 0);
}

float ShotHistoryPlugin::currentShotWeight() {
    if (!manualShot) {
        return currentBluetoothWeight > 0.0f ? currentBluetoothWeight : 0.0f;
    }
    // Manual: the process's own yield, measured from its first scale reading, so
    // a tare that didn't land isn't counted and History shows what the panel
    // showed. Once the process is cleared, keep the last weight.
    std::lock_guard<std::recursive_mutex> guard(controller->getProcessLock());
    Process *process = controller->getProcess();
    if (process == nullptr || process->getType() != MODE_MANUAL) {
        process = controller->getLastProcess();
    }
    if (process == nullptr || process->getType() != MODE_MANUAL) {
        return lastBluetoothWeight;
    }
    const double volume = static_cast<ManualProcess *>(process)->getCurrentVolume();
    return volume > 0.0 ? static_cast<float>(volume) : 0.0f;
}

void ShotHistoryPlugin::record() {
    std::lock_guard<std::recursive_mutex> shotGuard(shotMutex);
    bool shouldRecord = recording || extendedRecording;
    const int shotMode = manualShot ? MODE_MANUAL : MODE_BREW;
    float btWeight = 0.0f;

    if (shouldRecord && (controller->getMode() == shotMode || extendedRecording)) {
        btWeight = currentShotWeight();
        // After the pump stops: a sudden drop means the cup was lifted or the
        // scale tared. Stop here and keep the weight from before it.
        if (!recording && extendedRecording && btWeight < lastBluetoothWeight - MAX_PLAUSIBLE_WEIGHT_DELTA) {
            extendedRecording = false;
            shouldRecord = false;
        }
    }

    if (shouldRecord && (controller->getMode() == shotMode || extendedRecording)) {
        if (!isFileOpen) {
            if (!fs->exists("/h")) {
                fs->mkdir("/h");
            }
            currentFile = fs->open("/h/" + currentId + ".slog", FILE_WRITE);
            if (currentFile) {
                isFileOpen = true;
                // Prepare header
                memset(&header, 0, sizeof(header));
                header.magic = SHOT_LOG_MAGIC;
                header.version = SHOT_LOG_VERSION;
                header.reserved0 = (uint8_t)SHOT_LOG_SAMPLE_SIZE; // record sample size actually used
                header.headerSize = SHOT_LOG_HEADER_SIZE;
                header.sampleInterval = SHOT_LOG_SAMPLE_INTERVAL_MS;
                header.fieldsMask = SHOT_LOG_FIELDS_MASK_ALL;
                header.startEpoch = getTime();
                if (manualShot) {
                    strncpy(header.profileId, "manual", sizeof(header.profileId) - 1);
                    strncpy(header.profileName, "Manual", sizeof(header.profileName) - 1);
                } else {
                    Profile profile = controller->getProfileManager()->getSelectedProfile();
                    strncpy(header.profileId, profile.id.c_str(), sizeof(header.profileId) - 1);
                    strncpy(header.profileName, profile.label.c_str(), sizeof(header.profileName) - 1);
                }
                header.profileId[sizeof(header.profileId) - 1] = '\0';
                header.profileName[sizeof(header.profileName) - 1] = '\0';
                header.phaseTransitionCount = 0; // Initialize phase transition count
                // Brew delay (ms) the shot ran with; round and clamp into the uint16_t field
                double delayMs = currentBrewDelay > 0.0 ? currentBrewDelay + 0.5 : 0.0;
                header.brewDelayMs = delayMs > 65535.0 ? 65535 : static_cast<uint16_t>(delayMs);
                // Write header placeholder
                currentFile.write(reinterpret_cast<const uint8_t *>(&header), sizeof(header));
            }
        }
        // Bluetooth weight flow (vf): derive from the same non-negative weight we
        // store in sample.v so the two can never disagree, and skip the EMA update
        // on an implausible single-sample jump so one bad scale/BLE reading cannot
        // saturate vf for seconds. See GM-110.
        const float btDiff = btWeight - lastBluetoothWeight;
        if (fabsf(btDiff) <= MAX_PLAUSIBLE_WEIGHT_DELTA) {
            const float btFlow = btDiff / (SHOT_LOG_SAMPLE_INTERVAL_MS / 1000.0f);
            currentBluetoothFlow = currentBluetoothFlow * 0.75f + btFlow * 0.25f;
        }
        lastBluetoothWeight = btWeight;

        ShotLogSample sample{};
        uint32_t tick = sampleCount <= 0xFFFF ? sampleCount : 0xFFFF;
        sample.t = static_cast<uint16_t>(tick);
        sample.tt = encodeUnsigned(controller->getTargetTemp(), TEMP_SCALE, TEMP_MAX_VALUE);
        sample.ct = encodeUnsigned(currentTemperature, TEMP_SCALE, TEMP_MAX_VALUE);
        sample.tp = encodeUnsigned(controller->getTargetPressure(), PRESSURE_SCALE, PRESSURE_MAX_VALUE);
        sample.cp = encodeUnsigned(controller->getCurrentPressure(), PRESSURE_SCALE, PRESSURE_MAX_VALUE);
        sample.fl = encodeSigned(controller->getCurrentPumpFlow(), FLOW_SCALE, FLOW_MIN_VALUE, FLOW_MAX_VALUE);
        sample.tf = encodeSigned(controller->getTargetFlow(), FLOW_SCALE, FLOW_MIN_VALUE, FLOW_MAX_VALUE);
        sample.pf = encodeSigned(controller->getCurrentPuckFlow(), FLOW_SCALE, FLOW_MIN_VALUE, FLOW_MAX_VALUE);
        sample.vf = encodeSigned(currentBluetoothFlow, FLOW_SCALE, FLOW_MIN_VALUE, FLOW_MAX_VALUE);
        sample.v = encodeUnsigned(btWeight, WEIGHT_SCALE, WEIGHT_MAX_VALUE);
        sample.ev = encodeUnsigned(currentEstimatedWeight, WEIGHT_SCALE, WEIGHT_MAX_VALUE);
        sample.pr = encodeUnsigned(currentPuckResistance, RESISTANCE_SCALE, RESISTANCE_MAX_VALUE);
        sample.si = getSystemInfo(); // Pack system state information

        // Track phase transitions
        if (controller->getMode() == MODE_BREW) {
            // Deref under the process lock — other tasks delete the process at any time (GM-147).
            std::lock_guard<std::recursive_mutex> guard(controller->getProcessLock());
            Process *process = controller->getProcess();
            if (process != nullptr && process->getType() == MODE_BREW) {
                auto *brewProcess = static_cast<BrewProcess *>(process);
                uint8_t currentPhase = static_cast<uint8_t>(brewProcess->phaseIndex);

                // Check for phase transition
                if (currentPhase != lastRecordedPhase) {
                    recordPhaseTransition(currentPhase, sampleCount, static_cast<uint8_t>(brewProcess->lastExitReason));
                    lastRecordedPhase = currentPhase;
                }
            }
        } else if (manualShot && lastRecordedPhase == 0xFF) {
            // One phase, "Manual", from the first sample, like every profile shot has.
            recordPhaseTransition(0, sampleCount, static_cast<uint8_t>(PhaseExitReason::NONE));
            lastRecordedPhase = 0;
        }

        if (isFileOpen) {
            if (ioBufferPos + sizeof(sample) > sizeof(ioBuffer)) {
                flushBuffer();
            }
            memcpy(ioBuffer + ioBufferPos, &sample, sizeof(sample));
            ioBufferPos += sizeof(sample);
            sampleCount++;

            // Track running aggregates for the rolling recent-shots buffer.
            tempSumScaled += sample.ct;
            tempSampleCount++;
            if (sample.cp > maxPressureScaled) {
                maxPressureScaled = sample.cp;
            }
            if (sample.fl > 0) {
                flowSumScaled += sample.fl;
                positiveFlowCount++;
            }
        }

        // Check for early index insertion (once per shot, while it is still running past the minimum)
        if (!indexEntryCreated && recording && (millis() - shotStart) > MIN_SHOT_DURATION_MS) {
            indexEntryCreated = createEarlyIndexEntry();
        }

        // Check for weight stabilization during extended recording
        if (extendedRecording) {
            const unsigned long now = millis();

            bool canProcessWeight = (controller != nullptr);
            if (canProcessWeight) {
                canProcessWeight = controller->isVolumetricAvailable();
            }

            if (!canProcessWeight) {
                // If BLE connection is unstable, end extended recording early
                extendedRecording = false;
                return;
            }

            const float weightDiff = abs(currentBluetoothWeight - lastStableWeight);

            if (weightDiff < WEIGHT_STABILIZATION_THRESHOLD) {
                if (lastWeightChangeTime == 0) {
                    lastWeightChangeTime = now;
                }
                // Weight has been stable for the threshold time, stop extended recording
                if (now - lastWeightChangeTime >= WEIGHT_STABILIZATION_TIME) {
                    extendedRecording = false;
                }
            } else {
                // Weight changed, reset stabilization timer
                lastWeightChangeTime = 0;
                lastStableWeight = currentBluetoothWeight;
            }

            // Also stop extended recording after maximum duration
            if (now - extendedRecordingStart >= EXTENDED_RECORDING_DURATION) {
                extendedRecording = false;
            }
        }
    }
    if (!recording && !extendedRecording && isFileOpen) {
        finishShot();
    }
}

void ShotHistoryPlugin::finishShot() {
    flushBuffer();
    // Patch header with sampleCount and duration
    header.sampleCount = sampleCount;
    // The pump's time (start to stop), as the panel showed it: the drip recording after the stop
    // (up to 3 s with a scale) made History's time that much longer (shot #30: 29.4 s pumped, 32.7 s shown).
    header.durationMs = shotPumpMs > 0 ? shotPumpMs : millis() - shotStart;
    header.finalExitReason = finalExitReason; // why the shot ended (last phase exit or manual abort)
    // The last recorded sample's weight: a tare or a lifted cup after the shot can't zero it.
    float finalWeight = lastBluetoothWeight;
    header.finalWeight = finalWeight > 0.0f ? encodeUnsigned(finalWeight, WEIGHT_SCALE, WEIGHT_MAX_VALUE) : 0;
    currentFile.seek(0, SeekSet);
    currentFile.write(reinterpret_cast<const uint8_t *>(&header), sizeof(header));
    const size_t shotBytes = currentFile.size(); // for the free figure (#177)
    currentFile.close();
    isFileOpen = false;
    // Pump time, not the file's duration (that includes the drip recording after the stop).
    if (shotPumpMs < MIN_SHOT_DURATION_MS) { // Exclude failed shots and flushes
        dlzDebugLine("SHOT not kept: the pump ran %lu.%lu s (under 15 s: failed, choked or a flush)", shotPumpMs / 1000,
                     (shotPumpMs % 1000) / 100); // (#205)
        fs->remove("/h/" + currentId + ".slog");

        // If we created an early index entry, mark it as deleted
        if (indexEntryCreated) {
            markIndexDeleted(currentId.toInt());
        }
    } else {
        {
            // the kept shot (#205): how it ended is the R7-1 kind of check
            static const char *const reasons[] = {"none", "weight target", "pressure target", "flow target",
                                                  "water target", "time", "safety timeout", "stopped by hand",
                                                  "scale lost", "no weight rise"}; // #223
            const int g = finalWeight > 0.0f ? static_cast<int>(finalWeight * 10 + 0.5f) : 0;
            dlzDebugLine("SHOT #%d kept: '%s', pump %lu.%lu s, %d.%d g, ended: %s", currentId.toInt(), header.profileName,
                         shotPumpMs / 1000, (shotPumpMs % 1000) / 100, g / 10, g % 10,
                         finalExitReason < 10 ? reasons[finalExitReason] : "?");
        }
        controller->getSettings().setHistoryIndex(controller->getSettings().getHistoryIndex() + 1);
        // Saved at once (2026-10-19, review 3.1): left to the 5 s flush, a power-off right after the
        // shot kept the old number, and the next shot overwrote this one (and took its notes).
        controller->getSettings().save(true);
        // the kept shot's size off the web plugin's free figure first (#177: it was never counted
        // until the next storage walk, so the cleanup below saw more free space than there was)
        if (!controller->isSDCard()) {
            extern void webStorageTaken(size_t bytes);
            webStorageTaken(shotBytes);
        }
        cleanupHistory();

        // Always create a complete index entry via upsert.
        // If an early entry exists, it gets overwritten with final data.
        // If no early entry exists, a new one is appended.
        ShotIndexEntry indexEntry{};
        indexEntry.id = currentId.toInt();
        indexEntry.timestamp = header.startEpoch;
        indexEntry.duration = header.durationMs;
        indexEntry.volume = header.finalWeight;
        indexEntry.rating = 0;
        indexEntry.flags = SHOT_FLAG_COMPLETED;
        strncpy(indexEntry.profileId, header.profileId, sizeof(indexEntry.profileId) - 1);
        indexEntry.profileId[sizeof(indexEntry.profileId) - 1] = '\0';
        strncpy(indexEntry.profileName, header.profileName, sizeof(indexEntry.profileName) - 1);
        indexEntry.profileName[sizeof(indexEntry.profileName) - 1] = '\0';
        indexEntry.avgTemp = tempSampleCount ? static_cast<uint16_t>(tempSumScaled / tempSampleCount) : 0;
        indexEntry.maxPressure = maxPressureScaled;
        indexEntry.avgFlow = positiveFlowCount ? static_cast<uint16_t>(flowSumScaled / positiveFlowCount) : 0;

        if (!appendToIndex(indexEntry)) {
            ESP_LOGE("ShotHistoryPlugin", "CRITICAL: Failed to add completed shot %u to index", indexEntry.id);
        }

        // Notify clients the shot is actually persisted. The brew process's
        // isActive/isFinished state (used elsewhere for UI) can go inactive
        // well before extended recording (BLE scale weight settling, see
        // endRecording()) finishes writing this entry, so the dashboard
        // listens for this event instead of inferring timing from that state.
        if (pluginManager) {
            Event savedEvent;
            savedEvent.id = "evt:history-shot-saved";
            savedEvent.setInt("id", indexEntry.id);
            pluginManager->trigger(savedEvent);
        }
    }
}

void ShotHistoryPlugin::startRecording(bool manual) {
    std::lock_guard<std::recursive_mutex> shotGuard(shotMutex);
    bool startedVolumetric = false;
    double brewDelay = 0.0;
    {
        // Deref under the process lock — other tasks delete the process at any time (GM-147).
        std::lock_guard<std::recursive_mutex> guard(controller->getProcessLock());
        Process *process = controller->getProcess();
        if (!manual && process != nullptr && process->getType() == MODE_BREW) {
            BrewProcess *brewProcess = static_cast<BrewProcess *>(process);
            if (brewProcess->isUtility()) {
                return;
            }
            // Capture initial volumetric mode state (brew by weight vs brew by time)
            startedVolumetric = brewProcess->target == ProcessTarget::VOLUMETRIC;
            // Capture the brew delay the shot runs with (fixed at process construction)
            brewDelay = brewProcess->brewDelay;
        } else if (manual && process != nullptr && process->getType() == MODE_MANUAL) {
            brewDelay = static_cast<ManualProcess *>(process)->getBrewDelay();
        }
    }
    // A new shot started while the last one was still recording its drips: clear()
    // ended the drip recording, but the recorder may not have closed the file yet
    // (it runs every 250 ms). Close and keep it now, or this shot would be written
    // into it and the last one lost.
    if (isFileOpen) {
        recording = false;
        extendedRecording = false;
        finishShot();
    }
    // Set for every shot, so one never inherits the previous shot's values.
    manualShot = manual;
    shotStartedVolumetric = startedVolumetric;
    currentBrewDelay = brewDelay;
    shotPumpMs = 0;
    currentId = padId(String(controller->getSettings().getHistoryIndex()));
    shotStart = millis();
    lastWeightChangeTime = 0;
    extendedRecordingStart = 0;
    currentBluetoothWeight = 0.0f;
    lastStableWeight = 0.0f;
    currentEstimatedWeight = 0.0f;
    currentBluetoothFlow = 0.0f;
    lastBluetoothWeight = 0.0f;
    currentProfileName = manual ? String("Manual") : controller->getProfileManager()->getSelectedProfile().label;
    recording = true;
    extendedRecording = false;
    indexEntryCreated = false; // Reset flag for new shot
    sampleCount = 0;
    ioBufferPos = 0;
    tempSumScaled = 0;
    tempSampleCount = 0;
    maxPressureScaled = 0;
    flowSumScaled = 0;
    positiveFlowCount = 0;

    // Reset phase tracking for new shot
    lastRecordedPhase = 0xFF;                                      // Invalid value to detect first phase
    finalExitReason = static_cast<uint8_t>(PhaseExitReason::NONE); // Reset shot-end reason
}

unsigned long ShotHistoryPlugin::getTime() {
    time_t now;
    time(&now);
    return now;
}

void ShotHistoryPlugin::endRecording() {
    std::lock_guard<std::recursive_mutex> shotGuard(shotMutex);
    // Capture how the shot ended: if the process ran to completion, reuse the last phase's exit reason;
    // if it was still running when stopped, the user aborted it. getLastProcess() is the just-ended brew
    // process here (deactivate() moves currentProcess -> lastProcess before firing controller:brew:end).
    // Only for a shot being recorded: a flush ending during the drip recording must not overwrite it.
    if (controller != nullptr && recording) {
        // Deref under the process lock — other tasks delete the process at any time (GM-147).
        std::lock_guard<std::recursive_mutex> guard(controller->getProcessLock());
        Process *last = controller->getLastProcess();
        if (last != nullptr && last->getType() == MODE_BREW) {
            auto *brewProcess = static_cast<BrewProcess *>(last);
            PhaseExitReason reason =
                brewProcess->processPhase == ProcessPhase::FINISHED ? brewProcess->lastExitReason : PhaseExitReason::ABORTED;
            finalExitReason = static_cast<uint8_t>(reason);
        } else if (last != nullptr && last->getType() == MODE_MANUAL) {
            finalExitReason = static_cast<uint8_t>(static_cast<ManualProcess *>(last)->getExitReason());
        }
    }

    if (recording) {
        shotPumpMs = millis() - shotStart;
    }

    if (recording && controller && controller->isVolumetricAvailable() && currentBluetoothWeight > 0) {
        // Start extended recording for any shot with active weight data
        extendedRecording = true;
        extendedRecordingStart = millis();
        lastStableWeight = currentBluetoothWeight;
        lastWeightChangeTime = 0;
    }

    // Notify clients immediately, without waiting for the history file write
    // (which can lag behind by the extended-recording window above). Pressure
    // and flow are already final at this point: the pump is off, so any
    // further samples recorded during extended recording have cp/fl at or
    // near zero and cannot change the running max/average.
    if (pluginManager) {
        Event statsEvent;
        statsEvent.id = "evt:shot-finished-stats";
        statsEvent.setFloat("maxPressure", maxPressureScaled > 0 ? maxPressureScaled / PRESSURE_SCALE : 0.0f);
        statsEvent.setFloat("avgFlow",
                            positiveFlowCount > 0 ? (flowSumScaled / static_cast<float>(positiveFlowCount)) / FLOW_SCALE : 0.0f);
        pluginManager->trigger(statsEvent);
    }

    recording = false;
}

void ShotHistoryPlugin::endExtendedRecording() {
    std::lock_guard<std::recursive_mutex> shotGuard(shotMutex);
    if (extendedRecording) {
        extendedRecording = false;
    }
}

void ShotHistoryPlugin::recordPhaseTransition(uint8_t phaseNumber, uint16_t sampleIndex, uint8_t reason) {
    // Only record if we have space and a valid header
    if (header.phaseTransitionCount >= 12 || !isFileOpen) {
        return;
    }

    // Get current profile to extract phase name
    Profile profile = controller->getProfileManager()->getSelectedProfile();
    PhaseTransition &transition = header.phaseTransitions[header.phaseTransitionCount];

    transition.sampleIndex = sampleIndex;
    transition.phaseNumber = phaseNumber;
    transition.transitionReason = reason; // PhaseExitReason for why the previous phase ended

    // Get phase name from profile
    if (manualShot) {
        strncpy(transition.phaseName, "Manual", sizeof(transition.phaseName) - 1);
        transition.phaseName[sizeof(transition.phaseName) - 1] = '\0';
    } else if (phaseNumber < profile.phases.size()) {
        strncpy(transition.phaseName, profile.phases[phaseNumber].name.c_str(), sizeof(transition.phaseName) - 1);
        transition.phaseName[sizeof(transition.phaseName) - 1] = '\0';
    } else {
        // Fallback to generic name
        snprintf(transition.phaseName, sizeof(transition.phaseName), "Phase %d", phaseNumber + 1);
    }

    header.phaseTransitionCount++;

    ESP_LOGD("ShotHistoryPlugin", "Recorded phase transition to phase %d (%s) at sample %d", phaseNumber, transition.phaseName,
             sampleIndex);
}

uint16_t ShotHistoryPlugin::getSystemInfo() {
    uint16_t systemInfo = 0;

    // Bit 0: Shot started in volumetric mode
    if (shotStartedVolumetric) {
        systemInfo |= SYSTEM_INFO_SHOT_STARTED_VOLUMETRIC;
    }

    // Bit 1: Currently in volumetric mode (check current process if active)
    if (controller != nullptr) {
        // Deref under the process lock — other tasks delete the process at any time (GM-147).
        std::lock_guard<std::recursive_mutex> guard(controller->getProcessLock());
        Process *process = controller->getProcess();
        if (process != nullptr && process->getType() == MODE_BREW) {
            auto *brewProcess = static_cast<BrewProcess *>(process);
            bool currentlyVolumetric = brewProcess->target == ProcessTarget::VOLUMETRIC &&
                                       brewProcess->currentPhase.countsWeight() && controller->isVolumetricAvailable(); // #223
            if (currentlyVolumetric) {
                systemInfo |= SYSTEM_INFO_CURRENTLY_VOLUMETRIC;
            }
        }
    }

    // Bit 2: Bluetooth scale connected
    if (controller != nullptr && controller->isBluetoothScaleHealthy()) {
        systemInfo |= SYSTEM_INFO_BLUETOOTH_SCALE_CONNECTED;
    }

    // Bit 3: Volumetric available
    if (controller != nullptr && controller->isVolumetricAvailable()) {
        systemInfo |= SYSTEM_INFO_VOLUMETRIC_AVAILABLE;
    }

    // Bit 4: Extended recording active
    if (extendedRecording) {
        systemInfo |= SYSTEM_INFO_EXTENDED_RECORDING;
    }

    return systemInfo;
}

// The oldest shots go when the storage is nearly full, and beyond the history setting
// (Settings > Shot history: the last 50 or 100 shots, or all).
void ShotHistoryPlugin::cleanupHistory() {
    // Counting free space walks the whole storage (seconds with many themes/videos), and this
    // runs under the history lock after every shot, so the next Start waited on it (audit
    // S8-M4). Use the web plugin's count (tracked between counts) and track what is removed;
    // walk only when there is no count yet or on an SD card.
    extern size_t webStorageFreeCached();
    extern void webStorageFreed(size_t bytes);
    size_t freeSpace = controller->isSDCard() ? 0 : webStorageFreeCached();
    if (freeSpace == 0) {
        freeSpace = getFreeSpace();
    }
    const size_t freeBefore = freeSpace;
    const int limit = controller->getSettings().getShotHistoryLimit();
    if (freeSpace > MIN_FREE_SPACE_BYTES && limit <= 0) {
        return; // Enough space, nothing to do
    }

    // Collect and sort .slog files to find the oldest
    File directory = fs->open("/h");
    std::vector<String> slogFiles;
    String filename = directory.getNextFileName();
    while (filename != "") {
        if (filename.endsWith(".slog")) {
            slogFiles.push_back(filename);
        }
        filename = directory.getNextFileName();
    }
    directory.close();

    if (slogFiles.empty()) {
        return;
    }

    sort(slogFiles.begin(), slogFiles.end(), [](const String &a, const String &b) { return a < b; });

    // Remove oldest files one at a time until there is enough free space and no more than the limit
    size_t removed = 0;
    const auto tooMany = [&](size_t i) { return limit > 0 && slogFiles.size() - i > (size_t)limit; };
    for (size_t i = 0; i < slogFiles.size() && (freeSpace <= MIN_FREE_SPACE_BYTES || tooMany(i)); i++) {
        String fname = slogFiles[i];
        // what the file took, as it was taken at save (whole blocks: REVIEW_980.md #6)
        freeSpace += webStoredBytes(fileSizeOf(fs, fname));
        int start = fname.lastIndexOf('/') + 1;
        int end = fname.lastIndexOf('.');
        uint32_t shotId = 0;
        if (end > start) {
            shotId = fname.substring(start, end).toInt();
            markIndexDeleted(shotId);
        }

        // Remove .slog and associated .json notes file. Notes are saved unpadded
        // (/h/7.json, see saveNotes()); the padded name is removed too, for old files.
        fs->remove(fname);
        String notesPath = fname.substring(0, fname.lastIndexOf('.')) + ".json";
        freeSpace += webStoredBytes(fileSizeOf(fs, notesPath)); // its notes too (#5)
        fs->remove(notesPath);
        if (shotId > 0) {
            const String unpadded = "/h/" + String(shotId) + ".json";
            freeSpace += webStoredBytes(fileSizeOf(fs, unpadded));
            fs->remove(unpadded);
        }
        removed++;
    }

    if (removed > 0) {
        ESP_LOGI("ShotHistoryPlugin", "Cleaned up %u old shots (free space about %u bytes)", removed, freeSpace);
        if (!controller->isSDCard())
            webStorageFreed(freeSpace - freeBefore); // the pages' meter, without a recount
    }
}

size_t ShotHistoryPlugin::getFreeSpace() {
    if (controller->isSDCard()) {
        uint64_t total = SD_MMC.totalBytes();
        uint64_t used = SD_MMC.usedBytes();
        uint64_t free = total > used ? (total - used) : 0;
        // Cap to size_t max for consistency
        return free > SIZE_MAX ? SIZE_MAX : static_cast<size_t>(free);
    }
    size_t total = LittleFS.totalBytes();
    size_t used = LittleFS.usedBytes();
    return total > used ? (total - used) : 0;
}

void ShotHistoryPlugin::handleRequest(JsonDocument &request, JsonDocument &response) {
    std::lock_guard<std::recursive_mutex> shotGuard(shotMutex);
    String type = request["tp"].as<String>();
    response["tp"] = String("res:") + type.substring(4);
    response["rid"] = request["rid"].as<String>();

    if (type == "req:history:delete") {
        auto id = request["id"].as<String>();
        String paddedId = id;
        while (paddedId.length() < 6) {
            paddedId = "0" + paddedId;
        }
        // its files off the free figure (REVIEW_980.md #5): they were counted when saved
        const String names[] = {"/h/" + paddedId + ".slog", "/h/" + paddedId + ".json",
                                "/h/" + String(id.toInt()) + ".json"}; // notes are saved unpadded (saveNotes())
        for (const String &name : names) {
            const size_t had = controller->isSDCard() ? 0 : fileSizeOf(fs, name);
            if (fs->remove(name) && had)
                webStorageFileChanged(had, 0);
        }

        // Mark as deleted in index
        markIndexDeleted(id.toInt());

        response["msg"] = "Ok";
    } else if (type == "req:history:notes:get") {
        auto id = request["id"].as<String>();
        JsonDocument notes(&psramAllocator);
        loadNotes(id, notes);
        response["notes"] = notes;
    } else if (type == "req:history:notes:save") {
        auto id = request["id"].as<String>();
        JsonDocument notes; // explicit document: variant->const JsonDocument& is ambiguous on clang
        notes.set(request["notes"]);
        saveNotes(id, notes);

        // Update rating and volume in index
        uint8_t rating = notes["rating"].as<uint8_t>();

        // Check if user provided a doseOut value to override volume
        uint16_t volume = 0;
        if (notes["doseOut"].is<String>() && !notes["doseOut"].as<String>().isEmpty()) {
            float doseOut = notes["doseOut"].as<String>().toFloat();
            if (doseOut > 0.0f) {
                volume = encodeUnsigned(doseOut, WEIGHT_SCALE, WEIGHT_MAX_VALUE);
            }
        }

        // Always use updateIndexMetadata - it handles both rating and optional volume
        updateIndexMetadata(id.toInt(), rating, volume);

        response["msg"] = "Ok";
    } else if (type == "req:history:delete-all") {
        // Shot History's "Delete all shots": every shot file and its notes, then an empty
        // index. Profiles live elsewhere (/p) and stay. Shot numbers keep counting up, so a
        // new shot never picks up an old number's leftovers.
        if (recording || extendedRecording || isFileOpen) {
            response["error"] = "A shot is being recorded";
        } else {
            std::vector<String> files;
            File dir = fs->open("/h");
            if (dir && dir.isDirectory()) {
                String name = dir.getNextFileName();
                while (name != "") {
                    if (name.endsWith(".slog") || name.endsWith(".json")) {
                        files.push_back(name);
                    }
                    name = dir.getNextFileName();
                }
            }
            if (dir) {
                dir.close();
            }
            const bool counted = !controller->isSDCard(); // the free figure (REVIEW_980.md #5)
            for (const String &f : files) {
                const size_t had = counted ? fileSizeOf(fs, f) : 0;
                if (fs->remove(f) && had)
                    webStorageFileChanged(had, 0);
            }
            const size_t hadIndex = counted ? fileSizeOf(fs, "/h/index.bin") : 0;
            if (fs->remove("/h/index.bin") && hadIndex)
                webStorageFileChanged(hadIndex, 0);
            ensureIndexExists();
            response["msg"] = "Ok";
            response["deleted"] = static_cast<int>(files.size());
        }
    } else if (type == "req:history:rename") {
        // "Save as profile": the shot takes the new profile's name and id.
        if (renameShot(request["id"].as<String>(), request["profileId"].as<String>(), request["profileName"].as<String>())) {
            response["msg"] = "Ok";
        } else {
            response["error"] = "Rename failed";
        }
    } else if (type == "req:history:rebuild") {
        // Rebuild is now handled asynchronously by WebUIPlugin
        // This path shouldn't be reached, but handle it just in case
        response["msg"] = "Use async rebuild";
    }
}

void ShotHistoryPlugin::saveNotes(const String &id, const JsonDocument &notes) {
    const String path = "/h/" + id + ".json";
    const size_t had = controller->isSDCard() ? 0 : fileSizeOf(fs, path);
    File file = fs->open(path, FILE_WRITE);
    if (file) {
        String notesStr;
        serializeJson(notes, notesStr);
        const size_t wrote = file.print(notesStr);
        file.close();
        if (!controller->isSDCard())
            webStorageFileChanged(had, wrote); // the free figure (REVIEW_980.md #5)
    }
}

void ShotHistoryPlugin::loadNotes(const String &id, JsonDocument &notes) {
    File file = fs->open("/h/" + id + ".json", "r");
    if (file) {
        String notesStr = file.readString();
        file.close();
        deserializeJson(notes, notesStr);
    }
}

void ShotHistoryPlugin::loopTask(void *arg) {
    auto *plugin = static_cast<ShotHistoryPlugin *>(arg);
    // A fixed 250 ms schedule (2026-10-21, build 962, review 3.3): waiting 250 ms AFTER each
    // record() made every sample late by record()'s work time, so the charts (sample count x 250 ms)
    // ran 2-15% short of the real shot (6.4% average over 15 shots). Same idea as upstream
    // GaggiMate #879, without its rebase: our v5 files have no per-sample time, so after a late
    // pass the missed samples are taken at once and the count still matches the real time
    // (SHOT_RHYTHM_962_PLAN.md).
    TickType_t lastWake = xTaskGetTickCount();
    while (true) {
        plugin->record();
        // Use canonical interval from shot log format to avoid divergence.
        vTaskDelayUntil(&lastWake, pdMS_TO_TICKS(SHOT_LOG_SAMPLE_INTERVAL_MS));
    }
}

void ShotHistoryPlugin::flushBuffer() {
    if (isFileOpen && ioBufferPos > 0) {
        currentFile.write(ioBuffer, ioBufferPos);
        ioBufferPos = 0;
    }
}

// Index management methods
bool ShotHistoryPlugin::ensureIndexExists() {
    if (fs->exists("/h/index.bin")) {
        // Validate existing index header
        File indexFile = fs->open("/h/index.bin", "r");
        if (indexFile) {
            ShotIndexHeader hdr{};
            bool valid =
                (indexFile.read(reinterpret_cast<uint8_t *>(&hdr), sizeof(hdr)) == sizeof(hdr) && hdr.magic == SHOT_INDEX_MAGIC);
            indexFile.close();
            if (valid) {
                return true;
            }
            ESP_LOGW("ShotHistoryPlugin", "Corrupt index file detected (bad magic), recreating");
            fs->remove("/h/index.bin");
        }
    }

    // Create new empty index
    File indexFile = fs->open("/h/index.bin", FILE_WRITE);
    if (!indexFile) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to create index file");
        return false;
    }

    ShotIndexHeader header{};
    header.magic = SHOT_INDEX_MAGIC;
    header.version = SHOT_INDEX_VERSION;
    header.entrySize = SHOT_INDEX_ENTRY_SIZE;
    header.entryCount = 0;
    header.nextId = controller->getSettings().getHistoryIndex();

    indexFile.write(reinterpret_cast<const uint8_t *>(&header), sizeof(header));
    indexFile.close();

    ESP_LOGI("ShotHistoryPlugin", "Created new index file");
    return true;
}

bool ShotHistoryPlugin::appendToIndex(const ShotIndexEntry &entry) {
    if (!ensureIndexExists()) {
        return false;
    }

    File indexFile = fs->open("/h/index.bin", "r+");
    if (!indexFile) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to open index file for append");
        return false;
    }

    ShotIndexHeader header{};
    if (!readIndexHeader(indexFile, header)) {
        indexFile.close();
        return false;
    }

    // Check for existing entry with same ID - update in place (upsert)
    int existingPos = findEntryPosition(indexFile, header, entry.id);
    if (existingPos >= 0) {
        if (writeEntryAtPosition(indexFile, existingPos, entry)) {
            ESP_LOGD("ShotHistoryPlugin", "Updated existing index entry for shot %u", entry.id);
            indexFile.close();
            return true;
        }
        ESP_LOGE("ShotHistoryPlugin", "Failed to update existing index entry for shot %u", entry.id);
        indexFile.close();
        return false;
    }

    // Append entry
    const size_t indexBefore = indexFile.size(); // for the free figure (REVIEW_980.md #5)
    indexFile.seek(0, SeekEnd);
    size_t written = indexFile.write(reinterpret_cast<const uint8_t *>(&entry), sizeof(entry));
    if (written != sizeof(entry)) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to write index entry for shot %u", entry.id);
        indexFile.close();
        return false;
    }

    // Update header
    header.entryCount++;
    header.nextId = entry.id + 1;
    indexFile.seek(0, SeekSet);
    indexFile.write(reinterpret_cast<const uint8_t *>(&header), sizeof(header));

    indexFile.close();
    if (!controller->isSDCard())
        webStorageFileChanged(indexBefore, indexBefore + sizeof(entry));
    ESP_LOGD("ShotHistoryPlugin", "Appended shot %u to index", entry.id);
    return true;
}

void ShotHistoryPlugin::updateIndexMetadata(uint32_t shotId, uint8_t rating, uint16_t volume) {
    File indexFile = fs->open("/h/index.bin", "r+");
    if (!indexFile) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to open index file for metadata update");
        return;
    }

    ShotIndexHeader header{};
    if (!readIndexHeader(indexFile, header)) {
        indexFile.close();
        return;
    }

    int entryPos = findEntryPosition(indexFile, header, shotId);
    if (entryPos >= 0) {
        ShotIndexEntry entry{};
        if (readEntryAtPosition(indexFile, entryPos, entry)) {
            entry.rating = rating;
            if (volume > 0) {
                entry.volume = volume;
            }
            if (rating > 0) {
                entry.flags |= SHOT_FLAG_HAS_NOTES;
            }

            if (writeEntryAtPosition(indexFile, entryPos, entry)) {
                ESP_LOGD("ShotHistoryPlugin", "Updated metadata for shot %u: rating=%u, volume=%u", shotId, rating, volume);
            }
        }
    } else {
        ESP_LOGW("ShotHistoryPlugin", "Shot %u not found in index for metadata update", shotId);
    }

    indexFile.close();
}

bool ShotHistoryPlugin::renameShot(const String &id, const String &profileId, const String &profileName) {
    String paddedId = padId(id);
    if (profileName.isEmpty() || (isFileOpen && paddedId == currentId)) {
        return false; // nothing to name it, or the shot is still being written
    }
    char newId[sizeof(ShotLogHeader::profileId)] = {};
    char newName[sizeof(ShotLogHeader::profileName)] = {};
    strncpy(newId, profileId.c_str(), sizeof(newId) - 1);
    strncpy(newName, profileName.c_str(), sizeof(newName) - 1);

    // The shot file's header, so a history rebuild keeps the name.
    File shotFile = fs->open("/h/" + paddedId + ".slog", "r+");
    if (!shotFile) {
        return false;
    }
    shotFile.seek(offsetof(ShotLogHeader, profileId), SeekSet);
    shotFile.write(reinterpret_cast<const uint8_t *>(newId), sizeof(newId));
    shotFile.seek(offsetof(ShotLogHeader, profileName), SeekSet);
    shotFile.write(reinterpret_cast<const uint8_t *>(newName), sizeof(newName));
    shotFile.close();

    // The index entry, which the history list reads.
    File indexFile = fs->open("/h/index.bin", "r+");
    if (!indexFile) {
        return false;
    }
    ShotIndexHeader indexHeader{};
    bool ok = false;
    if (readIndexHeader(indexFile, indexHeader)) {
        int entryPos = findEntryPosition(indexFile, indexHeader, id.toInt());
        ShotIndexEntry entry{};
        if (entryPos >= 0 && readEntryAtPosition(indexFile, entryPos, entry)) {
            memcpy(entry.profileId, newId, sizeof(entry.profileId));
            memcpy(entry.profileName, newName, sizeof(entry.profileName));
            ok = writeEntryAtPosition(indexFile, entryPos, entry);
        }
    }
    indexFile.close();
    return ok;
}

void ShotHistoryPlugin::markIndexDeleted(uint32_t shotId) {
    File indexFile = fs->open("/h/index.bin", "r+");
    if (!indexFile) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to open index file for deletion marking");
        return;
    }

    ShotIndexHeader header{};
    if (!readIndexHeader(indexFile, header)) {
        indexFile.close();
        return;
    }

    // Find ALL entries with this shot ID and mark them as deleted
    uint32_t duplicatesFound = 0;

    for (uint32_t i = 0; i < header.entryCount; i++) {
        size_t entryPos = sizeof(ShotIndexHeader) + i * sizeof(ShotIndexEntry);
        ShotIndexEntry entry{};
        if (readEntryAtPosition(indexFile, entryPos, entry)) {
            if (entry.id == shotId) {
                duplicatesFound++;

                // Mark this entry as deleted
                entry.flags |= SHOT_FLAG_DELETED;

                if (writeEntryAtPosition(indexFile, entryPos, entry)) {
                    ESP_LOGD("ShotHistoryPlugin", "Marked shot %u as deleted in index (duplicate #%u)", shotId, duplicatesFound);
                }
            }
        }
    }

    if (duplicatesFound == 0) {
        ESP_LOGW("ShotHistoryPlugin", "Shot %u not found in index for deletion marking", shotId);
    } else if (duplicatesFound > 1) {
        ESP_LOGW("ShotHistoryPlugin", "Found and marked %u duplicate entries for shot %u as deleted", duplicatesFound, shotId);
    }

    indexFile.close();
}

size_t ShotHistoryPlugin::readRecentEntries(ShotIndexEntry *outEntries, size_t maxCount) {
    File indexFile = fs->open("/h/index.bin", "r");
    if (!indexFile) {
        return 0;
    }

    ShotIndexHeader header{};
    if (!readIndexHeader(indexFile, header)) {
        indexFile.close();
        return 0;
    }

    // Entries are appended in id order, so walking backwards yields newest first.
    size_t found = 0;
    for (uint32_t i = header.entryCount; i > 0 && found < maxCount; i--) {
        size_t entryPos = sizeof(ShotIndexHeader) + (i - 1) * sizeof(ShotIndexEntry);
        ShotIndexEntry entry{};
        if (!readEntryAtPosition(indexFile, entryPos, entry)) {
            break;
        }
        if (entry.flags & SHOT_FLAG_DELETED) {
            continue;
        }
        outEntries[found++] = entry;
    }

    indexFile.close();
    return found;
}

void ShotHistoryPlugin::startAsyncRebuild() {
    if (!rebuildInProgress) {
        rebuildInProgress = true; // Set immediately to prevent multiple rebuilds
        ESP_LOGI("ShotHistoryPlugin", "Starting immediate async rebuild task");

        // Create a dedicated task for rebuild instead of using the existing loop
        xTaskCreatePinnedToCore(
            [](void *param) {
                auto *plugin = static_cast<ShotHistoryPlugin *>(param);
                ESP_LOGI("ShotHistoryPlugin", "Rebuild task started");
                plugin->rebuildIndex();
                plugin->rebuildInProgress = false;
                ESP_LOGI("ShotHistoryPlugin", "Rebuild task completed");
                vTaskDelete(NULL); // Delete this task when done
            },
            "ShotHistoryRebuild",
            configMINIMAL_STACK_SIZE * 8, // Larger stack for file operations
            this,
            2, // Higher priority than normal
            NULL, 0);
    } else {
        ESP_LOGW("ShotHistoryPlugin", "Rebuild already in progress, ignoring request");
    }
}

void ShotHistoryPlugin::rebuildIndex() {
    ESP_LOGI("ShotHistoryPlugin", "Starting index rebuild...");

    // Send scanning event
    if (pluginManager) {
        Event startEvent;
        startEvent.id = "evt:history-rebuild-progress";
        startEvent.setInt("total", 0);
        startEvent.setInt("current", 0);
        startEvent.setString("status", "scanning");
        pluginManager->trigger(startEvent);
    }

    // Delete existing index (its size off the free figure: REVIEW_980.md H2, the appends below are counted)
    {
        const size_t had = controller->isSDCard() ? 0 : fileSizeOf(fs, "/h/index.bin");
        if (fs->remove("/h/index.bin") && had)
            webStorageFileChanged(had, 0);
    }

    // Create new empty index
    if (!ensureIndexExists()) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to create index during rebuild");
        // Emit error event
        if (pluginManager) {
            Event errorEvent;
            errorEvent.id = "evt:history-rebuild-progress";
            errorEvent.setInt("total", 0);
            errorEvent.setInt("current", 0);
            errorEvent.setString("status", "error");
            pluginManager->trigger(errorEvent);
        }
        return;
    }

    File directory = fs->open("/h");
    if (!directory || !directory.isDirectory()) {
        ESP_LOGW("ShotHistoryPlugin", "No history directory found");
        if (directory)
            directory.close();
        // Emit completion event even if no directory exists
        if (pluginManager) {
            Event completedEvent;
            completedEvent.id = "evt:history-rebuild-progress";
            completedEvent.setInt("total", 0);
            completedEvent.setInt("current", 0);
            completedEvent.setString("status", "completed");
            pluginManager->trigger(completedEvent);
        }
        return;
    }

    // Collect all .slog files
    std::vector<String> slogFiles;
    File file = directory.openNextFile();
    while (file) {
        String fname = String(file.name());
        if (fname.endsWith(".slog")) {
            slogFiles.push_back(fname);
        }
        file.close();
        file = directory.openNextFile();
    }
    directory.close();

    // Sort files to maintain order
    std::sort(slogFiles.begin(), slogFiles.end());

    ESP_LOGI("ShotHistoryPlugin", "Rebuilding index from %d shot files", slogFiles.size());

    // Emit start event with total file count
    if (pluginManager) {
        Event startEvent;
        startEvent.id = "evt:history-rebuild-progress";
        startEvent.setInt("total", (int)slogFiles.size());
        startEvent.setInt("current", 0);
        startEvent.setString("status", "started");
        pluginManager->trigger(startEvent);
    }

    int currentIndex = 0;
    uint32_t maxId = controller->getSettings().getHistoryIndex();
    for (const String &fileName : slogFiles) {
        currentIndex++;
        File shotFile = fs->open("/h/" + fileName, "r");
        if (!shotFile) {
            continue;
        }

        // Read shot header
        ShotLogHeader shotHeader{};
        if (shotFile.read(reinterpret_cast<uint8_t *>(&shotHeader), sizeof(shotHeader)) != sizeof(shotHeader) ||
            shotHeader.magic != SHOT_LOG_MAGIC) {
            shotFile.close();
            continue;
        }

        // Extract shot ID from filename
        int start = fileName.lastIndexOf('/') + 1;
        int end = fileName.lastIndexOf('.');
        uint32_t shotId = fileName.substring(start, end).toInt();
        if (shotId >= maxId) {
            maxId = shotId + 1; // the counter is the next number: one past the newest shot (REVIEW_980.md H1)
        }

        // Create index entry
        ShotIndexEntry entry{};
        entry.id = shotId;
        entry.timestamp = shotHeader.startEpoch;
        entry.duration = shotHeader.durationMs;
        entry.volume = shotHeader.finalWeight;
        entry.rating = 0; // Will be updated if notes exist
        entry.flags = SHOT_FLAG_COMPLETED;
        strncpy(entry.profileId, shotHeader.profileId, sizeof(entry.profileId) - 1);
        entry.profileId[sizeof(entry.profileId) - 1] = '\0';
        strncpy(entry.profileName, shotHeader.profileName, sizeof(entry.profileName) - 1);
        entry.profileName[sizeof(entry.profileName) - 1] = '\0';

        // Check for incomplete shots
        if (shotHeader.sampleCount == 0) {
            entry.flags &= ~SHOT_FLAG_COMPLETED;
        }

        // Recompute the per-shot aggregates from the sample records (same math
        // as the running sums in record()).
        {
            uint32_t tempSum = 0, tempCount = 0, flowSum = 0, flowCount = 0;
            uint16_t maxPressure = 0;
            ShotLogSample sample{};
            shotFile.seek(shotHeader.headerSize, SeekSet);
            for (uint32_t s = 0; s < shotHeader.sampleCount; s++) {
                if (shotFile.read(reinterpret_cast<uint8_t *>(&sample), sizeof(sample)) != sizeof(sample)) {
                    break;
                }
                tempSum += sample.ct;
                tempCount++;
                if (sample.cp > maxPressure) {
                    maxPressure = sample.cp;
                }
                if (sample.fl > 0) {
                    flowSum += sample.fl;
                    flowCount++;
                }
            }
            entry.avgTemp = tempCount ? static_cast<uint16_t>(tempSum / tempCount) : 0;
            entry.maxPressure = maxPressure;
            entry.avgFlow = flowCount ? static_cast<uint16_t>(flowSum / flowCount) : 0;
        }

        // Check for notes and extract rating and volume override
        String notesPath = "/h/" + String(shotId, 10) + ".json";
        if (fs->exists(notesPath)) {
            entry.flags |= SHOT_FLAG_HAS_NOTES;

            File notesFile = fs->open(notesPath, "r");
            if (notesFile) {
                String notesStr = notesFile.readString();
                notesFile.close();

                JsonDocument notesDoc(&psramAllocator);
                if (deserializeJson(notesDoc, notesStr) == DeserializationError::Ok) {
                    entry.rating = notesDoc["rating"].as<uint8_t>();

                    // Check if user provided a doseOut value to override volume
                    if (notesDoc["doseOut"].is<String>() && !notesDoc["doseOut"].as<String>().isEmpty()) {
                        float doseOut = notesDoc["doseOut"].as<String>().toFloat();
                        if (doseOut > 0.0f) {
                            entry.volume = encodeUnsigned(doseOut, WEIGHT_SCALE, WEIGHT_MAX_VALUE);
                        }
                    }
                }
            }
        }

        shotFile.close();

        // Append to index
        appendToIndex(entry);

        // Emit progress update with adaptive frequency
        // Update every file for small rebuilds, every few files for larger ones
        int updateFrequency = slogFiles.size() <= 20 ? 1 : (slogFiles.size() <= 100 ? 3 : 5);
        if (pluginManager && (currentIndex % updateFrequency == 0 || currentIndex == slogFiles.size())) {
            Event progressEvent;
            progressEvent.id = "evt:history-rebuild-progress";
            progressEvent.setInt("total", (int)slogFiles.size());
            progressEvent.setInt("current", currentIndex);
            progressEvent.setString("status", "processing");
            pluginManager->trigger(progressEvent);
            ESP_LOGI("ShotHistoryPlugin", "Rebuild progress: %d/%d", currentIndex, (int)slogFiles.size());

            // Small delay to allow UI updates and prevent overwhelming the system
            vTaskDelay(pdMS_TO_TICKS(10));
        }
    }

    if (maxId > controller->getSettings().getHistoryIndex()) {
        controller->getSettings().setHistoryIndex(maxId);
    }

    // Emit completion event
    if (pluginManager) {
        Event completionEvent;
        completionEvent.id = "evt:history-rebuild-progress";
        completionEvent.setInt("total", (int)slogFiles.size());
        completionEvent.setInt("current", (int)slogFiles.size());
        completionEvent.setString("status", "completed");
        pluginManager->trigger(completionEvent);
    }

    ESP_LOGI("ShotHistoryPlugin", "Index rebuild completed");
}

// Index helper functions
bool ShotHistoryPlugin::readIndexHeader(File &indexFile, ShotIndexHeader &header) {
    if (indexFile.read(reinterpret_cast<uint8_t *>(&header), sizeof(header)) != sizeof(header)) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to read index header");
        return false;
    }
    if (header.magic != SHOT_INDEX_MAGIC) {
        ESP_LOGE("ShotHistoryPlugin", "Invalid index magic: 0x%08X", header.magic);
        return false;
    }
    return true;
}

int ShotHistoryPlugin::findEntryPosition(File &indexFile, const ShotIndexHeader &header, uint32_t shotId) {
    for (uint32_t i = 0; i < header.entryCount; i++) {
        size_t entryPos = sizeof(ShotIndexHeader) + i * sizeof(ShotIndexEntry);
        indexFile.seek(entryPos, SeekSet);

        ShotIndexEntry entry{};
        if (!readEntryAtPosition(indexFile, entryPos, entry)) {
            ESP_LOGW("ShotHistoryPlugin", "Failed to read entry at position %u", i);
            break;
        }

        if (entry.id == shotId) {
            return entryPos;
        }
    }
    return -1;
}

bool ShotHistoryPlugin::readEntryAtPosition(File &indexFile, size_t position, ShotIndexEntry &entry) {
    indexFile.seek(position, SeekSet);
    if (indexFile.read(reinterpret_cast<uint8_t *>(&entry), sizeof(entry)) != sizeof(entry)) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to read entry at position %zu", position);
        return false;
    }
    return true;
}

bool ShotHistoryPlugin::writeEntryAtPosition(File &indexFile, size_t position, const ShotIndexEntry &entry) {
    indexFile.seek(position, SeekSet);
    if (indexFile.write(reinterpret_cast<const uint8_t *>(&entry), sizeof(entry)) != sizeof(entry)) {
        ESP_LOGE("ShotHistoryPlugin", "Failed to write entry at position %zu", position);
        return false;
    }
    return true;
}

// A shot cut off by a restart (power, crash, flashing) keeps its early index entry but its file
// was never closed. At startup nothing is recording, so each unfinished entry is settled: with no
// samples it can't be opened and is removed (its number is reused by the next shot); with samples
// it is kept as a finished shot of the length it got to, and the shot number moves past it, or the
// next shot would reuse the number and wipe it (and inherit its notes).
void ShotHistoryPlugin::removeInterruptedShots() {
    File indexFile = fs->open("/h/index.bin", "r");
    if (!indexFile) {
        return;
    }
    std::vector<uint32_t> broken;
    ShotIndexHeader indexHeader{};
    if (readIndexHeader(indexFile, indexHeader)) {
        for (uint32_t i = 0; i < indexHeader.entryCount; i++) {
            ShotIndexEntry entry{};
            if (!readEntryAtPosition(indexFile, sizeof(ShotIndexHeader) + i * sizeof(ShotIndexEntry), entry)) {
                break;
            }
            if (!(entry.flags & (SHOT_FLAG_COMPLETED | SHOT_FLAG_DELETED))) {
                broken.push_back(entry.id);
            }
        }
    }
    indexFile.close();

    for (uint32_t id : broken) {
        String path = "/h/" + padId(String(id)) + ".slog";
        File shotFile = fs->open(path, "r");
        size_t size = shotFile ? shotFile.size() : 0;
        if (shotFile) {
            shotFile.close();
        }
        if (size <= SHOT_LOG_HEADER_SIZE) {
            fs->remove(path);
            fs->remove("/h/" + String(id) + ".json");
            markIndexDeleted(id);
            ESP_LOGI("ShotHistoryPlugin", "Removed interrupted shot %u (no samples)", id);
            continue;
        }
        File idx = fs->open("/h/index.bin", "r+");
        if (idx) {
            ShotIndexHeader h{};
            ShotIndexEntry entry{};
            int pos = readIndexHeader(idx, h) ? findEntryPosition(idx, h, id) : -1;
            if (pos >= 0 && readEntryAtPosition(idx, pos, entry)) {
                entry.flags |= SHOT_FLAG_COMPLETED;
                entry.duration = static_cast<uint32_t>((size - SHOT_LOG_HEADER_SIZE) / SHOT_LOG_SAMPLE_SIZE) *
                                 SHOT_LOG_SAMPLE_INTERVAL_MS;
                writeEntryAtPosition(idx, pos, entry);
            }
            idx.close();
        }
        if (static_cast<int>(id) >= controller->getSettings().getHistoryIndex()) {
            controller->getSettings().setHistoryIndex(static_cast<int>(id) + 1);
        }
        ESP_LOGI("ShotHistoryPlugin", "Kept interrupted shot %u (%u bytes)", id, static_cast<unsigned>(size));
    }
}

bool ShotHistoryPlugin::createEarlyIndexEntry() {
    Profile profile;
    if (manualShot) {
        profile.id = "manual";
        profile.label = "Manual";
    } else {
        profile = controller->getProfileManager()->getSelectedProfile();
    }

    ShotIndexEntry indexEntry{};
    indexEntry.id = currentId.toInt();
    indexEntry.timestamp = header.startEpoch;
    indexEntry.duration = 0; // Will be overwritten on completion
    indexEntry.volume = 0;   // Will be overwritten on completion
    indexEntry.rating = 0;
    indexEntry.flags = 0; // No SHOT_FLAG_COMPLETED - indicates in-progress shot
    strncpy(indexEntry.profileId, profile.id.c_str(), sizeof(indexEntry.profileId) - 1);
    indexEntry.profileId[sizeof(indexEntry.profileId) - 1] = '\0';
    strncpy(indexEntry.profileName, profile.label.c_str(), sizeof(indexEntry.profileName) - 1);
    indexEntry.profileName[sizeof(indexEntry.profileName) - 1] = '\0';

    bool success = appendToIndex(indexEntry);
    if (success) {
        ESP_LOGD("ShotHistoryPlugin", "Created early index entry for shot %u", indexEntry.id);
    } else {
        ESP_LOGE("ShotHistoryPlugin", "Failed to create early index entry for shot %u", indexEntry.id);
    }
    return success;
}
