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
const FPS_VOICE_DUMP         = 0x29;
const FPS_VOICE_DUMP_REQ     = 0x2A;
const FPS_MOD_MATRIX_DUMP    = 0x2B;
const FPS_MOD_MATRIX_DUMP_REQ = 0x2C;
const FPS_PARAM_QUERY_A      = 0x2D;  // inbound: paramNrs 1-126, raw bytes
const FPS_PARAM_QUERY_RESP_A = 0x2E;  // outbound (deprecated): values-only response, superseded by 0x33
const FPS_PARAM_QUERY_B      = 0x2F;  // inbound: paramNrs 128-242 (excl. 16-bit targets), sent as pn-128
const FPS_PARAM_QUERY_RESP_B = 0x30;  // outbound (deprecated): values-only response, superseded by 0x34
const FPS_PARAM_WRITE_A      = 0x31;  // inbound: [paramNr, value, ...] for paramNrs 1-126
const FPS_PARAM_WRITE_B      = 0x32;  // inbound: [paramNr-128, value, ...] for paramNrs 128-242 (excl. 16-bit targets)
const FPS_PARAM_READ_RESP_A  = 0x33;  // outbound: [paramNr, value, ...] pairs in response to FPS_PARAM_QUERY_A
const FPS_PARAM_READ_RESP_B  = 0x34;  // outbound: [paramNr-128, value, ...] pairs in response to FPS_PARAM_QUERY_B
const FPS_STATE_DUMP        = 0x7F;

// Param layout per voice for FPS_VOICE_DUMP — must match firmware fps_sendVoiceDump order.
// Numbers are paramNr (matching PARAMS keys). 'velo'/'lfo' are 2-byte target slots.
const VOICE_DUMP_LAYOUTS = [
    [1,8,9,20,82,83,134,37,43,128,191,49,50,62,221,70,74,78,137,143,88,94,102,108,215,115,121,155,161,173,179,185,197,203,209,229],   // Drum 1
    [2,10,11,21,84,85,135,38,44,129,192,51,52,63,222,71,75,79,138,144,89,95,103,109,216,116,122,156,162,174,180,186,198,204,210,230],  // Drum 2
    [3,12,13,22,86,87,136,39,45,130,193,53,54,64,223,72,76,80,139,145,90,96,104,110,217,117,123,157,163,175,181,187,199,205,211,231],  // Drum 3
    [4,14,15,27,28,68,40,46,131,194,55,56,65,224,73,77,81,140,146,91,99,105,111,218,118,124,158,164,176,182,188,200,206,212,232],      // Snare
    [6,16,17,23,24,29,30,31,32,41,47,132,195,57,58,66,225,69,141,147,92,100,106,112,219,119,125,159,165,177,183,189,201,207,213,233],  // Cymbal
    [7,18,19,25,26,33,34,35,36,42,48,133,196,59,60,61,67,226,142,148,93,101,107,113,220,120,126,160,166,178,184,190,202,208,214,234],  // Hat
];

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
        this._paramValues  = new Uint8Array(256);
        this._veloTargets  = new Uint16Array(6);
        this._lfoTargets   = new Uint16Array(6);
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
        this.onModMatrixDump    = null;  // (veloTargets, lfoTargets) called on incoming FPS_MOD_MATRIX_DUMP
        this.onParamRead        = null;  // (paramNrs, values) called on incoming FPS_PARAM_READ_RESP_A/B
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

    requestVoiceDumps() {
        for (let v = 0; v < 6; v++)
            setTimeout(() => this._send(FPS_VOICE_DUMP_REQ, v, 0x00), v * 20);
    }

    requestModMatrixDump() {
        this._send(FPS_MOD_MATRIX_DUMP_REQ, 0x00, 0x00);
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

    _sendBulk(cmd, payload) {
        if (!this.output) return;
        const msg = [SYSEX_START, FPS_MFR_ID, cmd, ...payload, SYSEX_END];
        console.log('MIDI out (bulk):', msg.map(b => b.toString(16).padStart(2,'0')).join(' '));
        this.output.send(msg);
    }

    sendVoiceDump(voiceNr) {
        if (voiceNr < 0 || voiceNr > 5) return;
        const layout = VOICE_DUMP_LAYOUTS[voiceNr];
        const payload = [voiceNr];
        for (const slot of layout)
            payload.push(this._paramValues[slot] || 0);
        this._sendBulk(FPS_VOICE_DUMP, payload);
    }

    // Send a param query for an arbitrary list of paramNrs.
    // The firmware responds with FPS_PARAM_QUERY_RESP containing one value per
    // paramNr in the same order, which fires onParamQuery(paramNrs, values).
    // Send a param query for an arbitrary list of paramNrs.
    // paramNrs 1-126 go via FPS_PARAM_QUERY_A (raw).
    // paramNrs 128-242 go via FPS_PARAM_QUERY_B (encoded as pn-128).
    // The two lists are sent as separate messages; onParamQuery fires once per response.
    sendParamQuery(paramNrs) {
        if (!paramNrs || paramNrs.length === 0) return;
        const a = paramNrs.filter(pn => pn >= 1 && pn <= 126).slice(0, 126);
        const b = paramNrs.filter(pn => pn >= 128 && pn <= 242).slice(0, 126);
        if (a.length > 0) this._sendBulk(FPS_PARAM_QUERY_A, a);
        if (b.length > 0) this._sendBulk(FPS_PARAM_QUERY_B, b.map(pn => pn - 128));
    }

    // Convenience: query all params for one voice using the existing layout tables.
    sendVoiceParamQuery(voiceNr) {
        if (voiceNr < 0 || voiceNr > 5) return;
        this.sendParamQuery(VOICE_DUMP_LAYOUTS[voiceNr]);
    }

    // Write an arbitrary set of paramNr→value pairs to the device.
    // paramNrs: array of param numbers; values: parallel array of values.
    // paramNrs 1-126 go via FPS_PARAM_WRITE_A; 128-242 (excl. 16-bit mod targets) via FPS_PARAM_WRITE_B.
    // 16-bit mod targets (149-154, 167-172) are silently ignored — use sendModMatrixDump for those.
    sendParamWrite(paramNrs, values) {
        if (!paramNrs || paramNrs.length === 0) return;
        const a = [], b = [];
        for (let i = 0; i < paramNrs.length; i++) {
            const pn = paramNrs[i], val = values[i] & 0x7F;
            if (pn >= 1 && pn <= 126) { a.push(pn, val); }
            else if (pn >= 128 && pn <= 242 &&
                     !(pn >= 149 && pn <= 154) && !(pn >= 167 && pn <= 172)) {
                b.push(pn - 128, val);
            }
        }
        if (a.length > 0) this._sendBulk(FPS_PARAM_WRITE_A, a);
        if (b.length > 0) this._sendBulk(FPS_PARAM_WRITE_B, b);
    }

    // Convenience: write all params for one voice using the existing layout tables.
    sendVoiceParamWrite(voiceNr, values) {
        if (voiceNr < 0 || voiceNr > 5) return;
        this.sendParamWrite(VOICE_DUMP_LAYOUTS[voiceNr], values);
    }

    _parseParamReadResp(payload, offset) {
        const paramNrs = [], values = [];
        for (let i = 0; i + 1 < payload.length; i += 2) {
            paramNrs.push(payload[i] + offset);
            values.push(payload[i + 1]);
        }
        this.onParamRead?.(paramNrs, values);
    }

    _parseModMatrixDump(payload) {
        if (payload.length < 24) return;
        const veloTargets = new Uint16Array(6);
        const lfoTargets  = new Uint16Array(6);
        for (let i = 0; i < 6; i++) {
            const lo = payload[i * 2];
            const hi = payload[i * 2 + 1];
            veloTargets[i] = ((hi & 0x01) << 7) | (lo & 0x7F);
        }
        for (let i = 0; i < 6; i++) {
            const lo = payload[12 + i * 2];
            const hi = payload[12 + i * 2 + 1];
            lfoTargets[i] = ((hi & 0x01) << 7) | (lo & 0x7F);
        }
        this._veloTargets.set(veloTargets);
        this._lfoTargets.set(lfoTargets);
        this.onModMatrixDump?.(veloTargets, lfoTargets);
    }

    _parseVoiceDump(payload) {
        const voiceNr = payload[0];
        if (voiceNr > 5) return;
        const layout = VOICE_DUMP_LAYOUTS[voiceNr];
        let i = 1;
        for (const slot of layout) {
            if (i >= payload.length) break;
            const value = payload[i++];
            this._paramValues[slot] = value;
            this.onParam?.(slot, value);
        }
    }

    _onMessage(data) {
        console.log('MIDI in:', Array.from(data).map(b => b.toString(16).padStart(2,'0')).join(' '));
        if (data.length < 6) return;
        if (data[0] !== SYSEX_START) return;
        if (data[1] !== FPS_MFR_ID) return;
        if (data[data.length - 1] !== SYSEX_END) return;

        const cmd = data[2];

        if (cmd === FPS_VOICE_DUMP) {
            this._parseVoiceDump(data.slice(3, data.length - 1));
            return;
        }

        if (cmd === FPS_MOD_MATRIX_DUMP) {
            this._parseModMatrixDump(data.slice(3, data.length - 1));
            return;
        }

        if (cmd === FPS_PARAM_READ_RESP_A) {
            this._parseParamReadResp(data.slice(3, data.length - 1), 0);
            return;
        }

        if (cmd === FPS_PARAM_READ_RESP_B) {
            this._parseParamReadResp(data.slice(3, data.length - 1), 128);
            return;
        }

        if (data.length !== 6) return;
        const d1 = data[3], d2 = data[4];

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
