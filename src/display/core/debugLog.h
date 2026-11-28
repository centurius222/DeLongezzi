#ifndef DLZ_DEBUGLOG_H
#define DLZ_DEBUGLOG_H

// The Debug log (Settings > Diagnostics, WebUIPlugin.cpp). A line is kept only while the switch is
// ON; OFF, each call is one check and nothing else (the rule: OFF = minimal, ON = everything).
// Formatted on the caller's task; a task with little stack spare is left out (#205).
void dlzDebugLine(const char *fmt, ...) __attribute__((format(printf, 1, 2)));
bool dlzDebugOn();
const char *dlzModeName(int mode);

#endif // DLZ_DEBUGLOG_H
