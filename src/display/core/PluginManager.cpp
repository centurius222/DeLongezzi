#include "PluginManager.h"

void PluginManager::registerPlugin(Plugin *plugin) { plugins.push_back(plugin); }

void PluginManager::setup(Controller *controller) {
    ESP_LOGV("PluginManager", "Setting up PluginManager");
    on("system:dummy", [](const Event &) {
        // Register a dummy event so the event map is initialized properly
    });
    for (const auto &plugin : plugins) {
        plugin->setup(controller, this);
    }
    initialized = true;
}

void PluginManager::loop() {
    if (!initialized)
        return;
    // Diagnostics (user 2026-10-09): which plugin held the main loop (status stream) up.
    extern void noteSlow(const char *what, const void *who, unsigned long ms);
    for (auto &plugin : plugins) {
        const unsigned long t = millis();
        plugin->loop();
        noteSlow("plugin", plugin, millis() - t);
    }
}

void PluginManager::on(const String &eventId, const EventCallback &callback) {
    ESP_LOGV("PluginManager", "Registering listener: %s", eventId.c_str());
    std::lock_guard<std::mutex> lock(listenersMutex);
    auto &slot = listeners[std::string(eventId.c_str())];
    auto next = slot ? std::make_shared<Listeners>(*slot) : std::make_shared<Listeners>();
    next->push_back(callback);
    slot = std::move(next);
}

Event PluginManager::trigger(const String &eventId) {
    Event event;
    event.id = eventId;
    trigger(event);
    return event;
}

Event PluginManager::trigger(const String &eventId, const String &key, const String &value) {
    Event event;
    event.id = eventId;
    event.setString(key, value);
    trigger(event);
    return event;
}

Event PluginManager::trigger(const String &eventId, const String &key, const int value) {
    Event event;
    event.id = eventId;
    event.setInt(key, value);
    trigger(event);
    return event;
}

Event PluginManager::trigger(const String &eventId, const String &key, const float value) {
    Event event;
    event.id = eventId;
    event.setFloat(key, value);
    trigger(event);
    return event;
}

void PluginManager::trigger(Event &event) {
    ESP_LOGV("PluginManager", "Triggering event: %s", event.id.c_str());
    std::shared_ptr<const Listeners> list;
    {
        std::lock_guard<std::mutex> lock(listenersMutex);
        const auto it = listeners.find(std::string(event.id.c_str()));
        if (it == listeners.end())
            return;
        list = it->second;
    }
    if (!list)
        return;
    for (auto const &callback : *list) {
        callback(event);
        if (event.stopPropagation) {
            break;
        }
    }
}
