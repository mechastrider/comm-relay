## Decisions

Restore once both the window and profile are ready. Capture before native teardown. Use Win32 workspace placement, GTK configure events and Cocoa window notifications to retain normal bounds independently of maximize. Window systems own constraints and display topology. If placement fails, log it and continue startup or shutdown.
