/*
 * frontPanelSysex.c
 *
 * See frontPanelSysex.h for protocol description.
 */

#include "frontPanelSysex.h"
#include "Uart.h"
#include "MidiMessages.h"
#include "MidiParser.h"
#include "frontPanelParser.h"
#include "../Hardware/USB/usb_manager.h"
#include "../Hardware/TriggerOut.h"
#include "../globals.h"
#include "../Sequencer/sequencer.h"
#include "../DSPAudio/DrumVoice.h"
#include "../DSPAudio/Snare.h"
#include "../DSPAudio/CymbalVoice.h"
#include "../DSPAudio/HiHat.h"

uint8_t fps_mode = 0;

/* Dump state: 0=idle, 1-127=CC range, 128-254=CC2 range,
 * 255-260=LFO targets (one per LFO), 261-293=global state, 294=send done signal */
static uint16_t fps_dumpIdx = 0;

/* Step dump state: voice/pat to dump, next step to send (0-15), 0xFF=idle */
static uint8_t fps_stepDumpVoice = 0;
static uint8_t fps_stepDumpPat   = 0;
static uint8_t fps_stepDumpStep  = 0xFF;

static uint8_t fps_prescalerToIndex(uint8_t pre)
{
    switch (pre) {
        case PRE_1_PPQ:  return 0;
        case PRE_4_PPQ:  return 1;
        case PRE_8_PPQ:  return 2;
        case PRE_16_PPQ: return 3;
        case PRE_32_PPQ: return 4;
        default:         return 1;
    }
}

//------------------------------------------------------
void fps_sendSysEx(uint8_t cmd, uint8_t d1, uint8_t d2)
{
    /* DIN MIDI */
    uart_sendMidiByte(SYSEX_START);
    uart_sendMidiByte(FPS_MFR_ID);
    uart_sendMidiByte(cmd);
    uart_sendMidiByte(d1);
    uart_sendMidiByte(d2);
    uart_sendMidiByte(SYSEX_END);

    /* USB MIDI: pack as two 4-byte USB MIDI event packets.
     * Packet 1 — CIN 0x04 (SysEx start): F0 MFR cmd
     * Packet 2 — CIN 0x07 (SysEx end, 3 bytes): d1 d2 F7 */
    usb_sendByte(0x04);
    usb_sendByte(SYSEX_START);
    usb_sendByte(FPS_MFR_ID);
    usb_sendByte(cmd);
    usb_sendByte(0x07);
    usb_sendByte(d1);
    usb_sendByte(d2);
    usb_sendByte(SYSEX_END);
}

//------------------------------------------------------
void fps_dispatchSysEx(uint8_t cmd, uint8_t d1, uint8_t d2)
{
    if (cmd == FPS_MODE)
    {
        fps_mode = d1 ? 1 : 0;
        return;
    }

    if (cmd == FPS_STATE_DUMP)
    {
        if (!seq_voicesLoading)
            fps_sendStateDump();
        return;
    }

    uint8_t status;
    switch (cmd)
    {
        case FPS_CC:           status = MIDI_CC;                   break;
        case FPS_CC2:          status = FRONT_CC_2;                break;
        case FPS_SEQ_CC:       status = FRONT_SEQ_CC;              break;
        case FPS_SET_BPM:      status = FRONT_SET_BPM;             break;
        case FPS_LFO_TARGET:   status = FRONT_CC_LFO_TARGET;       break;
        case FPS_VELO_TARGET:  status = FRONT_CC_VELO_TARGET;      break;
        case FPS_MACRO_TARGET: status = FRONT_CC_MACRO_TARGET;     break;
        case FPS_STEP_CC:      status = FRONT_STEP_CC;             break;
        case FPS_MAIN_STEP_CC: status = FRONT_MAIN_STEP_CC;        break;
        case FPS_SET_P1_DEST:  status = FRONT_SET_P1_DEST;         break;
        case FPS_SET_P2_DEST:  status = FRONT_SET_P2_DEST;         break;
        case FPS_SET_P1_VAL:   status = FRONT_SET_P1_VAL;          break;
        case FPS_SET_P2_VAL:   status = FRONT_SET_P2_VAL;          break;
        case FPS_ARM_AUTOM:    status = FRONT_ARM_AUTOMATION_STEP; break;
        case FPS_TRACK_LEN:
            /* set active track then set length — two dispatches, no fall-through */
            frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_SET_ACTIVE_TRACK, d1);
            frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_TRACK_LENGTH, d2);
            return;
        case FPS_MIDI_CHAN:
            /* d1=trackNr(0-7), d2=channel(0=off, 1-16) — re-encode for nibble handler */
            if (d2 == 0)
                frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_MIDI_CHAN_OFF, d1);
            else
                frontParser_dispatchMsg(FRONT_SEQ_CC, FRONT_SEQ_MIDI_CHAN, ((d1 & 0x07) << 4) | ((d2 - 1) & 0x0F));
            return;
        case FPS_STEP_ON:
        case FPS_STEP_OFF:
            seq_setMainStep(d1 & 0x07, (d1 >> 3) & 0x07, d2, cmd == FPS_STEP_ON ? 1 : 0);
            return;
        case FPS_STEP_DUMP_REQ:
            fps_stepDumpVoice = d1 & 0x07;
            fps_stepDumpPat   = d2 & 0x07;
            fps_stepDumpStep  = 0;
            return;
        default:               return;
    }

    frontParser_dispatchMsg(status, d1, d2);
}

//------------------------------------------------------
void fps_sendStateDump(void)
{
    /* Flush any voices whose params are cached but not yet applied, so the
     * shadow copy (midiParser_originalCcValues) reflects the current preset. */
    for (uint8_t v = 0; v < 7; v++) {
        if (seq_newVoiceAvailable & (1 << v)) {
            frontParser_uncacheVoice(v);
            seq_newVoiceAvailable &= ~(1 << v);
        }
    }
    fps_dumpIdx = 1;
}

/* SysTick runs at 4000 Hz (0.25 ms/tick). USB IN polls at 1 ms intervals.
 * Sending faster than one message per USB frame causes usb_flushMidi() to
 * cancel in-flight DMA transfers before the host can read them, dropping
 * dump messages. Wait at least 4 ticks (1 ms) between sends. */
#define FPS_DUMP_TICKS 4

//------------------------------------------------------
void fps_tick(void)
{
    if (fps_dumpIdx == 0 && fps_stepDumpStep > 15) return;

    static uint32_t fps_lastDumpTick = 0;
    if (systick_ticks - fps_lastDumpTick < FPS_DUMP_TICKS) return;
    fps_lastDumpTick = systick_ticks;

    /* State dump takes priority; step dump runs after it finishes */
    if (fps_dumpIdx == 0) {
        uint8_t on = (seq_patternSet.seq_mainSteps[fps_stepDumpPat][fps_stepDumpVoice] >> fps_stepDumpStep) & 1;
        fps_sendSysEx(FPS_STEP_STATE,
                      (fps_stepDumpVoice << 3) | fps_stepDumpPat,
                      (uint8_t)((fps_stepDumpStep << 1) | on));
        if (++fps_stepDumpStep > 15)
            fps_stepDumpStep = 0xFF;
        return;
    }

    if (fps_dumpIdx <= 127) {
        fps_sendSysEx(FPS_CC,
                      (uint8_t)(fps_dumpIdx - 1),
                      midiParser_originalCcValues[fps_dumpIdx]);
    } else if (fps_dumpIdx <= 254) {
        fps_sendSysEx(FPS_CC2,
                      (uint8_t)(fps_dumpIdx - 128),
                      midiParser_originalCcValues[fps_dumpIdx]);
    } else if (fps_dumpIdx <= 260) {
        /* LFO target phase: emit one FPS_LFO_TARGET per LFO (indices 255-260 → lfoNr 0-5) */
        uint8_t lfoNr = (uint8_t)(fps_dumpIdx - 255);
        uint16_t dest;
        switch (lfoNr) {
            case 0: dest = voiceArray[0].lfo.modTarget.destination; break;
            case 1: dest = voiceArray[1].lfo.modTarget.destination; break;
            case 2: dest = voiceArray[2].lfo.modTarget.destination; break;
            case 3: dest = snareVoice.lfo.modTarget.destination;    break;
            case 4: dest = cymbalVoice.lfo.modTarget.destination;   break;
            default: dest = hatVoice.lfo.modTarget.destination;     break;
        }
        fps_sendSysEx(FPS_LFO_TARGET,
                      (uint8_t)((lfoNr << 1) | ((dest >> 7) & 0x01)),
                      (uint8_t)(dest & 0x7F));
    } else if (fps_dumpIdx == 261) {
        uint16_t bpm = seq_getBpm();
        fps_sendSysEx(FPS_SET_BPM, (uint8_t)(bpm & 0x7F), (uint8_t)((bpm >> 7) & 0x7F));
    } else if (fps_dumpIdx == 262) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_ROUTING,      midiParser_getRouting());
    } else if (fps_dumpIdx == 263) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_TX_FILTER,    (midiParser_txRxFilter >> 4) & 0x0F);
    } else if (fps_dumpIdx == 264) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_MIDI_RX_FILTER,    midiParser_txRxFilter & 0x0F);
    } else if (fps_dumpIdx == 265) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_BAR_RESET_MODE,    seq_resetBarOnPatternChange);
    } else if (fps_dumpIdx == 266) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_PC_TIME_MODE,      switchOnNextStep);
    } else if (fps_dumpIdx == 267) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_GATE_MODE, trigger_isGateModeOn());
    } else if (fps_dumpIdx == 268) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_IN_PPQ,    fps_prescalerToIndex(trigger_prescalerClockInput));
    } else if (fps_dumpIdx == 269) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_OUT1_PPQ,  fps_prescalerToIndex(trigger_dividerClockOut1));
    } else if (fps_dumpIdx == 270) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRIGGER_OUT2_PPQ,  fps_prescalerToIndex(trigger_dividerClockOut2));
    } else if (fps_dumpIdx == 271) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SHUFFLE,           seq_getShuffleRaw());
    } else if (fps_dumpIdx == 272) {
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_SET_QUANT,         seq_getQuantisation());
    } else if (fps_dumpIdx <= 279) {
        /* MIDI channels: indices 273-279 → tracks 0-6 */
        uint8_t t  = (uint8_t)(fps_dumpIdx - 273);
        fps_sendSysEx(FPS_MIDI_CHAN, t, midi_MidiChannels[t]);
    } else if (fps_dumpIdx <= 286) {
        /* MIDI notes: indices 280-286 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 280);
        fps_sendSysEx(FPS_SEQ_CC, FRONT_SEQ_TRACK_NOTE1 + t, midi_NoteOverride[t]);
    } else if (fps_dumpIdx <= 293) {
        /* Track lengths: indices 287-293 → tracks 0-6 */
        uint8_t t = (uint8_t)(fps_dumpIdx - 287);
        fps_sendSysEx(FPS_TRACK_LEN, t, seq_getTrackLength(t));
    } else {
        /* fps_dumpIdx == 294: all state sent, signal done */
        fps_sendSysEx(FPS_STATE_DUMP, 0, 0);
        fps_dumpIdx = 0;
        return;
    }

    fps_dumpIdx++;
}
