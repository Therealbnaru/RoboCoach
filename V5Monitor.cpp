// RoboCoach V5 competition monitor. Use a new EMPTY VEXcode V5 C++
// project with no devices configured. Replace main.cpp. Use a spare slot.
// This program observes state only. It cannot stop or disable hardware.
#include "vex.h"
vex::brain Brain;

int main() {
  vex::competition field;
  int previous = -1;
  int transitions = 0;
  while (true) {
    const bool sw = field.isCompetitionSwitch();
    const bool fc = field.isFieldControl();
    const bool enabled = field.isEnabled();
    const bool autonomous = field.isAutonomous();
    const bool driver = field.isDriverControl();
    const int state = sw + 2*fc + 4*enabled + 8*autonomous + 16*driver;
    if (state != previous) {
      if (previous >= 0) ++transitions;
      previous = state;
      Brain.Screen.clearScreen();
      Brain.Screen.setCursor(1,1);
      Brain.Screen.print("RoboCoach | Read only");
      Brain.Screen.setCursor(3,1);
      Brain.Screen.print("Switch: %s   Field: %s", sw?"YES":"NO", fc?"YES":"NO");
      Brain.Screen.setCursor(5,1);
      Brain.Screen.print("Brain enabled: %s", enabled?"YES":"NO");
      Brain.Screen.setCursor(6,1);
      Brain.Screen.print("Auto: %s   Driver: %s", autonomous?"YES":"NO",driver?"YES":"NO");
      Brain.Screen.setCursor(8,1);
      Brain.Screen.print("State changes: %d",transitions);
      Brain.Screen.setCursor(10,1);
      Brain.Screen.print("%s", sw||fc?"Competition input detected":"No competition input detected");
    }
    vex::wait(50, vex::msec);
  }
}
