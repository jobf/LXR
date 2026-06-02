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
#include "../globals.h"
#include "../Sequencer/sequencer.h"
#include "../DSPAudio/DrumVoice.h"
#include "../DSPAudio/Snare.h"
#include "../DSPAudio/CymbalVoice.h"
#include "../DSPAudio/HiHat.h"

uint8_t fps_mode = 0;

/* Dump state: 0=idle, 1-127=CC range, 128-254=CC2 range,
 * 255-260=LFO target phase (one per LFO), 261=send done signal */
static uint16_t fps_dumpIdx = 0;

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
    if (fps_dumpIdx == 0) return;

    static uint32_t fps_lastDumpTick = 0;
    if (systick_ticks - fps_lastDumpTick < FPS_DUMP_TICKS) return;
    fps_lastDumpTick = systick_ticks;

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
    } else {
        /* fps_dumpIdx == 261: all params and LFO targets sent, signal done */
        fps_sendSysEx(FPS_STATE_DUMP, 0, 0);
        fps_dumpIdx = 0;
        return;
    }

    fps_dumpIdx++;
}
