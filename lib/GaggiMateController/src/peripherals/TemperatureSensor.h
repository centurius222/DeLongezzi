#ifndef TEMPERATURESENSOR_H
#define TEMPERATURESENSOR_H

constexpr double MAX_SAFE_TEMP = 170.0;
// The MAX31865's emergency shutdown is set from Settings within these (#228); 160 until it arrives
#ifdef DLZ_SHUTDOWN_TEST
constexpr float SHUTDOWN_TEMP_MIN_C = 100.0f; // TEST BUILD ONLY (-DDLZ_SHUTDOWN_TEST, #228)
#else
constexpr float SHUTDOWN_TEMP_MIN_C = 150.0f;
#endif
constexpr float SHUTDOWN_TEMP_DEFAULT_C = 160.0f;

class TemperatureSensor {
  public:
    virtual ~TemperatureSensor() = default;
    virtual float read();
    virtual bool isErrorState();
    virtual void setup();
};

#endif // TEMPERATURESENSOR_H
