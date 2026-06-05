# LXR Headless SysEx Protocol

Bidirectional MIDI SysEx protocol that exposes the full LXR front panel over MIDI,
enabling remote control from a web app or any SysEx-capable host.

## Wire Format

### Standard (fixed-length)

Most messages use a fixed 6-byte structure:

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

### Bulk (variable-length)

A small number of commands carry larger payloads:

```
F0  7D  <cmd>  <byte0>  <byte1>  ...  F7
```

All payload bytes are 7-bit (`0x00`–`0x7F`). The firmware SysEx receive buffer
is 256 bytes; the web app must not exceed that including framing.

## Enabling Headless Mode

Headless mode is a runtime toggle. It is **off by default** and not saved to flash.

| Direction | Message | Effect |
|-----------|---------|--------|
| Web → Device | `F0 7D 00 01 F7` | Enable headless mode |
| Web → Device | `F0 7D 00 00 F7` | Disable headless mode |

When headless mode is **on**, every response the firmware would normally send to the
physical front panel is also mirrored as a SysEx message on the MIDI output port.

---

## Command Reference

### `FPS_MODE` — `0x00` — Headless mode control

| `d1` | `d2` | Meaning |
|------|------|---------|
| `0` | `0` | Disable headless mode |
| `1` | `0` | Enable headless mode |

---

### `FPS_CC` — `0x01` — Sound parameter (range A, paramNr 1–127)

Sets a synthesis parameter in the lower parameter range.

| `d1` | `d2` |
|------|------|
| `paramNr - 1` (`0`–`126`) | Value (`0`–`127`) |

`paramNr` matches the 1-based `ParamEnums` index in `ParameterArray.h`.

---

### `FPS_CC2` — `0x02` — Extended sound parameter (range B, paramNr 128–254)

Sets a synthesis parameter in the upper parameter range.

| `d1` | `d2` |
|------|------|
| `paramNr - 128` (`0`–`126`) | Value (`0`–`127`) |

e.g. `d1=0` targets paramNr 128 (`PAR_FILTER_DRIVE_1`).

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

Full list: `MidiMessages.h` (`FRONT_SEQ_*` defines).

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

### `FPS_STEP_LED` — `0x0F` — LED state *(outbound only)*

| `d1` | `d2` |
|------|------|
| LED type constant (see below) | LED data byte |

| `d1` value | Constant | Description |
|------------|----------|-------------|
| `0x02` | `FRONT_LED_SEQ_BUTTON` | Single step button lit |
| `0x40`–`0x43` | `FRONT_LED_SEQ_MAIN_ONE`–`FOUR` | Main step row (4 LEDs each) |
| `0x44` | `FRONT_LED_SEQ_SUB_STEP_LOWER` | Sub-step lower row |
| `0x45` | `FRONT_LED_SEQ_SUB_STEP_UPPER` | Sub-step upper row |

---

### `FPS_TRACK_LEN` — `0x10` — Track length

| `d1` | `d2` |
|------|------|
| Track number (`0`–`6`) | Length (`1`–`16`) |

---

### `FPS_MIDI_CHAN` — `0x11` — Track MIDI channel

| `d1` | `d2` |
|------|------|
| Track number (`0`–`7`) | Channel (`0` = off, `1`–`16`) |

---

### `FPS_STEP_ON` / `FPS_STEP_OFF` — `0x12` / `0x13` — Set main step state

| `d1` | `d2` |
|------|------|
| `(voiceNr << 3) \| patternNr` | Step number |

---

### `FPS_STEP_DUMP_REQ` — `0x14` — Request step dump

| `d1` | `d2` |
|------|------|
| Voice number (`0`–`6`) | Pattern number (`0`–`7`) |

Device responds with one `FPS_STEP_STATE` per step.

---

### `FPS_STEP_STATE` — `0x15` — Step on/off state *(outbound only)*

| `d1` | `d2` |
|------|------|
| `(voiceNr << 3) \| patternNr` | `(stepNr << 1) \| on` |

---

### `FPS_STEP_SELECT` — `0x16` — Select step for param editing

| `d1` | `d2` |
|------|------|
| `(voiceNr << 3) \| patternNr` | Step number |

Also arms a step param dump — device responds with `FPS_STEP_PARAM_STATE` messages.

---

### `FPS_STEP_PARAM_SET` — `0x17` — Set param on selected step

| `d1` | `d2` |
|------|------|
| Field ID (`0`–`10`) | Value |

| Field ID | Field |
|----------|-------|
| `0` | Note |
| `1` | Volume value |
| `2` | Volume active |
| `3` | Probability value |
| `4` | Probability skip |
| `5` | P1 destination low byte |
| `6` | P1 destination high bit |
| `7` | P1 value |
| `8` | P2 destination low byte |
| `9` | P2 destination high bit |
| `10` | P2 value |

---

### `FPS_STEP_PARAM_STATE` — `0x18` — Step param value *(outbound only)*

Same encoding as `FPS_STEP_PARAM_SET`.

---

### `FPS_SUBSTEP_ON` / `FPS_SUBSTEP_OFF` — `0x19` / `0x1A` — Set sub-step state

| `d1` | `d2` |
|------|------|
| `(voiceNr << 3) \| patternNr` | Sub-step number (`0`–`127`) |

---

### `FPS_SUBSTEP_DUMP_REQ` — `0x1B` — Request sub-step dump

| `d1` | `d2` |
|------|------|
| `(voiceNr << 3) \| patternNr` | Main step number (`0`–`15`) |

Device responds with 8 `FPS_SUBSTEP_STATE` messages for the sub-steps in that group.

---

### `FPS_SUBSTEP_STATE` — `0x1C` — Sub-step state *(outbound only)*

| `d1` | `d2` |
|------|------|
| `(voiceNr << 3) \| patternNr` | `(subStepInGroup << 1) \| active` |

---

### `FPS_EUKLID_SET` — `0x1D` — Set Euclidean parameter

| `d1` | `d2` |
|------|------|
| `(paramType << 3) \| trackNr` | Value |

| paramType | Parameter | Range |
|-----------|-----------|-------|
| `0` | Length | `1`–`16` |
| `1` | Steps | `1`–`16` |
| `2` | Rotation | `0`–`15` |
| `3` | Sub-step rotation | `0`–`15` |

---

### `FPS_EUKLID_STATE` — `0x1E` — Euclidean state *(outbound only)*

Same encoding as `FPS_EUKLID_SET`.

---

### `FPS_TRACK_PARAM_SET` — `0x1F` — Set per-track parameter

| `d1` | `d2` |
|------|------|
| `(paramType << 3) \| trackNr` | Value |

| paramType | Parameter | Range |
|-----------|-----------|-------|
| `0` | Scale | `0`–`7` |
| `1` | Rotation | `0`–`15` |
| `2` | Transpose amount | `0`–`127` |

---

### `FPS_TRACK_PARAM_STATE` — `0x20` — Per-track param state *(outbound only)*

Same encoding as `FPS_TRACK_PARAM_SET`.

---

### `FPS_SOM_FREQ` — `0x21` — SOM frequency per track

| `d1` | `d2` |
|------|------|
| Track number (`0`–`6`) | Frequency (`0`–`127`) |

---

### `FPS_GLOB_CC` — `0x22` — Global device settings

| `d1` | `d2` |
|------|------|
| `FRONT_GLOB_*` sub-command | Value |

| Sub-command | Constant | `d2` |
|-------------|----------|------|
| `0x01` | `FRONT_GLOB_FETCH` | `0`/`1` |
| `0x02` | `FRONT_GLOB_FOLLOW` | `0`/`1` |
| `0x03` | `FRONT_GLOB_SCREENSAVER` | `0`/`1` |
| `0x04` | `FRONT_GLOB_SHIFT_MODE` | `0`/`1` |
| `0x05` | `FRONT_GLOB_LOAD_PERF` | `0`/`1` |
| `0x06` | `FRONT_GLOB_STATE_REQ` | `0` — requests all 5 glob values |

---

### `FPS_ROLL_ON_OFF` — `0x23` — Roll on/off per voice

| `d1` | `d2` |
|------|------|
| Track number (`0`–`6`) | `0` = off, `1` = on |

---

### `FPS_CLEAR_TRACK` — `0x24` — Clear track

| `d1` | `d2` |
|------|------|
| Track number (`0`–`6`) | `0` |

Clears the currently shown pattern for the given track.

---

### `FPS_COPY_TRACK` — `0x25` — Copy track

| `d1` | `d2` |
|------|------|
| Source track (`0`–`6`) | Destination track (`0`–`6`) |

Operates on the currently shown pattern.

---

### `FPS_COPY_PATTERN` — `0x26` — Copy pattern

| `d1` | `d2` |
|------|------|
| Source pattern (`0`–`7`) | Destination pattern (`0`–`7`) |

---

### `FPS_COPY_TRACK_PATTERN` — `0x27` — Copy track to pattern

| `d1` | `d2` |
|------|------|
| Track number (`0`–`6`) | Destination pattern (`0`–`7`) |

---

### `FPS_CLEAR_AUTOM` — `0x28` — Clear automation

| `d1` | `d2` |
|------|------|
| Voice number (`0`–`6`) | Slot (`0` = P1, `1` = P2) |

---

## Bulk Dump Commands

These commands use the variable-length wire format.

---

### `FPS_VOICE_DUMP` — `0x29` — Voice parameter dump *(bidirectional)*

Payload: `[voiceNr, param0, param1, ...]`

| Byte | Description |
|------|-------------|
| `voiceNr` | `0`–`5` (Drum 1–3, Snare, Cymbal, Hat) |
| `param0`… | Parameter values in the order defined by `fps_voiceParams_*` in `frontPanelDumpDefinitions.h` |

**Inbound (web → device):** restores all listed params for the given voice via `frontParser_dispatchMsg`.  
**Outbound (device → web):** sent in response to `FPS_VOICE_DUMP_REQ`.

---

### `FPS_VOICE_DUMP_REQ` — `0x2A` — Request voice dump *(standard format)*

| `d1` | `d2` |
|------|------|
| Voice number (`0`–`5`) | `0` |

Device responds immediately with `FPS_VOICE_DUMP` for the requested voice.

---

### `FPS_MOD_MATRIX_DUMP` — `0x2B` — Mod matrix dump *(bidirectional)*

Payload: 24 bytes — 6 velocity targets followed by 6 LFO targets, each as a `(lo, hi)` pair.

```
[v0_lo, v0_hi, v1_lo, v1_hi, ..., v5_hi,
 l0_lo, l0_hi, l1_lo, l1_hi, ..., l5_hi]
```

Each target is a 15-bit value: `target = lo | (hi << 7)`.  
**Inbound:** restores all mod targets.  
**Outbound:** sent in response to `FPS_MOD_MATRIX_DUMP_REQ`.

---

### `FPS_MOD_MATRIX_DUMP_REQ` — `0x2C` — Request mod matrix dump *(standard format)*

| `d1` | `d2` |
|------|------|
| `0` | `0` |

---

### `FPS_PARAM_QUERY_A` — `0x2D` — Query range-A params *(inbound)*

Query any subset of paramNrs in the range **1–126**.

Payload: `[paramNr, paramNr, ...]` — raw paramNr bytes, max 120 entries.

Device replies with `FPS_PARAM_READ_RESP_A` (0x33) containing paramNr+value pairs.
Out-of-range paramNrs are omitted from the response.

---

### `FPS_PARAM_QUERY_RESP_A` — `0x2E` — *(deprecated, outbound)*

Superseded by `FPS_PARAM_READ_RESP_A` (0x33). No longer emitted by firmware.

---

### `FPS_PARAM_QUERY_B` — `0x2F` — Query range-B params *(inbound)*

Query any subset of paramNrs in the range **128–242**, excluding the 16-bit mod
targets (paramNrs 149–154, 167–172 — use `FPS_MOD_MATRIX_DUMP_REQ` for those).

Payload: `[paramNr - 128, ...]` — each byte is the paramNr offset from 128,
so all bytes are < 128. Max 126 entries.

Device replies with `FPS_PARAM_READ_RESP_B` (0x34) containing paramNr+value pairs.
Out-of-range and excluded paramNrs are omitted from the response.

---

### `FPS_PARAM_QUERY_RESP_B` — `0x30` — *(deprecated, outbound)*

Superseded by `FPS_PARAM_READ_RESP_B` (0x34). No longer emitted by firmware.

---

### `FPS_PARAM_WRITE_A` — `0x31` — Write range-A params *(inbound)*

Payload: `[paramNr, value, paramNr, value, ...]` — interleaved pairs, all bytes < 128.

Writes params in the CC range (paramNrs 1–126). Max 63 pairs (126 payload bytes) per message.
Out-of-range paramNrs are silently skipped. 16-bit mod targets (149–154, 167–172) are excluded —
use `FPS_MOD_MATRIX_DUMP` for those.

---

### `FPS_PARAM_WRITE_B` — `0x32` — Write range-B params *(inbound)*

Payload: `[paramNr-128, value, paramNr-128, value, ...]` — same interleaved format as
`FPS_PARAM_WRITE_A`, with paramNr encoded as `paramNr - 128` so all bytes remain < 128.

Writes params in the CC2 range (paramNrs 128–242). Same exclusions and skip behaviour as
`FPS_PARAM_WRITE_A`.

---

### `FPS_PARAM_READ_RESP_A` — `0x33` — Range-A read response *(outbound)*

Response to `FPS_PARAM_QUERY_A`. Payload is `[paramNr, value, paramNr, value, ...]` —
self-describing paramNr+value pairs, all bytes < 128. Out-of-range paramNrs are omitted.

---

### `FPS_PARAM_READ_RESP_B` — `0x34` — Range-B read response *(outbound)*

Response to `FPS_PARAM_QUERY_B`. Payload is `[paramNr-128, value, paramNr-128, value, ...]`.
Same exclusions as `FPS_PARAM_QUERY_B`; out-of-range entries omitted.

---

### `FPS_STATE_DUMP` — `0x7F` — State dump

| Direction | `d1` | `d2` | Meaning |
|-----------|------|------|---------|
| Web → Device | `0` | `0` | Request full parameter state dump |
| Device → Web | `0` | `0` | Dump complete (sent after all dump messages) |

When the device receives this command it sends all 254 sound parameter values
(127 `FPS_CC` messages followed by 127 `FPS_CC2` messages) then terminates with
`F0 7D 7F 00 00 F7`.

Sequencer state (patterns, step data, mutes, BPM) is not included. Query it by
sending the appropriate `FPS_SEQ_CC` request sub-commands (`0x0F`, `0x19`, `0x1C`)
after enabling headless mode — the responses are automatically mirrored as SysEx.

---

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

  → send  F0 7D 2D 01 08 09 ... F7          (FPS_PARAM_QUERY_A: request Drum 1 range-A params)
  ← receive F0 7D 33 pn val pn val ... F7   (FPS_PARAM_READ_RESP_A: paramNr+value pairs)

  → send  F0 7D 2F 00 06 ... F7             (FPS_PARAM_QUERY_B: range-B params, encoded as pn-128)
  ← receive F0 7D 34 pn val pn val ... F7   (FPS_PARAM_READ_RESP_B: paramNr-128+value pairs)

... normal operation ...

  → send  F0 7D 01 00 64 F7       (FPS_CC: param 1 = 100)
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
- **Param query ordering.** `FPS_PARAM_QUERY_A/B` responses always have the same
  length as the request. Invalid or excluded paramNrs return `0`. The JS side
  stores the request list and correlates by position on receipt.
- **Mod targets are 15-bit.** Velo/LFO destinations (paramNrs 149–154, 167–172)
  are stored as `uint16_t` in a separate struct and are not accessible via
  `FPS_PARAM_QUERY_B`. Use `FPS_MOD_MATRIX_DUMP_REQ` for those.
- **Sequencer position.** Real-time step position (chase light) is not currently
  pushed proactively. This can be added by emitting `FPS_STEP_LED` from the
  sequencer tick when headless mode is on.
