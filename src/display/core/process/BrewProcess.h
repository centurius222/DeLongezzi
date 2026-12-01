#ifndef BREWPROCESS_H
#define BREWPROCESS_H

#include <algorithm>
#include <cmath>
#include <display/core/constants.h>
#include <display/core/predictive.h>
#include <display/core/process/Process.h>
#include <display/models/profile.h>

class BrewProcess : public Process {
  public:
    Profile profile;
    ProcessTarget target;
    double brewDelay;
    // A flush (set only by Controller::onFlush), not a shot: the status says which (WebUIPlugin, process.k).
    // Not "a utility profile with no id": a profile file can have an empty id, and a utility profile run
    // from Brew is a shot.
    bool isFlush = false;
    unsigned int phaseIndex = 0;
    Phase currentPhase;
    ProcessPhase processPhase = ProcessPhase::RUNNING;
    unsigned long processStarted = 0;
    unsigned long currentPhaseStarted = 0;
    unsigned long previousPhaseFinished = 0;
    unsigned long finished = 0;
    bool stoppedEarly = false; // ended by hand before its end (end(), R2-3)
    PhaseExitReason lastExitReason = PhaseExitReason::NONE; // why the most recent phase ended (for shot history)
    double currentVolume = 0;                               // most recent volume pushed
    float currentFlow = 0.0f;
    float currentPressure = 0.0f;
    float waterPumped = 0.0f;
    VolumetricRateCalculator volumetricRateCalculator{PREDICTIVE_TIME};
    double baseline = 0.0; // scale reading the yield is counted from (updateVolume)
    bool haveBaseline = false;
    static constexpr unsigned long LATE_TARE_WINDOW_MS = 3000;

    explicit BrewProcess(Profile profile, ProcessTarget target, double brewDelay = 0.0)
        : profile(profile), target(target), brewDelay(brewDelay) {
        currentPhase = profile.phases.at(phaseIndex);
        processStarted = millis();
        currentPhaseStarted = millis();
        phaseStartPressure = currentPhase.transition.adaptive ? currentPressure : 0;
        phaseStartFlow = currentPhase.transition.adaptive ? currentFlow : 0;
        computeEffectiveTargetsForCurrentPhase();
    }

    void updateVolume(double volume) override { // called even after the Process is no longer active
        // Yield from the first reading, like Manual (audit S2-M3): the start tare is an
        // unacknowledged BLE write, so a late or lost tare left the last cup on the reading
        // and the weight stop ended the shot at once. A jump to about 0 in the first 3 s is
        // that late tare landing: count from there. Up as well as down (the owner, 2026-11-30): a
        // scale below zero at the start (cup emptied after its last tare) counted the tare's jump
        // up to 0 as coffee and stopped early by that much.
        if (!haveBaseline) {
            baseline = volume;
            haveBaseline = true;
        } else if (millis() - processStarted < LATE_TARE_WINDOW_MS && std::fabs(volume - baseline) > 2.0 && std::fabs(volume) < 1.5) {
            baseline = volume;
        }
        currentVolume = volume - baseline;
        lastVolumeAt = millis();
        if (processPhase != ProcessPhase::FINISHED) { // only store measurements while active
            volumetricRateCalculator.addMeasurement(currentVolume);
        }
    }

    void updatePressure(float pressure) { currentPressure = pressure; }

    void updateFlow(float flow) { currentFlow = flow; }

    unsigned long getTotalDuration() const { return profile.getTotalDuration() * 1000L; }

    unsigned long getPhaseDuration() const { return static_cast<long>(currentPhase.duration) * 1000L; }

    // Reason the current phase is done, or PhaseExitReason::NONE if it should keep running.
    PhaseExitReason currentPhaseExitReason() {
        if (millis() - currentPhaseStarted > BREW_SAFETY_DURATION_MS) {
            return PhaseExitReason::SAFETY;
        }
        double volume = currentVolume;
        if (volume > 0.0) {
            double currentRate = volumetricRateCalculator.getRate();
            double predictedAddedVolume = currentRate * brewDelay;
            predictedAddedVolume = std::clamp(predictedAddedVolume, 0.0, 8.0);
            volume = currentVolume + predictedAddedVolume;
        }
        float timeInPhase = static_cast<float>(millis() - currentPhaseStarted) / 1000.0f;
        // Scale gone mid-shot (no reading for 2 s): the weight stop is off for the rest of
        // the shot, so the step times apply again. A Standard profile ignores its step time
        // while the weight stop is armed, and used to pump to the 300 s safety limit.
        if (target == ProcessTarget::VOLUMETRIC && !scaleLost &&
            millis() - (lastVolumeAt != 0 ? lastVolumeAt : processStarted) > SCALE_LOST_MS) {
            scaleLost = true;
            ESP_LOGW("BrewProcess", "No scale reading for %lu ms", SCALE_LOST_MS);
        }
        // #223 (owner): by weight only: no scale, no shot; Time / Whichever-first phases go on by their times
        if (scaleLost && profile.needsScale()) {
            return PhaseExitReason::SCALE_LOST;
        }
        // #223 (owner, C7): by weight only and the weight doesn't rise 1 g in 15 s of pumping (no cup, a frozen reading)
        if (target == ProcessTarget::VOLUMETRIC && currentPhase.needsScale() && getPumpValue() > 0.0f) {
            if (riseAt == 0 || currentVolume >= riseMark + 1.0) {
                riseMark = currentVolume;
                riseAt = millis();
            } else if (millis() - riseAt > NO_RISE_MS) {
                return PhaseExitReason::NO_WEIGHT_RISE;
            }
        }
        return currentPhase.isFinished(target == ProcessTarget::VOLUMETRIC && !scaleLost, volume, timeInPhase, currentFlow,
                                       currentPressure, waterPumped);
    }

    bool isCurrentPhaseFinished() { return currentPhaseExitReason() != PhaseExitReason::NONE; }

    bool isUtility() const { return profile.utility; }

    // The scale's flow for the page (the owner, 2026-11-29), in g/s: live while the shot runs (never below
    // 0), then the shot's average, as ManualProcess::getFlowRate does.
    double getFlowRate() const {
        if (processPhase != ProcessPhase::FINISHED) {
            return std::max(0.0, volumetricRateCalculator.getRate() * 1000.0);
        }
        const unsigned long ms = finished - processStarted;
        return (ms < 1000 || currentVolume <= 0.0) ? 0.0 : currentVolume * 1000.0 / static_cast<double>(ms);
    }

    double getBrewVolume() const {
        double brewVolume = 0;
        for (const auto &phase : profile.phases) {
            if (phase.countsWeight()) { // #223: a Time phase's weight is not a stop
                Target target = phase.getVolumetricTarget();
                brewVolume = target.value;
            }
        }
        return brewVolume;
    }

    double getNewDelayTime() {
        if (stoppedEarly)
            return -1; // stopped by hand before the weight: nothing to learn (R2-3)
        double newDelay = brewDelay + volumetricRateCalculator.getOvershootAdjustMillis(getBrewVolume(), currentVolume);
        if (newDelay <= 0.0 || newDelay >= PREDICTIVE_TIME) {
            return -1;
        }
        return newDelay;
    }

    bool isRelayActive() override {
        if (processPhase == ProcessPhase::FINISHED) {
            return false;
        }
        return currentPhase.valve;
    }

    bool isAltRelayActive() override { return false; }

    float getPumpValue() override {
        if (processPhase == ProcessPhase::FINISHED) {
            return 0.0f;
        }
        return currentPhase.pumpIsSimple ? currentPhase.pumpSimple : 100.0f;
    }

    bool isAdvancedPump() const { return processPhase != ProcessPhase::FINISHED && !currentPhase.pumpIsSimple; }

    [[nodiscard]] PumpTarget getPumpTarget() const { return currentPhase.pumpAdvanced.target; }

    float getPumpPressure() const {
        if (!isAdvancedPump())
            return 0.0f;
        const float startVal = phaseStartPressure;
        const float endVal = effectivePressure;
        const float a = transitionAlpha();
        return startVal + (endVal - startVal) * a;
    }

    float getPumpFlow() const {
        if (!isAdvancedPump())
            return 0.0f;
        const float startVal = phaseStartFlow;
        const float endVal = effectiveFlow;
        const float a = transitionAlpha();
        return startVal + (endVal - startVal) * a;
    }

    float getTemperature() const {
        if (currentPhase.temperature > 0.0f) {
            return currentPhase.temperature;
        }
        return profile.temperature;
    }

    void progress() override {
        // Progress should be called around every 100ms, as defined in PROGRESS_INTERVAL, while the Process is active
        waterPumped += currentFlow / 10.0f; // Add current flow divided to 100ms to water pumped counter
        PhaseExitReason reason;
        while ((reason = currentPhaseExitReason()) != PhaseExitReason::NONE && processPhase == ProcessPhase::RUNNING) {
            previousPhaseFinished = millis();
            lastExitReason = reason; // record why this phase ended for the shot history transition
            if (reason == PhaseExitReason::SCALE_LOST || reason == PhaseExitReason::NO_WEIGHT_RISE) {
                processPhase = ProcessPhase::FINISHED; // #223: the shot stops, not just this phase
                finished = millis();
                break;
            }
            if (phaseIndex + 1 < profile.phases.size()) {
                waterPumped = 0.0f;
                phaseIndex++;
                Phase nextPhase = profile.phases.at(phaseIndex);
                phaseStartPressure = nextPhase.transition.adaptive ? currentPressure : getPumpPressure();
                phaseStartFlow = nextPhase.transition.adaptive ? currentFlow : getPumpFlow();
                currentPhase = nextPhase;
                currentPhaseStarted = millis();
                riseAt = 0; // #223: the weight-rise watch starts again
                computeEffectiveTargetsForCurrentPhase();
            } else {
                processPhase = ProcessPhase::FINISHED;
                finished = millis();
            }
        }
    }

    bool isActive() override { return processPhase == ProcessPhase::RUNNING; }

    // Stopped by hand (REVIEW_980.md R2-3): the stop button never reaches the process
    // (Controller::deactivateLocked only moves it aside), so a weight shot kept stepping on in the
    // background on its last flow, could reach FINISHED and teach the stop-delay learning from a
    // shot stopped early. Now it ends here, and a shot stopped before its end teaches nothing.
    // (A shot that finished by itself is FINISHED already: unchanged.)
    void end() override {
        if (processPhase == ProcessPhase::RUNNING) {
            processPhase = ProcessPhase::FINISHED;
            finished = millis();
            stoppedEarly = true;
            // saved as stopped by hand (REVIEW_980.md R7-1): deactivate() calls end() before the
            // shot history asks, and it takes a FINISHED shot's end reason from here
            lastExitReason = PhaseExitReason::ABORTED;
        }
    }

    bool isComplete() override {
        if (target == ProcessTarget::TIME) {
            return !isActive();
        }
        return processPhase == ProcessPhase::FINISHED && millis() - finished > PREDICTIVE_TIME;
    }

    int getType() override { return MODE_BREW; }

  private:
    static constexpr unsigned long SCALE_LOST_MS = 5000; // #223 (owner): 5 s, a short Bluetooth gap doesn't stop a shot
    static constexpr unsigned long NO_RISE_MS = 15000;   // #223 (owner, C7)
    double riseMark = 0.0;
    unsigned long riseAt = 0;
    unsigned long lastVolumeAt = 0; // last scale reading (updateVolume)
    bool scaleLost = false;         // latched: no weight stop for the rest of the shot
    float phaseStartPressure = 0.0f;
    float phaseStartFlow = 0.0f;

    float effectivePressure = 0.0f;
    float effectiveFlow = 0.0f;

    static float easeLinear(float t) { return t; }
    static float easeIn(float t) { return t * t; }
    static float easeOut(float t) { return 1.0f - (1.0f - t) * (1.0f - t); }
    static float easeInOut(float t) { return (t < 0.5f) ? 2.0f * t * t : 1.0f - 2.0f * (1.0f - t) * (1.0f - t); }

    float applyEasing(float t, TransitionType type) const {
        if (t <= 0.0f)
            return 0.0f;
        if (t >= 1.0f)
            return 1.0f;
        switch (type) {
        case TransitionType::LINEAR:
            return easeLinear(t);
        case TransitionType::EASE_IN:
            return easeIn(t);
        case TransitionType::EASE_OUT:
            return easeOut(t);
        case TransitionType::EASE_IN_OUT:
            return easeInOut(t);
        case TransitionType::INSTANT:
        default:
            return 1.0f;
        }
    }

    void computeEffectiveTargetsForCurrentPhase() {
        if (currentPhase.pumpIsSimple) {
            effectivePressure = 0.0f;
            effectiveFlow = 0.0f;
            return;
        }

        // If the profile requests -1, use the *measured* value at the moment the phase starts.
        effectivePressure =
            (currentPhase.pumpAdvanced.pressure == -1.0f) ? phaseStartPressure : currentPhase.pumpAdvanced.pressure;
        effectiveFlow = (currentPhase.pumpAdvanced.flow == -1.0f) ? phaseStartFlow : currentPhase.pumpAdvanced.flow;
        if (currentPhase.pumpAdvanced.target == PumpTarget::PUMP_TARGET_FLOW) {
            phaseStartPressure = effectivePressure;
        } else {
            phaseStartFlow = effectiveFlow;
        }
    }

    float transitionAlpha() const {
        float dur_s = currentPhase.transition.duration;
        if (dur_s <= 0.0f) {
            dur_s = currentPhase.duration; // If the transition has no duration, use the phase duration
        }
        if (currentPhase.transition.type == TransitionType::INSTANT || dur_s <= 0.0f) {
            return 1.0f;
        }
        const unsigned long elapsedMs = millis() - currentPhaseStarted;
        float t = float(elapsedMs) / (dur_s * 1000.0f);
        return applyEasing(t, currentPhase.transition.type);
    }
};

#endif // BREWPROCESS_H
