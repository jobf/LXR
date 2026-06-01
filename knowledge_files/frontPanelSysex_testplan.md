# LXR Headless SysEx — Test Plan

## Tooling

Any SysEx sender/monitor will work. Suggested options:

- **`amidi`** (Linux): `amidi -p hw:X,Y -S "F0 7D 00 01 F7"` to send;
  `amidi -p hw:X,Y -d` to monitor received bytes
- **`sendmidi` / `receivemidi`** (cross-platform CLI)
- **Web MIDI API** in Chrome/Edge with `sysex: true` permission
- **MIDI-OX**, **Pocket MIDI**, or any SysEx librarian

All tests assume LXR is powered on, firmware flashed, and MIDI in/out connected.

---

## 1. Prerequisites

- [ ] Firmware builds without errors
- [ ] `frontPanelSysex.c` / `.h` present in `src/MIDI/`
- [ ] Existing front panel operation works (knobs, buttons, sequencer)
- [ ] MIDI in and MIDI out both connected to test host

---

## 2. Headless Mode Toggle

### 2.1 Enable headless mode
Send: `F0 7D 00 01 F7`

Expected: no audible change, no crash. `headless_mode` is now `1` internally.
Verify by proceeding to test 5 (outbound mirroring will only work after this).

### 2.2 Disable headless mode
Send: `F0 7D 00 00 F7`

Expected: outbound SysEx responses cease (verify by running a query from test 5
and confirming nothing comes back on MIDI out).

### 2.3 Toggle multiple times
Send enable / disable / enable rapidly (5–10 times).

Expected: no crash, mode ends in whatever the last command set it to.

---

## 3. Inbound — Sound Parameters (HLS_CC)

Enable headless mode first (`F0 7D 00 01 F7`).

### 3.1 Single parameter change
Send: `F0 7D 01 58 7F F7`
- `cmd=0x01` (HLS_CC), `d1=0x58` (param 89 = VOL2, 0-based), `d2=0x7F` (max)

Expected: Voice 2 volume increases to maximum. Verify aurally by triggering
voice 2 with the sequencer running.

### 3.2 Parameter change to zero
Send: `F0 7D 01 58 00 F7`

Expected: Voice 2 volume drops to zero (silence on that voice).

Restore: `F0 7D 01 58 64 F7` (value = 100)

### 3.3 Filter frequency sweep
Send sequentially:
```
F0 7D 01 26 00 F7    (filter freq voice 1, param 0x26=38, value 0)
F0 7D 01 26 40 F7    (value 64)
F0 7D 01 26 7F F7    (value 127)
```

Expected: audible filter sweep on drum voice 1.

### 3.4 Waveform select (discrete values)
Send: `F0 7D 01 00 03 F7`
- `d1=0x00` = PAR_OSC_WAVE_DRUM1 (0-based), `d2=3`

Expected: drum 1 waveform changes. Verify on display or aurally.

### 3.5 All 127 CC params reachable
Send param 0 through 126 each with value `0x40`:
```
F0 7D 01 00 40 F7
F0 7D 01 01 40 F7
...
F0 7D 01 7E 40 F7
```

Expected: no crash throughout. Some params will produce audible changes.

---

## 4. Inbound — Extended Sound Parameters (HLS_CC2)

### 4.1 Filter drive
Send: `F0 7D 02 00 40 F7`
- `cmd=0x02` (HLS_CC2), `d1=0` (CC2_FILTER_DRIVE_1), `d2=64`

Expected: filter drive on voice 1 changes. Verify aurally with resonant filter.

### 4.2 LFO wave type
Send: `F0 7D 02 1A 02 F7`
- `d1=0x1A` (CC2_WAVE_LFO1 = 26), `d2=2`

Expected: LFO 1 waveform changes.

### 4.3 Boundary — offset 0 and offset 126
Send: `F0 7D 02 00 40 F7` and `F0 7D 02 7E 40 F7`

Expected: no crash at both boundaries.

---

## 5. Inbound — Sequencer Commands (HLS_SEQ_CC)

### 5.1 Run / Stop
Send: `F0 7D 03 01 01 F7`  (HLS_SEQ_CC, FRONT_SEQ_RUN_STOP=0x01, start)

Expected: sequencer starts.

Send: `F0 7D 03 01 00 F7`  (stop)

Expected: sequencer stops.

### 5.2 Set active track
Send: `F0 7D 03 15 03 F7`  (FRONT_SEQ_SET_ACTIVE_TRACK=0x15, track 3)

Expected: track 3 becomes active. Verify: if headless mode on, should receive
back rotation and transpose values for track 3 (two HLS_SEQ_CC responses).

### 5.3 Mute / Unmute track
Send: `F0 7D 03 09 02 F7`  (mute track 2)

Expected: track 2 goes silent.

Send: `F0 7D 03 0A 02 F7`  (unmute track 2)

Expected: track 2 resumes.

### 5.4 Set shown pattern
Send: `F0 7D 03 1A 03 F7`  (pattern 3)

Expected: shown pattern changes to 3 (visible on display / LED grid).

### 5.5 Record mode
Send: `F0 7D 03 1B 01 F7`  (record on)

Expected: record mode activates.

Send: `F0 7D 03 1B 00 F7`  (record off)

### 5.6 Clear track
Send: `F0 7D 03 1F 00 F7`  (clear track 0 on shown pattern)

Expected: all steps on track 0 cleared. Verify on LED grid.

### 5.7 Track length
Set active track to 0 first (`F0 7D 03 15 00 F7`), then:

Send: `F0 7D 03 26 07 F7`  (FRONT_SEQ_TRACK_LENGTH=0x26, length 7)

Expected: track 0 length changes to 7 steps.

### 5.8 Shuffle
Send: `F0 7D 03 25 40 F7`  (FRONT_SEQ_SHUFFLE=0x25, value 64)

Expected: shuffle amount changes. Verify aurally.

---

## 6. Inbound — BPM (HLS_SET_BPM)

### 6.1 Set specific BPM
BPM 120 = `0x78` = `d1=120, d2=0` (fits in 7 bits, high bits zero):

Send: `F0 7D 04 78 00 F7`

Expected: BPM changes to 120. Verify on display.

### 6.2 BPM above 127 (requires both bytes)
BPM 140 = `0x8C` = 128+12. `d1 = 140 & 0x7F = 12`, `d2 = 140 >> 7 = 1`:

Send: `F0 7D 04 0C 01 F7`

Expected: BPM changes to 140.

### 6.3 External sync
Send: `F0 7D 04 00 00 F7`  (BPM = 0 → ext sync)

Expected: device switches to external MIDI clock sync.

---

## 7. Inbound — Step Editing

### 7.1 Toggle main step
Set shown pattern 0, voice 0:
`d1 = (voice=0 << 4) | (pattern=0) = 0x00`
`d2 = step 4 toggle = 0x04`

Send: `F0 7D 09 00 04 F7`

Expected: main step 4 on voice 0 pattern 0 toggles. Verify on LED grid.

### 7.2 Force main step ON
`d2 = 0x40 | step` (bit 6 = force on):

Send: `F0 7D 09 00 44 F7`  (force step 4 ON)

Expected: step 4 is lit regardless of previous state.

### 7.3 Toggle sub-step
Send: `F0 7D 08 00 10 F7`  (HLS_STEP_CC, voice 0 / pattern 0, sub-step 16)

Expected: sub-step 16 toggles.

### 7.4 Request step parameters
Set active track to 0, then:

Send: `F0 7D 03 0F 00 F7`  (FRONT_SEQ_REQUEST_STEP_PARAMS, step 0)

Expected (with headless mode on): receive back 7 SysEx messages:
- `HLS_SEQ_CC` + FRONT_SEQ_VOLUME + value
- `HLS_SEQ_CC` + FRONT_SEQ_NOTE + value
- `HLS_SEQ_CC` + FRONT_SEQ_PROB + value
- `HLS_SET_P1_DEST` + hi + lo
- `HLS_SET_P1_VAL` + hi + lo
- `HLS_SET_P2_DEST` + hi + lo
- `HLS_SET_P2_VAL` + hi + lo

### 7.5 Set step note
Send: `F0 7D 03 13 3C F7`  (FRONT_SEQ_NOTE=0x13, note 60 = middle C)

Expected: current step note changes to 60.

### 7.6 Set step volume
Send: `F0 7D 03 12 60 F7`  (FRONT_SEQ_VOLUME=0x12, value 96)

Expected: current step volume changes.

---

## 8. Outbound — State Dump

Enable headless mode first.

### 8.1 Request dump
Send: `F0 7D 7F 00 00 F7`

Expected on MIDI out:
- 127 messages with `cmd=0x01` (HLS_CC), `d1` = `0x00`–`0x7E`, `d2` = current value
- 127 messages with `cmd=0x02` (HLS_CC2), `d1` = `0x00`–`0x7E`, `d2` = current value
- Terminating `F0 7D 7F 00 00 F7`

Verify: count = 254 parameter messages + 1 done message = 255 total.

### 8.2 Dump reflects current state
Change a parameter: `F0 7D 01 58 7F F7` (VOL2 = 127)

Request dump: `F0 7D 7F 00 00 F7`

Expected: in the dump output, the message `F0 7D 01 58 7F F7` should appear
(param 0x58, value 0x7F).

### 8.3 Dump while sequencer running
Start sequencer, request dump.

Expected: dump completes without corruption or crash. Sequencer continues running.

---

## 9. Outbound — Query Response Mirroring

Enable headless mode. In each case, verify the mirrored SysEx arrives on MIDI out.

### 9.1 Pattern params query
Send: `F0 7D 03 1C 00 F7`  (FRONT_SEQ_REQUEST_PATTERN_PARAMS)

Expected on MIDI out:
- `F0 7D 03 1D <changeBar> F7`  (HLS_SEQ_CC, FRONT_SEQ_SET_PAT_BEAT)
- `F0 7D 03 1E <nextPattern> F7`  (HLS_SEQ_CC, FRONT_SEQ_SET_PAT_NEXT)

### 9.2 Euklid params query
Set active track to 2: `F0 7D 03 15 02 F7`

Send: `F0 7D 03 19 02 F7`  (FRONT_SEQ_REQUEST_EUKLID_PARAMS, track 2)

Expected on MIDI out: 5 HLS_SEQ_CC messages covering length, steps, rotation,
substep rotation, track scale.

### 9.3 Active track query
Send: `F0 7D 03 15 01 F7`  (set active track 1)

Expected on MIDI out:
- `F0 7D 03 34 <rotation> F7`  (track rotation)
- `F0 7D 03 43 <transpose> F7`  (transpose amount)

### 9.4 Step params query
Send: `F0 7D 03 0F 00 F7`  (request step 0 params)

Expected on MIDI out: 7 SysEx messages (see test 7.4).

---

## 10. Outbound — LED Mirroring

Enable headless mode.

### 10.1 Track LED update on track select
Send: `F0 7D 03 15 00 F7`  (set active track 0)

Followed by a LED query (sent automatically after track select in frontPanelParser):

Expected on MIDI out: `HLS_STEP_LED` messages with `d1=0x40`–`0x43`
(FRONT_LED_SEQ_MAIN_ONE through FOUR) each containing the 4-bit step active
state for that row.

### 10.2 Step LED on main step toggle
Send: `F0 7D 09 00 04 F7`  (toggle main step 4, voice 0, pattern 0)

If step becomes active, expected on MIDI out:
`F0 7D 0F 02 20 F7`  (`HLS_STEP_LED`, FRONT_LED_SEQ_BUTTON, `stepNr*8=32`)

---

## 11. Regression — Existing Behaviour Unchanged

These tests confirm the new code breaks nothing.

### 11.1 Front panel still works with headless mode OFF
Ensure headless mode is disabled (`F0 7D 00 00 F7`).

Turn physical knobs and press buttons — all should work as before.

### 11.2 Front panel still works with headless mode ON
Enable headless mode.

Physical front panel operations should continue to work. The only difference
is that outbound responses now also appear on MIDI out.

### 11.3 External MIDI CC still works
Send a standard MIDI CC message on the MIDI input (not SysEx), e.g.:
`B0 59 7F` (CC on channel 1, controller 89, value 127)

Expected: parameter updates as it did before this change. No interference from
the headless SysEx code.

### 11.4 Preset save/load (AVR SysEx) unaffected
Use the front panel to save and load a kit.

Expected: preset SysEx (between AVR and STM32 on the internal UART) is
unaffected. The headless SysEx accumulation buffer ignores these bytes since
they arrive on the front panel UART, not the MIDI UART.

### 11.5 MIDI clock sync unaffected
Connect a MIDI clock source.

Expected: sequencer syncs to clock normally. The SysEx parser correctly skips
realtime messages (`0xF8`) before accumulation.

---

## 12. Edge Cases

### 12.1 Truncated SysEx (no F7)
Send `F0 7D 01 58 7F` and leave it open (never send `F7`).

Send a normal MIDI CC immediately after: `B0 59 40`.

Expected: the MIDI CC is processed normally. The SysEx buffer is abandoned when
the new status byte resets the parser state.

### 12.2 Wrong manufacturer ID
Send: `F0 41 01 58 7F F7`  (mfr ID `0x41`, not `0x7D`)

Expected: no action, no crash. The dispatch check silently ignores it.

### 12.3 Unknown command byte
Send: `F0 7D 7E 00 00 F7`  (`cmd=0x7E`, not a defined HLS_* value)

Expected: no action, no crash.

### 12.4 SysEx during sequencer playback
Start the sequencer, then send a rapid stream of parameter change messages.

Expected: no crash, no audio glitches caused by SysEx processing.

### 12.5 State dump with headless mode disabled
Send `F0 7D 7F 00 00 F7` without first enabling headless mode.

Expected: no response on MIDI out (the dump calls `headless_sendSysEx` which
checks `headless_mode` internally... actually confirm: `headless_sendStateDump`
does not guard on `headless_mode`, so the dump IS sent. Document actual
observed behaviour here.)

> **Note:** `headless_sendStateDump` is called from `headless_dispatchSysEx`
> which does not check `headless_mode` — the dump fires regardless. This may
> be the desired behaviour (dump is always a valid query). Verify and update
> the docs if a guard is wanted.

---

## 13. Pass Criteria Summary

| # | Area | Pass condition |
|---|------|----------------|
| 2 | Mode toggle | Enable/disable without crash |
| 3 | HLS_CC | Audible/visible parameter changes |
| 4 | HLS_CC2 | Audible/visible parameter changes |
| 5 | HLS_SEQ_CC | Sequencer responds to all tested sub-commands |
| 6 | HLS_SET_BPM | BPM changes to correct value |
| 7 | Step editing | Steps toggle, step params readable |
| 8 | State dump | 255 SysEx messages received, values reflect current state |
| 9 | Query mirror | All query responses appear on MIDI out when headless |
| 10 | LED mirror | LED state SysEx emitted on step/track changes |
| 11 | Regression | Physical panel, external CC, preset save/load, clock all unaffected |
| 12 | Edge cases | No crash on malformed or unexpected SysEx |
