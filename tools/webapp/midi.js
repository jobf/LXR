// FPS SysEx constants
const FPS_MFR_ID    = 0x7D;
const FPS_MODE      = 0x00;
const FPS_CC        = 0x01;
const FPS_CC2       = 0x02;
const FPS_SEQ_CC    = 0x03;
const FPS_SET_BPM   = 0x04;
const FPS_LFO_TARGET    = 0x05;
const FPS_VELO_TARGET   = 0x06;
const FPS_TRACK_LEN     = 0x10;
const FPS_MIDI_CHAN      = 0x11;
const FPS_STEP_ON          = 0x12;
const FPS_STEP_OFF         = 0x13;
const FPS_STEP_DUMP_REQ    = 0x14;
const FPS_STEP_STATE       = 0x15;
const FPS_STEP_SELECT      = 0x16;
const FPS_STEP_PARAM_SET   = 0x17;
const FPS_STEP_PARAM_STATE = 0x18;
const FPS_SUBSTEP_ON       = 0x19;
const FPS_SUBSTEP_OFF      = 0x1A;
const FPS_SUBSTEP_DUMP_REQ = 0x1B;
const FPS_SUBSTEP_STATE    = 0x1C;
const FPS_EUKLID_SET        = 0x1D;
const FPS_EUKLID_STATE      = 0x1E;
const FPS_TRACK_PARAM_SET   = 0x1F;
const FPS_TRACK_PARAM_STATE = 0x20;
const FPS_SOM_FREQ          = 0x21;
const FPS_GLOB_CC           = 0x22;
const FPS_ROLL_ON_OFF       = 0x23;
const FPS_CLEAR_TRACK        = 0x24;
const FPS_COPY_TRACK         = 0x25;
const FPS_COPY_PATTERN       = 0x26;
const FPS_COPY_TRACK_PATTERN = 0x27;
const FPS_CLEAR_AUTOM        = 0x28;
const FPS_STATE_DUMP        = 0x7F;

const FRONT_GLOB_FETCH        = 0x01;
const FRONT_GLOB_FOLLOW       = 0x02;
const FRONT_GLOB_SCREENSAVER  = 0x03;
const FRONT_GLOB_SHIFT_MODE   = 0x04;
const FRONT_GLOB_LOAD_PERF    = 0x05;

const SYSEX_START = 0xF0;
const SYSEX_END   = 0xF7;

class FPSMidi {
    constructor() {
        this.access = null;
        this.input = null;
        this.output = null;
        this.onParam = null;       // (paramNr, value) called on incoming FPS_CC/CC2
        this.onLfoTarget  = null;   // (lfoNr, dest) called on incoming FPS_LFO_TARGET (lfoNr 0-based)
        this.onVeloTarget = null;   // (voiceNr, dest) called on incoming FPS_VELO_TARGET (voiceNr 0-based)
        this.onSeqCC = null;       // (subCmd, d2) called on incoming FPS_SEQ_CC
        this.onBpm = null;         // (bpm) called on incoming FPS_SET_BPM
        this.onTrackLen = null;    // (trackNr, length) called on incoming FPS_TRACK_LEN
        this.onMidiChan = null;    // (trackNr, channel) called on incoming FPS_MIDI_CHAN (channel 0=off)
        this.onStepState    = null;  // (voice, pat, stepNr, on) called on incoming FPS_STEP_STATE
        this.onStepParam    = null;  // (fieldId, value) called on incoming FPS_STEP_PARAM_STATE
        this.onSubStepState = null;  // (subStepInGroup, active) called on incoming FPS_SUBSTEP_STATE
        this.onEuklidState      = null;  // (trackNr, paramType, value) called on incoming FPS_EUKLID_STATE
        this.onTrackParamState  = null;  // (trackNr, paramType, value) called on incoming FPS_TRACK_PARAM_STATE
        this.onSomFreq          = null;  // (trackNr, freq) called on incoming FPS_SOM_FREQ
        this.onGlobCC           = null;  // (subCmd, value) called on incoming FPS_GLOB_CC
        this.onDumpDone         = null;  // () called when FPS_STATE_DUMP done arrives
        this.onConnectionChange = null;
    }

    async init() {
        try {
            this.access = await navigator.requestMIDIAccess({ sysex: true });
            this.access.onstatechange = () => this.onConnectionChange?.();
            return true;
        } catch (e) {
            console.error('MIDI access denied:', e);
            return false;
        }
    }

    inputs() {
        return [...this.access.inputs.values()];
    }

    outputs() {
        return [...this.access.outputs.values()];
    }

    connect(inputId, outputId) {
        if (this.input) this.input.onmidimessage = null;

        this.input  = this.access.inputs.get(inputId)  ?? null;
        this.output = this.access.outputs.get(outputId) ?? null;

        if (this.input) {
            this.input.onmidimessage = (e) => this._onMessage(e.data);
        }

        return !!(this.input && this.output);
    }

    disconnect() {
        if (this.input) this.input.onmidimessage = null;
        this.input = null;
        this.output = null;
    }

    enableHeadless() {
        this._send(FPS_MODE, 0x01, 0x00);
    }

    disableHeadless() {
        this._send(FPS_MODE, 0x00, 0x00);
    }

    requestDump() {
        this._send(FPS_STATE_DUMP, 0x00, 0x00);
    }

    // Send a param change. paramNr is 1-based (matches ParamEnums).
    setParam(paramNr, value) {
        if (paramNr < 1 || paramNr > 254) return;
        value = Math.max(0, Math.min(127, value));
        if (paramNr <= 127) {
            this._send(FPS_CC, paramNr, value);
        } else {
            this._send(FPS_CC2, paramNr - 128, value);
        }
    }

    // lfoNr is 0-based (0=LFO1..5=LFO6), dest is the global modTarget paramNr.
    setLfoTarget(lfoNr, dest) {
        this._send(FPS_LFO_TARGET,
                   ((lfoNr & 0x3F) << 1) | ((dest >> 7) & 0x01),
                   dest & 0x7F);
    }

    // voiceNr is 0-based (0-5), dest is the modTarget paramNr.
    setVeloTarget(voiceNr, dest) {
        this._send(FPS_VELO_TARGET,
                   ((voiceNr & 0x3F) << 1) | ((dest >> 7) & 0x01),
                   dest & 0x7F);
    }

    setBpm(bpm) {
        bpm = Math.max(0, Math.min(16383, bpm));
        this._send(FPS_SET_BPM, bpm & 0x7F, (bpm >> 7) & 0x7F);
    }

    runStop(run) {
        this._send(FPS_SEQ_CC, 0x01, run ? 1 : 0);
    }

    seqCC(subCmd, data) {
        this._send(FPS_SEQ_CC, subCmd & 0x7F, data & 0x7F);
    }

    globCC(subCmd, data) {
        this._send(FPS_GLOB_CC, subCmd & 0x7F, data & 0x7F);
    }

    muteTrack(trackNr, muted) {
        this._send(FPS_SEQ_CC, muted ? 0x09 : 0x0a, trackNr & 0x7F);
    }

    setTrackLen(trackNr, length) {
        this._send(FPS_TRACK_LEN, trackNr & 0x7F, length & 0x7F);
    }

    // voice: 0-6, pat: 0-7, stepNr: 0-15
    stepOn(voice, pat, stepNr) {
        this._send(FPS_STEP_ON, ((voice & 0x07) << 3) | (pat & 0x07), stepNr & 0x0F);
    }

    stepOff(voice, pat, stepNr) {
        this._send(FPS_STEP_OFF, ((voice & 0x07) << 3) | (pat & 0x07), stepNr & 0x0F);
    }

    requestStepDump(voice, pat) {
        this._send(FPS_STEP_DUMP_REQ, voice & 0x07, pat & 0x07);
    }

    // Select a sub-step (0-127) for param editing; firmware responds with 11 FPS_STEP_PARAM_STATE messages.
    selectStep(voice, pat, stepNr) {
        this._send(FPS_STEP_SELECT, ((voice & 0x07) << 3) | (pat & 0x07), stepNr & 0x7F);
    }

    // Set sub-step active flag (bit 7 of volume).
    subStepOn(voice, pat, stepNr) {
        this._send(FPS_SUBSTEP_ON, ((voice & 0x07) << 3) | (pat & 0x07), stepNr & 0x7F);
    }

    subStepOff(voice, pat, stepNr) {
        this._send(FPS_SUBSTEP_OFF, ((voice & 0x07) << 3) | (pat & 0x07), stepNr & 0x7F);
    }

    // Request 8 FPS_SUBSTEP_STATE messages for sub-steps mainStepNr*8 .. mainStepNr*8+7.
    requestSubStepDump(voice, pat, mainStepNr) {
        this._send(FPS_SUBSTEP_DUMP_REQ, ((voice & 0x07) << 3) | (pat & 0x07), mainStepNr & 0x0F);
    }

    // Set a Euclidean parameter. paramType: 0=length(1-16), 1=steps(1-16), 2=rotation(0-15), 3=substepRotation(0-15).
    setEuklid(trackNr, paramType, value) {
        this._send(FPS_EUKLID_SET, ((paramType & 0x03) << 3) | (trackNr & 0x07), value & 0x7F);
    }

    // Set a per-track param. paramType: 0=scale(0-7), 1=rotation(0-15), 2=transposeAmount(0-127), 3=transposeOnOff(0-1).
    setTrackParam(trackNr, paramType, value) {
        this._send(FPS_TRACK_PARAM_SET, ((paramType & 0x03) << 3) | (trackNr & 0x07), value & 0x7F);
    }

    // voice: 0-6, onOff: 0=off 1=on
    setRollOnOff(voice, onOff) {
        this._send(FPS_ROLL_ON_OFF, voice & 0x07, onOff ? 1 : 0);
    }

    clearTrack(trackNr) {
        this._send(FPS_CLEAR_TRACK, trackNr & 0x07, 0);
    }

    // Copies track within the currently shown pattern.
    copyTrack(srcTrack, dstTrack) {
        this._send(FPS_COPY_TRACK, srcTrack & 0x07, dstTrack & 0x07);
    }

    copyPattern(srcPat, dstPat) {
        this._send(FPS_COPY_PATTERN, srcPat & 0x07, dstPat & 0x07);
    }

    // Copies one track from the shown pattern into dstPat.
    copyTrackPattern(trackNr, dstPat) {
        this._send(FPS_COPY_TRACK_PATTERN, trackNr & 0x07, dstPat & 0x07);
    }

    // slot: 0=P1, 1=P2
    clearAutomation(voice, slot) {
        this._send(FPS_CLEAR_AUTOM, voice & 0x07, slot & 0x01);
    }

    // Set SOM freq for a specific track (write-only, no dump).
    setSomFreq(trackNr, freq) {
        this._send(FPS_SOM_FREQ, trackNr & 0x07, freq & 0x7F);
    }

    // Set a param on the currently selected step. fieldIds 0-10 per FPS_STEP_PARAM_STATE.
    setStepParam(fieldId, value) {
        this._send(FPS_STEP_PARAM_SET, fieldId & 0x7F, value & 0x7F);
    }

    // channel: 0=off, 1-16. trackNr: 0-6 per-track, 7=global.
    setMidiChan(trackNr, channel) {
        this._send(FPS_MIDI_CHAN, trackNr & 0x7F, channel & 0x7F);
    }

    setGlobalMidiChan(channel) {
        this._send(FPS_MIDI_CHAN, 0x07, channel & 0x7F);
    }

    // Sub-commands 0x52–0x58 address tracks 0–6 directly.
    setTrackNote(trackNr, note) {
        this._send(FPS_SEQ_CC, 0x52 + (trackNr & 0x07), note & 0x7F);
    }

    _send(cmd, d1, d2) {
        if (!this.output) return;
        const msg = [SYSEX_START, FPS_MFR_ID, cmd, d1, d2, SYSEX_END];
        console.log('MIDI out:', msg.map(b => b.toString(16).padStart(2,'0')).join(' '));
        this.output.send(msg);
    }

    _onMessage(data) {
        console.log('MIDI in:', Array.from(data).map(b => b.toString(16).padStart(2,'0')).join(' '));
        if (data.length !== 6) return;
        if (data[0] !== SYSEX_START) return;
        if (data[1] !== FPS_MFR_ID) return;
        if (data[5] !== SYSEX_END) return;

        const cmd = data[2], d1 = data[3], d2 = data[4];

        if (cmd === FPS_CC) {
            this.onParam?.(d1, d2);
        } else if (cmd === FPS_CC2) {
            this.onParam?.(d1 + 128, d2);
        } else if (cmd === FPS_LFO_TARGET) {
            const lfoNr = (d1 & 0xFE) >> 1;
            const dest  = ((d1 & 0x01) << 7) | d2;
            this.onLfoTarget?.(lfoNr, dest);
        } else if (cmd === FPS_VELO_TARGET) {
            const voiceNr = (d1 & 0xFE) >> 1;
            const dest    = ((d1 & 0x01) << 7) | d2;
            this.onVeloTarget?.(voiceNr, dest);
        } else if (cmd === FPS_SEQ_CC) {
            this.onSeqCC?.(d1, d2);
        } else if (cmd === FPS_SET_BPM) {
            this.onBpm?.(d1 | (d2 << 7));
        } else if (cmd === FPS_TRACK_LEN) {
            this.onTrackLen?.(d1, d2);
        } else if (cmd === FPS_MIDI_CHAN) {
            this.onMidiChan?.(d1, d2);
        } else if (cmd === FPS_STEP_PARAM_STATE) {
            this.onStepParam?.(d1, d2);
        } else if (cmd === FPS_STEP_STATE) {
            const voice  = (d1 >> 3) & 0x07;
            const pat    = d1 & 0x07;
            const stepNr = (d2 >> 1) & 0x0F;
            const on     = d2 & 0x01;
            this.onStepState?.(voice, pat, stepNr, on);
        } else if (cmd === FPS_SUBSTEP_STATE) {
            const subStepInGroup = (d2 >> 1) & 0x07;
            const active = d2 & 0x01;
            this.onSubStepState?.(subStepInGroup, active);
        } else if (cmd === FPS_EUKLID_STATE) {
            const trackNr   = d1 & 0x07;
            const paramType = (d1 >> 3) & 0x03;
            this.onEuklidState?.(trackNr, paramType, d2);
        } else if (cmd === FPS_TRACK_PARAM_STATE) {
            const trackNr   = d1 & 0x07;
            const paramType = (d1 >> 3) & 0x03;
            this.onTrackParamState?.(trackNr, paramType, d2);
        } else if (cmd === FPS_SOM_FREQ) {
            this.onSomFreq?.(d1, d2);
        } else if (cmd === FPS_GLOB_CC) {
            this.onGlobCC?.(d1, d2);
        } else if (cmd === FPS_STATE_DUMP && d1 === 0 && d2 === 0) {
            this.onDumpDone?.();
        }
    }
}
