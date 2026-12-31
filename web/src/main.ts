// Only starts the look and the game loading, beside each other. The game waits for the look, and in the built page a look
// may need code from this file, so this one must not wait for anything itself.
import './look'

void import('./app')
