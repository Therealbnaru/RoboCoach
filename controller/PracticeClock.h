#pragma once
#include <stdint.h>

// Portable clock for a future authorized board. No radio or GPIO access.
class PracticeClock {
public:
 enum class Mode { Auto, Driver };
 enum class State { Idle, Running, Finished, Interrupted };
 Mode mode() const { return selected; }
 State state() const { return current; }
 bool select(Mode m, uint32_t durationMs = 60000) {
   if (current == State::Running || durationMs == 0 || durationMs > 3600000) return false;
   selected = m;
   duration = remaining = durationMs;
   current = State::Idle;
   return true;
 }
 bool start(uint32_t now) {
   if (current != State::Idle) return false;
   since = now;
   current = State::Running;
   return true;
 }
 uint32_t update(uint32_t now) {
   if (current == State::Running) {
     const uint32_t elapsed = now - since;
     remaining = elapsed >= duration ? 0 : duration - elapsed;
     if (!remaining) current = State::Finished;
   }
   return remaining;
 }
 void interrupt(uint32_t now) {
   update(now);
   current = State::Interrupted;
 }
private:
 Mode selected = Mode::Auto;
 State current = State::Idle;
 uint32_t duration = 60000, remaining = 60000, since = 0;
};
