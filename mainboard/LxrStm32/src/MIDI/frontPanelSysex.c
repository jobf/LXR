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

uint8_t fps_mode = 0;

//------------------------------------------------------
void fps_sendSysEx(uint8_t cmd, uint8_t d1, uint8_t d2)
{
    uart_sendMidiByte(SYSEX_START);
    uart_sendMidiByte(FPS_MFR_ID);
    uart_sendMidiByte(cmd);
    uart_sendMidiByte(d1);
    uart_sendMidiByte(d2);
    uart_sendMidiByte(SYSEX_END);
}

//------------------------------------------------------
void fps_mirror(uint8_t frontStatus, uint8_t d1, uint8_t d2)
{
    if (!fps_mode) return;

    uint8_t cmd;
    switch (frontStatus)
    {
        case FRONT_STEP_LED_STATUS_BYTE: cmd = FPS_STEP_LED;    break;
        case FRONT_SEQ_CC:               cmd = FPS_SEQ_CC;      break;
        case FRONT_SET_P1_DEST:          cmd = FPS_SET_P1_DEST; break;
        case FRONT_SET_P2_DEST:          cmd = FPS_SET_P2_DEST; break;
        case FRONT_SET_P1_VAL:           cmd = FPS_SET_P1_VAL;  break;
        case FRONT_SET_P2_VAL:           cmd = FPS_SET_P2_VAL;  break;
        default: return;
    }
    fps_sendSysEx(cmd, d1, d2);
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
    uint16_t i;

    /* CC sound params (indices 1-127 in midiParser_originalCcValues).
     * d1 is 0-based param number (i-1) matching front panel encoding. */
    for (i = 1; i < 128; i++)
        fps_sendSysEx(FPS_CC, (uint8_t)(i - 1), midiParser_originalCcValues[i]);

    /* CC2 extended params (indices 128-254).
     * d1 is 0-based offset from 128 (i-128). */
    for (i = 128; i < 255; i++)
        fps_sendSysEx(FPS_CC2, (uint8_t)(i - 128), midiParser_originalCcValues[i]);

    /* Signal that the dump is complete */
    fps_sendSysEx(FPS_STATE_DUMP, 0, 0);
}
