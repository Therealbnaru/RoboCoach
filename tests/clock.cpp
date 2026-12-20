#include "../controller/PracticeClock.h"
#include <cassert>
int main() {
 PracticeClock c;
 using Mode = PracticeClock::Mode;
 using State = PracticeClock::State;
 assert(c.start(0xfffffff0u));
 assert(c.update(4) == 59980);
 assert(!c.select(Mode::Driver));
 assert(!c.start(9));
 c.interrupt(84);
 assert(c.update(8000) == 59900);
 assert(!c.start(8000));
 assert(!c.select(Mode::Driver, 0));
 assert(c.select(Mode::Auto, 15000));
 assert(c.start(0));
 assert(c.update(14999)==1);
 assert(c.update(15000)==0 && c.state()==State::Finished);
 assert(c.select(Mode::Driver, 105000));
 assert(c.start(20000));
 assert(c.update(125000)==0);
}
