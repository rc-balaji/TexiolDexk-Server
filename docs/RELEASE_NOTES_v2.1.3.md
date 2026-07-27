# TexiolDexk Server v2.1.3

This release prevents stale or duplicate Device-ID sockets from receiving session responses. New connections replace old registrations, and signalling is delivered only to the newest live socket.
