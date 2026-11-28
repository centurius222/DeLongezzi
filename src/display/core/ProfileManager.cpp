#include "ProfileManager.h"
#include <ArduinoJson.h>
#include <display/util/PsramAllocator.h>

#include <utility>

ProfileManager::ProfileManager(fs::FS *fs, String dir, Settings &settings, PluginManager *plugin_manager)
    : _plugin_manager(plugin_manager), _settings(settings), _fs(fs), _dir(std::move(dir)) {}

void ProfileManager::setup() {
    ensureDirectory();
    // Call listProfiles once; each call scans the filesystem and (historically)
    // burned a file handle. Reuse this snapshot for both the entry guard and
    // the migrate() call so we hit the FS as little as possible at boot.
    auto profiles = listProfiles();
    Profile probe{};
    const bool needsMigrate = profiles.empty() || getFavoritedProfiles().empty() || _settings.getSelectedProfile() == "" ||
                              !loadSelectedProfile(probe);
    if (needsMigrate) {
        migrate(profiles);
    }
    reloadSelected();
    _settings.setFavoritedProfiles(getFavoritedProfiles(true));

    String startupProfile = _settings.getStartupProfile();
    if (!startupProfile.isEmpty()) {
        // Validate profile integrity by loading it
        Profile testProfile{};
        if (loadProfile(startupProfile, testProfile)) {
            selectProfile(startupProfile);
        } else {
            ESP_LOGW("ProfileManager", "Startup profile %s not found or invalid, resetting", startupProfile.c_str());
            _settings.setStartupProfile("");
        }
    }
}

bool ProfileManager::ensureDirectory() const {
    if (!_fs->exists(_dir)) {
        return _fs->mkdir(_dir);
    }
    return true;
}

String ProfileManager::profilePath(const String &uuid) const { return _dir + "/" + uuid + ".json"; }

void ProfileManager::migrate(const std::vector<String> &existingProfiles) {
    // Reuse an already-loaded Default if present so we don't accumulate one per
    // boot when a transient SD read fails. Without this guard, every
    // intermittent loadSelectedProfile() failure (e.g. SD pull-up jitter)
    // triggers migrate() → fresh Default → favorites list grows endlessly.
    for (const String &existingId : existingProfiles) {
        Profile existing{};
        if (!loadProfile(existingId, existing)) {
            ESP_LOGW("ProfileManager", "Skipping unreadable profile %s during migrate", existingId.c_str());
            continue;
        }
        if (existing.label == "Default") {
            // existing.id comes from parsed JSON and may be empty if the file
            // was hand-edited or pre-dates the id field. Fall back to
            // existingId (the filename-derived id) so we never set an empty
            // selected/favorite profile.
            const String resolvedId = existing.id.isEmpty() ? existingId : existing.id;
            _settings.setSelectedProfile(resolvedId);
            addFavoritedProfile(resolvedId);
            // Favorite every other profile too — without this, only the
            // reused Default ends up in favorites and the UI collapses to a
            // single entry even when more profiles exist on disk. Matches
            // the create-new-Default branch below.
            for (const String &id : existingProfiles) {
                if (id != existingId)
                    addFavoritedProfile(id);
            }
            ESP_LOGI("ProfileManager", "Reusing existing Default profile %s", resolvedId.c_str());
            return;
        }
    }

    Profile profile{};
    profile.id = generateShortID();
    profile.label = "Default";
    profile.description = "Default profile";
    profile.temperature = 93;
    profile.type = "standard";
    Phase brewPhase{};
    brewPhase.name = "Brew";
    brewPhase.phase = PhaseType::PHASE_TYPE_BREW;
    brewPhase.valve = 1;
    brewPhase.duration = 28;
    brewPhase.pumpIsSimple = true;
    brewPhase.pumpSimple = 100;
    Target target{};
    target.type = TargetType::TARGET_TYPE_VOLUMETRIC;
    target.operator_ = TargetOperator::GTE;
    target.value = 36;
    brewPhase.targets.push_back(target);
    deriveStopBy(brewPhase, profile.type); // #223 (B4): built in code, so no parseProfile: by weight, 180 s safety
    profile.phases.push_back(brewPhase);
    if (!saveProfile(profile)) {
        ESP_LOGE("ProfileManager", "Failed to save Default profile during migrate");
        return;
    }
    _settings.setSelectedProfile(profile.id);
    // Favorite the new Default plus any other profiles found earlier in this
    // boot — same behavior as before but driven by the already-collected list.
    addFavoritedProfile(profile.id);
    for (const String &id : existingProfiles) {
        addFavoritedProfile(id);
    }
}

std::vector<String> ProfileManager::listProfiles() {
    std::vector<String> uuids;
    {
        std::lock_guard<std::recursive_mutex> lock(cacheMutex);
        if (!idCacheValid) {
            File root = _fs->open(_dir);
            if (!root || !root.isDirectory()) {
                if (root)
                    root.close();
                return uuids;
            }

            std::vector<String> found;
            File file = root.openNextFile();
            while (file) {
                String name = file.name();
                if (name.endsWith(".json")) {
                    int start = name.lastIndexOf('/') + 1;
                    int end = name.lastIndexOf('.');
                    found.push_back(name.substring(start, end));
                }
                file.close();
                file = root.openNextFile();
            }
            // SPIFFS has a small open-file table; failing to close the directory
            // handle here exhausts it within ~30 list calls and causes subsequent
            // loadProfile open() calls to fail silently — the root cause of profiles
            // disappearing from the UI once the user has many of them on SD/SPIFFS.
            root.close();
            idCache = found;
            idCacheValid = true;
        }
        uuids = idCache;
    }

    std::vector<String> ordered;
    auto stored = _settings.getProfileOrder();
    for (auto const &id : stored) {
        if (std::find(uuids.begin(), uuids.end(), id) != uuids.end() &&
            std::find(ordered.begin(), ordered.end(), id) == ordered.end()) {
            ordered.push_back(id);
        }
    }
    for (auto const &id : uuids) {
        if (std::find(ordered.begin(), ordered.end(), id) == ordered.end()) {
            ordered.push_back(id);
        }
    }
    return ordered;
}

// The file in one go into PSRAM (parsing from the file asked it for one byte at a time).
bool ProfileManager::readFile(const String &uuid, CachedFile &out) {
    File file = _fs->open(profilePath(uuid), "r");
    if (!file)
        return false;
    const size_t size = file.size();
    if (size == 0 || size > 128 * 1024) {
        file.close();
        return false;
    }
    char *buf = static_cast<char *>(heap_caps_malloc(size, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT));
    if (buf == nullptr)
        buf = static_cast<char *>(heap_caps_malloc(size, MALLOC_CAP_DEFAULT));
    if (buf == nullptr) {
        file.close();
        return false;
    }
    const size_t got = file.read(reinterpret_cast<uint8_t *>(buf), size);
    file.close();
    if (got != size) {
        heap_caps_free(buf);
        return false;
    }
    out.data = buf;
    out.size = size;
    return true;
}

void ProfileManager::forgetFile(const String &uuid) {
    std::lock_guard<std::recursive_mutex> lock(cacheMutex);
    auto it = fileCache.find(uuid);
    if (it != fileCache.end()) {
        heap_caps_free(it->second.data);
        fileCache.erase(it);
    }
}

bool ProfileManager::loadProfile(const String &uuid, Profile &outProfile) {
    JsonDocument doc(&psramAllocator);
    DeserializationError err;
    {
        // from the copy; the file only the first time (or after a save)
        std::lock_guard<std::recursive_mutex> lock(cacheMutex);
        auto it = fileCache.find(uuid);
        if (it == fileCache.end()) {
            CachedFile file;
            if (!readFile(uuid, file))
                return false;
            it = fileCache.emplace(uuid, file).first;
        }
        err = deserializeJson(doc, static_cast<const char *>(it->second.data), it->second.size);
    }
    if (err)
        return false;

    if (!parseProfile(doc.as<JsonObject>(), outProfile)) {
        return false;
    }
    outProfile.selected = outProfile.id == _settings.getSelectedProfile();
    const auto &favoritedProfiles = _settings.getFavoritedProfiles();
    outProfile.favorite = std::find(favoritedProfiles.begin(), favoritedProfiles.end(), outProfile.id) != favoritedProfiles.end();
    return true;
}

bool ProfileManager::saveProfile(Profile &profile) {
    if (!ensureDirectory())
        return false;
    bool isNew = false;

    if (profile.id == nullptr || profile.id.isEmpty()) {
        profile.id = generateShortID();
        isNew = true;
    }

    ESP_LOGI("ProfileManager", "Saving profile %s", profile.id.c_str());

    JsonDocument doc(&psramAllocator);
    JsonObject obj = doc.to<JsonObject>();
    writeProfile(obj, profile);

    // Write a temp file and only replace the profile once it is complete. A full
    // storage (themes, videos) used to cut the JSON off part way and still report
    // success (serializeJson() > 0), and the profile then vanished from the list;
    // a power cut mid-save did the same.
    const String path = profilePath(profile.id);
    const String tmpPath = path + ".tmp";
    forgetFile(profile.id); // the copy is read again from the new file (or the old one if this fails)
    File file = _fs->open(tmpPath, "w");
    if (!file)
        return false;
    const size_t expected = measureJson(doc);
    const size_t written = serializeJson(doc, file);
    file.close();
    if (written != expected) {
        ESP_LOGE("ProfileManager", "Saving profile %s: wrote %u of %u bytes (storage full?)", profile.id.c_str(),
                 (unsigned)written, (unsigned)expected);
        _fs->remove(tmpPath);
        return false;
    }
    if (!_fs->rename(tmpPath, path)) {
        // Some file systems won't rename over an existing file.
        _fs->remove(path);
        if (!_fs->rename(tmpPath, path)) {
            _fs->remove(tmpPath);
            return false;
        }
    }
    const bool ok = true;
    forgetFile(profile.id); // a read between the forget above and the rename kept the old text
    {
        std::lock_guard<std::recursive_mutex> lock(cacheMutex);
        if (idCacheValid && std::find(idCache.begin(), idCache.end(), profile.id) == idCache.end())
            idCache.push_back(profile.id);
    }
    // Only the selected profile's own save reloads it. Reloading on every save threw
    // away an unsaved temperature change made with Brew's +/- (it lives only in memory).
    if (profile.id == _settings.getSelectedProfile()) {
        selectProfile(profile.id);
    }
    _plugin_manager->trigger("profiles:profile:save", "id", profile.id);
    if (isNew) {
        addFavoritedProfile(profile.id);
    }
    return ok;
}

bool ProfileManager::deleteProfile(const String &uuid) {
    removeFavoritedProfile(uuid);
    if (_settings.getStartupProfile() == uuid) {
        _settings.setStartupProfile("");
    }
    const bool ok = _fs->remove(profilePath(uuid));
    forgetFile(uuid);
    {
        std::lock_guard<std::recursive_mutex> lock(cacheMutex);
        if (ok || !_fs->exists(profilePath(uuid)))
            idCache.erase(std::remove(idCache.begin(), idCache.end(), uuid), idCache.end());
    }
    // Deleting the profile in use: switch to another one. It used to stay selected from
    // memory (nothing showed as selected) and fell back to Default at the next restart.
    if (ok && uuid == _settings.getSelectedProfile()) {
        auto favorites = getFavoritedProfiles(true);
        String next = favorites.empty() ? "" : favorites.front();
        if (next.isEmpty()) {
            auto all = listProfiles();
            if (!all.empty()) {
                next = all.front();
            }
        }
        if (next.isEmpty()) {
            migrate({}); // none left: make a new Default
            next = _settings.getSelectedProfile();
        }
        selectProfile(next);
    }
    return ok;
}

bool ProfileManager::profileExists(const String &uuid) {
    {
        std::lock_guard<std::recursive_mutex> lock(cacheMutex);
        if (idCacheValid)
            return std::find(idCache.begin(), idCache.end(), uuid) != idCache.end();
    }
    return _fs->exists(profilePath(uuid));
}

bool ProfileManager::selectProfile(const String &uuid) {
    ESP_LOGI("ProfileManager", "Selecting profile %s", uuid.c_str());
    const String previous = _settings.getSelectedProfile();
    _settings.setSelectedProfile(uuid);
    if (!reloadSelected()) {
        // REVIEW_980.md R2-6: a file that doesn't load leaves the current profile in memory
        // (reloadSelected); the selection goes back to it too and nothing announces the new one,
        // so the next shot, the pages and the next restart all have the same profile.
        _settings.setSelectedProfile(previous);
        return false;
    }
    _plugin_manager->trigger("profiles:profile:select", "id", uuid);
    return true;
}

bool ProfileManager::reloadSelected() {
    std::lock_guard<std::recursive_mutex> guard(reloadMutex);
    const int next = 1 - selectedIndex.load();
    selectedProfiles[next] = Profile{};
    // A file that doesn't load keeps the current copy: an empty profile (no phases)
    // would crash the next shot start (BrewProcess reads phases.at(0)).
    if (!loadSelectedProfile(selectedProfiles[next]) || selectedProfiles[next].phases.empty()) {
        ESP_LOGW("ProfileManager", "Selected profile %s did not load, keeping the current one",
                 _settings.getSelectedProfile().c_str());
        return false;
    }
    selectedIndex.store(next);
    return true;
}

Profile &ProfileManager::getSelectedProfile() { return selectedProfiles[selectedIndex.load()]; }

bool ProfileManager::loadSelectedProfile(Profile &outProfile) { return loadProfile(_settings.getSelectedProfile(), outProfile); }

std::vector<String> ProfileManager::getFavoritedProfiles(bool validate) {

    const auto &rawFavorites = _settings.getFavoritedProfiles();
    std::vector<String> result;

    auto storedProfileOrder = _settings.getProfileOrder();
    for (const auto &id : storedProfileOrder) {
        if (std::find(rawFavorites.begin(), rawFavorites.end(), id) != rawFavorites.end()) {
            if (!validate || profileExists(id)) {
                if (std::find(result.begin(), result.end(), id) == result.end()) {
                    result.push_back(id);
                }
            }
        }
    }

    for (const auto &fav : rawFavorites) {
        if (std::find(result.begin(), result.end(), fav) == result.end()) {
            if (!validate || profileExists(fav)) {
                result.push_back(fav);
            }
        }
    }

    if (result.empty()) {
        String sel = _settings.getSelectedProfile();
        bool selValid = (!validate) || profileExists(sel);
        if (selValid) {
            result.push_back(sel);
        }
    }
    return result;
}

void ProfileManager::removeFavoritedProfile(String id) {
    _settings.removeFavoritedProfile(id);
    _plugin_manager->trigger("profiles:profile:unfavorite", "id", id);
}

void ProfileManager::addFavoritedProfile(String id) {
    _settings.addFavoritedProfile(id);
    _plugin_manager->trigger("profiles:profile:favorite", "id", id);
}
