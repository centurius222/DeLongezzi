#ifndef PLUGINMANAGER_H
#define PLUGINMANAGER_H
#include "Event.h"
#include "Plugin.h"

#include <functional>
#include <map>
#include <memory>
#include <mutex>
#include <string>
#include <vector>

using EventCallback = std::function<void(Event &)>;

class Controller;
class PluginManager {
  public:
    void registerPlugin(Plugin *plugin);

    void setup(Controller *controller);
    void loop();

    void on(const String &eventId, const EventCallback &callback);

    Event trigger(const String &eventId);
    Event trigger(const String &eventId, const String &key, const String &value);
    Event trigger(const String &eventId, const String &key, int value);
    Event trigger(const String &eventId, const String &key, float value);
    void trigger(Event &event);

  private:
    using Listeners = std::vector<EventCallback>;
    bool initialized = false;
    std::vector<Plugin *> plugins;
    // REVIEW_980.md R2-7: on() also runs after other tasks already fire events
    // (Controller::connect registers on the main loop while Wi-Fi's events and the control task
    // fire theirs). Each event's list is replaced, never changed in place, under the lock;
    // trigger() takes the current list under the lock and calls it after, so a registration
    // can't change a list or the map while they are read, and no listener runs under the lock.
    std::mutex listenersMutex;
    std::map<std::string, std::shared_ptr<const Listeners>> listeners = {};
};

#endif // PLUGINMANAGER_H
