#!/bin/bash
# Remove pre-built FirmwareImageBuilder binary so it gets recompiled from
# source for the current platform.
rm -f /build/tools/bin/FirmwareImageBuilder

exec "$@"
