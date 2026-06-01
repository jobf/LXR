# LXR Headless SysEx Protocol

Bidirectional MIDI SysEx protocol that exposes the full LXR front panel over MIDI,
enabling remote control from a web app or any SysEx-capable host.

## Wire Format

All messages in both directions use the same structure:

```
F0  7D  <cmd>  <d1>  <d2>  F7
```

| Byte | Value | Description |
|------|-------|-------------|
| `F0` | fixed | MIDI SysEx start |
| `7D` | fixed | Non-commercial manufacturer ID |
| `cmd` | `0x00`–`0x7F` | Command type (see tables below) |
| `d1` | `0x00`–`0x7F` | First payload byte |
| `d2` | `0x00`–`0x7F` | Second payload byte |
| `F7` | fixed | MIDI SysEx end |

All payload bytes are 7-bit. The encoding of `d1`/`d2` for each command matches
the LXR's internal front panel UART protocol exactly.

## Enabling Headless Mode

Headless mode is a runtime toggle. It is **off by default** and not saved to flash.

| Direction | Message | Effect |
|-----------|---------|--------|
| Web → Device | `F0 7D 00 01 F7` | Enable headless mode |
| Web → Device | `F0 7D 00 00 F7` | Disable headless mode |

When headless mode is **on**, every response the firmware would normally send to the
physical front panel is also mirrored as a SysEx message on the MIDI output port.

## Command Reference

### `FPS_MODE` — `0x00` — Headless mode control

| `d1` | `d2` | Meaning |
|------|------|---------|
| `0` | `0` | Disable headless mode |
| `1` | `0` | Enable headless mode |

---

### `FPS_CC` — `0x01` — Sound parameter (0–127)

Sets a synthesis parameter in the range covered by standard MIDI CC.

| `d1` | `d2` |
|------|------|
| Parameter number, 0-based (`0`–`126`) | Value (`0`–`127`) |

Parameter numbers correspond to the `ParamEnums` in `Parameters.h`, offset by –1
(the front panel sends 0-based; the firmware adds 1 internally).

---

### `FPS_CC2` — `0x02` — Extended sound parameter (128+)

Sets a synthesis parameter above the standard CC range.

| `d1` | `d2` |
|------|------|
| Offset from 128, 0-based (`0`–`126`) | Value (`0`–`127`) |

e.g. `d1=0` targets `PAR_FILTER_DRIVE_1` (param 128).

---

### `FPS_SEQ_CC` — `0x03` — Sequencer command

Covers all sequencer and global commands. `d1` is the `FRONT_SEQ_*` sub-command
constant; `d2` is the data payload. Key sub-commands:

| `d1` (hex) | Name | `d2` |
|------------|------|------|
| `0x01` | Run / Stop | `1` = run, `0` = stop |
| `0x09` | Mute track | Track number (`0`–`6`) |
| `0x0A` | Unmute track | Track number |
| `0x0B` | Change pattern | `(nextPat & 0x07) \| (immediate << 3)` |
| `0x0F` | Request step params | Step number — device responds with step data |
| `0x11` | Roll rate | Rate value |
| `0x15` | Set active track | Track number (`0`–`6`) |
| `0x17` | Euklid length | `(length-1) << 3 \| pattern` |
| `0x18` | Euklid steps | `(steps-1) << 3 \| pattern` |
| `0x19` | Request Euklid params | Track number — device responds with params |
| `0x1A` | Set shown pattern | Pattern number (`0`–`7`) |
| `0x1B` | Record on/off | `1` = on, `0` = off |
| `0x1C` | Request pattern params | — device responds with beat/next |
| `0x22` | Set quantisation | Quantisation value |
| `0x25` | Shuffle | Value (`0`–`127`) |
| `0x26` | Track length | Length value |
| `0x27` | Clear pattern | Pattern number |
| `0x1F` | Clear track | Track number |
| `0x34` | Track rotation | Rotation value |
| `0x35` | Euklid rotation | `rotation << 3 \| pattern` |
| `0x43` | Transpose amount | Semitone offset |
| `0x44` | Transpose on/off | `1` = on, `0` = off |
| `0x45` | Set loop | Loop value |
| `0x48` | Load voice (hold) | Voice number |
| `0x49` | Unhold voice | Voice number |
| `0x51` | File done | — clears voice loading flags |

Full list of sub-command constants is in `MidiMessages.h` (`FRONT_SEQ_*` defines).

---

### `FPS_SET_BPM` — `0x04` — Tempo

| `d1` | `d2` |
|------|------|
| BPM low 7 bits | BPM high 7 bits |

BPM is a 14-bit value: `bpm = d1 | (d2 << 7)`. Send `0, 0` to enable external
sync (MIDI clock).

---

### `FPS_LFO_TARGET` — `0x05` — LFO modulation target

| `d1` | `d2` |
|------|------|
| `(lfoNr << 1) \| (target_msb & 0x01)` | Target lower 7 bits |

LFO number is 0-based (`0`–`5`). Target is an index into the `modTargets` array.

---

### `FPS_VELO_TARGET` — `0x06` — Velocity modulation target

Same encoding as `FPS_LFO_TARGET`, using the velocity modulator number instead
of LFO number.

---

### `FPS_MACRO_TARGET` — `0x07` — Performance macro

| `d1` | `d2` |
|------|------|
| `(topLevelFlag << 5 or 6) \| (destIdx << 2) \| target_msb` | Target lower 7 bits or macro value |

See `FRONT_CC_MACRO_TARGET` comment block in `MidiMessages.h` for full bit layout.

---

### `FPS_STEP_CC` — `0x08` — Toggle sub-step

| `d1` | `d2` |
|------|------|
| `(voiceNr << 4) \| patternNr` | Step number |

Toggles the active state of a sub-step in the pattern grid.

---

### `FPS_MAIN_STEP_CC` — `0x09` — Main step control

| `d1` | `d2` |
|------|------|
| `(voiceNr << 4) \| patternNr` | `flags \| stepNr` |

Flags in `d2`: bit 6 = force ON, bit 5 = force OFF, neither = toggle.
Step number is `d2 & 0x1F`.

---

### `FPS_SET_P1_DEST` — `0x0A` — Step automation param 1 destination

| `d1` | `d2` |
|------|------|
| Destination high bit (`0` or `1`) | Destination lower 7 bits |

Sets the automation parameter destination for the currently selected step on the
active track.

---

### `FPS_SET_P2_DEST` — `0x0B` — Step automation param 2 destination

Same encoding as `FPS_SET_P1_DEST`.

---

### `FPS_SET_P1_VAL` — `0x0C` — Step automation param 1 value

| `d1` | `d2` |
|------|------|
| Step number | Value |

---

### `FPS_SET_P2_VAL` — `0x0D` — Step automation param 2 value

Same encoding as `FPS_SET_P1_VAL`.

---

### `FPS_ARM_AUTOM` — `0x0E` — Arm automation step

| `d1` | `d2` |
|------|------|
| Step number | `(onOff << 6) \| trackNr` |

---

### `FPS_STATE_DUMP` — `0x7F` — State dump

| Direction | `d1` | `d2` | Meaning |
|-----------|------|------|---------|
| Web → Device | `0` | `0` | Request full parameter state dump |
| Device → Web | `0` | `0` | Dump complete (sent after all dump messages) |

When the device receives this command it sends all 254 sound parameter values
(127 `FPS_CC` messages followed by 127 `FPS_CC2` messages) then terminates with
`F0 7D 7F 00 00 F7`.

Sequencer state (patterns, step data, mutes, BPM) is not included in the automatic
dump. Query it by sending the appropriate `FPS_SEQ_CC` request sub-commands
(`0x0F`, `0x19`, `0x1C`) after enabling headless mode — the responses are
automatically mirrored as SysEx.

## Device → Web Outbound Messages

When headless mode is on, the following front-panel responses are mirrored to MIDI
SysEx automatically. The `cmd` byte is the same HLS constant used for inbound.

| `cmd` | Trigger | `d1` | `d2` |
|-------|---------|------|------|
| `FPS_STEP_LED` (`0x0F`) | Step LED state change | LED type constant | LED data byte |
| `FPS_SEQ_CC` (`0x03`) | Any query response | `FRONT_SEQ_*` sub-cmd | Value |
| `FPS_SET_P1_DEST` (`0x0A`) | Step param query response | hi | lo |
| `FPS_SET_P2_DEST` (`0x0B`) | Step param query response | hi | lo |
| `FPS_SET_P1_VAL` (`0x0C`) | Step param query response | hi | lo |
| `FPS_SET_P2_VAL` (`0x0D`) | Step param query response | hi | lo |
| `FPS_STATE_DUMP` (`0x7F`) | End of state dump | `0` | `0` |

### LED type constants (`d1` in `FPS_STEP_LED`)

| Value | Constant | Description |
|-------|----------|-------------|
| `0x02` | `FRONT_LED_SEQ_BUTTON` | Single step button lit |
| `0x40`–`0x43` | `FRONT_LED_SEQ_MAIN_ONE`–`FOUR` | Main step row (4 LEDs each) |
| `0x44` | `FRONT_LED_SEQ_SUB_STEP_LOWER` | Sub-step lower row |
| `0x45` | `FRONT_LED_SEQ_SUB_STEP_UPPER` | Sub-step upper row |

## Typical Session Flow

```
Web app connects to LXR MIDI port
  → send  F0 7D 00 01 F7          (enable headless mode)
  → send  F0 7D 7F 00 00 F7       (request state dump)
  ← receive FPS_CC / FPS_CC2      (254 sound parameter values)
  ← receive F0 7D 7F 00 00 F7     (dump complete)

  → send  F0 7D 03 15 00 F7       (FPS_SEQ_CC: set active track 0)
  ← receive FPS_SEQ_CC responses  (track rotation, transpose)

  → send  F0 7D 03 1C 00 F7       (FPS_SEQ_CC: request pattern params)
  ← receive FPS_SEQ_CC responses  (changeBar, nextPattern)

... normal operation ...

  → send  F0 7D 01 00 64 F7       (FPS_CC: param 0 = 100)
  → send  F0 7D 03 01 00 F7       (FPS_SEQ_CC: stop sequencer)
```

## Implementation Notes

- **No flash storage.** Headless mode resets to off on power cycle.
- **No MIDI channel dependency.** SysEx is channel-less; no channel conflicts with
  external gear using standard MIDI CC on the same port.
- **Existing MIDI CC path is untouched.** External synths/sequencers controlling
  the LXR via standard CC continue to work regardless of headless mode.
- **State dump volume.** The dump sends 254 × 6 bytes = 1524 bytes at 31250 baud
  (~0.5 s). The web app should wait for the `FPS_STATE_DUMP` done message before
  assuming state is current.
- **Sequencer position.** Real-time step position (chase light) is not currently
  pushed proactively. This can be added by emitting `FPS_STEP_LED` from the
  sequencer tick when headless mode is on.
