const midi = new FPSMidi();
const state = new Uint8Array(255); // index 0 unused, 1-254

// slider elements keyed by param number
const sliders = {};

// select elements keyed by param number (enum / veloTarget / modTarget)
const selects = {};

// toggle button elements keyed by param number
const toggles = {};

// modTarget select elements keyed by lfoNr (1-6)
const modTargetSelects = {};

// SEQ_CC elements keyed by sub-command byte
const seqSliders  = {};
const seqToggles  = {};
const seqSelects  = {};

// GLOB_CC toggle buttons keyed by sub-command byte
const globToggles = {};

// SOM freq state
const somFreqValues = new Array(7).fill(0);
let somFreqSel  = null;
let somFreqInp  = null;
let somFreqDisp = null;

// per-track table elements (index 0-6)
const trackMuteBtns   = [];
const trackLenInputs  = [];
const trackChanSels   = [];
const trackNoteInputs = [];
const trackRollBtns   = [];

// step editor state: stepGrid[voice][pat][step] = 0|1
const stepGrid = Array.from({length: 7}, () =>
    Array.from({length: 8}, () => new Uint8Array(16)));

// step button elements: stepBtns[step] (for currently displayed voice+pat)
const stepBtns = [];
let stepEditorVoice         = 0;
let stepEditorPat           = 0;
let stepEditorSelectedStep  = null;

// Euclidean params per track: [trackNr][paramType] (0=length, 1=steps, 2=rotation, 3=substepRotation)
const euklidParams = Array.from({length: 7}, () => new Uint8Array(4));

// Per-track params: [trackNr][paramType] (0=scale, 1=rotation, 2=transposeAmount)
const trackParams = Array.from({length: 7}, () => new Uint8Array(3));

// Roll skip-first toggle (ROLL_MODE_FIRST_ON/OFF — separate from roll mode slider)
let skipFirstRollBtn = null;

// Euclidean UI refs (set in buildEuklidSection)
let euklidTrackSel = null;
const euklidSliders = []; // [paramType] = {input, display}

// Track params UI refs (set in buildTrackParamsSection)
let trackParamTrackSel = null;
const trackParamSliders = []; // [paramType] = {input, display}

// sub-step editor state (8 sub-steps for the currently selected main step)
const subStepActive  = new Uint8Array(8); // active flags for current main step's sub-steps
const subStepBtns    = [];               // 8 sub-step button elements (set in buildStepSection)
let selectedSubStepNr = 0;              // which sub-step within the main step is selected (0-7)

// fieldIds 0-10: note, vol_val, vol_active, prob_val, prob_skip, p1nr_lo, p1nr_hi, p1val, p2nr_lo, p2nr_hi, p2val
const selectedStepParams = new Uint8Array(11);

// Detail panel DOM refs (set once in buildStepSection)
let detailPanel      = null;
let detailStepLabel  = null;
let detailNoteInput  = null;
let detailVolSlider  = null, detailVolActive   = null;
let detailProbSlider = null, detailProbSkip    = null;
let detailP1DestSel  = null, detailP1ValSlider = null;
let detailP2DestSel  = null, detailP2ValSlider = null;

// pending slider sends (throttle to ~20ms per param)
const pending = {};

function paramSend(paramNr, value) {
    if (paramNr >= 167 && paramNr <= 172) {
        midi.setLfoTarget(paramNr - 167, value);
    } else {
        midi.setParam(paramNr, value);
    }
}

function sendThrottled(paramNr, value) {
    state[paramNr] = value;
    if (pending[paramNr]) return;
    pending[paramNr] = true;
    requestAnimationFrame(() => {
        paramSend(paramNr, state[paramNr]);
        delete pending[paramNr];
    });
}

// --- MIDI callbacks ---

midi.onParam = (paramNr, value) => {
    state[paramNr] = value;
    const sl = sliders[paramNr];
    if (sl) {
        sl.input.value = value;
        sl.display.textContent = sl.bipolar ? value - 63 : value;
    }
    const sel = selects[paramNr];
    if (sel) sel.value = value;

    const tog = toggles[paramNr];
    if (tog) {
        tog.textContent = value ? 'On' : 'Off';
        tog.classList.toggle('active', !!value);
    }

    // LFO Voice changed → repopulate the matching LFO Target select
    if (paramNr >= 161 && paramNr <= 166) {
        repopulateModTarget(paramNr - 160, value + 1);
    }
};

midi.onLfoTarget = (lfoNr, dest) => {
    // Reverse-lookup: find which MOD_TARGETS global index has this paramNr,
    // then use VOICE_RANGES to determine which voice it belongs to.
    const globalIdx = MOD_TARGETS.findIndex(t => t.paramNr === dest);
    let voiceNr = 0;
    for (let v = 1; v <= 6; v++) {
        const r = VOICE_RANGES[v];
        if (r && globalIdx >= r.start && globalIdx <= r.end) { voiceNr = v; break; }
    }

    // Update LFO Voice select (params 161-166, lfoNr 0-based)
    const voiceSel = selects[161 + lfoNr];
    if (voiceSel) voiceSel.value = voiceNr > 0 ? voiceNr - 1 : 0;

    // Repopulate and set LFO Target select (params 167-172)
    repopulateModTarget(lfoNr + 1, voiceNr);
    const targetSel = selects[167 + lfoNr];
    if (targetSel) targetSel.value = dest;
};

midi.onSeqCC = (subCmd, d2) => {
    // Roll mode (0x42): values >= ROLL_MODE_FIRST_ON (5) encode the skip-first flag, not the mode
    if (subCmd === 0x42 && d2 >= 5) {
        if (skipFirstRollBtn) {
            // ROLL_MODE_FIRST_OFF(6) = skip first note = toggle On; FIRST_ON(5) = don't skip = Off
            skipFirstRollBtn._on = (d2 === 6);
            skipFirstRollBtn.textContent = skipFirstRollBtn._on ? 'On' : 'Off';
            skipFirstRollBtn.classList.toggle('active', skipFirstRollBtn._on);
        }
        return;
    }

    const sl = seqSliders[subCmd];
    if (sl) { sl.input.value = d2; sl.display.textContent = d2; }

    const tog = seqToggles[subCmd];
    if (tog) {
        tog._on = !!d2;
        tog.textContent = tog._on ? 'On' : 'Off';
        tog.classList.toggle('active', tog._on);
    }

    const sel = seqSelects[subCmd];
    if (sel) sel.value = d2;

    // Per-track notes: sub-cmds 0x52-0x58
    if (subCmd >= 0x52 && subCmd <= 0x58) {
        const t = subCmd - 0x52;
        if (trackNoteInputs[t]) trackNoteInputs[t].value = d2;
    }
};

midi.onBpm = (bpm) => {
    const inp = document.getElementById('bpm-input');
    if (inp) inp.value = bpm;
};

midi.onTrackLen = (trackNr, length) => {
    if (trackLenInputs[trackNr]) trackLenInputs[trackNr].value = length;
};

midi.onMidiChan = (trackNr, channel) => {
    if (trackNr === 7) {
        const sel = seqSelects[0x2d];
        if (sel) sel.value = channel;
    } else if (trackChanSels[trackNr]) {
        trackChanSels[trackNr].value = channel || 'off';
    }
};

midi.onStepParam = (fieldId, value) => {
    if (fieldId > 10) return;
    selectedStepParams[fieldId] = value;
    updateDetailPanel();
};

midi.onSubStepState = (subStepInGroup, active) => {
    subStepActive[subStepInGroup] = active;
    const btn = subStepBtns[subStepInGroup];
    if (btn) btn.classList.toggle('active', !!active);
};

midi.onEuklidState = (trackNr, paramType, value) => {
    euklidParams[trackNr][paramType] = value;
    if (euklidTrackSel && parseInt(euklidTrackSel.value, 10) === trackNr) {
        const s = euklidSliders[paramType];
        if (s) { s.input.value = value; s.display.textContent = value; }
    }
};

midi.onTrackParamState = (trackNr, paramType, value) => {
    if (paramType > 2) return;
    trackParams[trackNr][paramType] = value;
    if (trackParamTrackSel && parseInt(trackParamTrackSel.value, 10) === trackNr) {
        const s = trackParamSliders[paramType];
        if (s) { s.input.value = value; s.display.textContent = value; }
    }
};

midi.onStepState = (voice, pat, stepNr, on) => {
    stepGrid[voice][pat][stepNr] = on;
    if (voice === stepEditorVoice && pat === stepEditorPat) {
        const btn = stepBtns[stepNr];
        if (btn) {
            btn.classList.toggle('active', !!on);
            btn.textContent = stepNr + 1;
        }
    }
};

midi.onSomFreq = (trackNr, freq) => {
    somFreqValues[trackNr] = freq;
    if (somFreqSel && parseInt(somFreqSel.value, 10) === trackNr) {
        if (somFreqInp)  { somFreqInp.value = freq; }
        if (somFreqDisp) { somFreqDisp.textContent = freq; }
    }
};

midi.onGlobCC = (subCmd, value) => {
    const btn = globToggles[subCmd];
    if (!btn) return;
    btn._on = !!value;
    btn.textContent = btn._on ? 'On' : 'Off';
    btn.classList.toggle('active', btn._on);
};

midi.onDumpDone = () => {
    setStatus('Dump complete');
    midi.requestStepDump(stepEditorVoice, stepEditorPat);
};

midi.onConnectionChange = () => populatePorts();

// --- DOM helpers ---

function setStatus(msg) {
    document.getElementById('status').textContent = msg;
}

function populatePorts() {
    const inSel  = document.getElementById('sel-input');
    const outSel = document.getElementById('sel-output');
    const inVal  = inSel.value;
    const outVal = outSel.value;

    inSel.innerHTML  = '<option value="">-- input --</option>';
    outSel.innerHTML = '<option value="">-- output --</option>';

    for (const p of midi.inputs()) {
        const o = new Option(p.name, p.id);
        if (p.id === inVal) o.selected = true;
        inSel.appendChild(o);
    }
    for (const p of midi.outputs()) {
        const o = new Option(p.name, p.id);
        if (p.id === outVal) o.selected = true;
        outSel.appendChild(o);
    }
}

// --- UI building ---

function buildSlider(paramNr, label, min = 0, max = 127, bipolar = false) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const row = document.createElement('div');
    row.className = 'param-row';

    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = min;
    inp.max = max;
    inp.value = min;

    const disp = document.createElement('span');
    disp.className = 'param-value';
    disp.textContent = '0';

    inp.addEventListener('input', () => {
        const v = parseInt(inp.value, 10);
        disp.textContent = bipolar ? v - 63 : v;
        sendThrottled(paramNr, v);
    });

    row.appendChild(inp);
    row.appendChild(disp);
    wrap.appendChild(lbl);
    wrap.appendChild(row);

    sliders[paramNr] = { input: inp, display: disp, bipolar };
    return wrap;
}

function buildSelect(paramNr, label, options) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const sel = document.createElement('select');
    sel.className = 'track-sel';
    for (const { value, label: optLabel } of options) {
        sel.appendChild(new Option(optLabel, value));
    }

    sel.addEventListener('change', () => {
        const v = parseInt(sel.value, 10);
        state[paramNr] = v;
        midi.setParam(paramNr, v);
    });

    wrap.appendChild(lbl);
    wrap.appendChild(sel);

    selects[paramNr] = sel;
    return wrap;
}

function modTargetOptions(voiceNr) {
    const opts = [{ value: 0, label: 'Off' }];
    const range = VOICE_RANGES[voiceNr];
    if (range) {
        for (let i = range.start; i <= range.end; i++) {
            const t = MOD_TARGETS[i];
            opts.push({ value: t.paramNr, label: t.label });
        }
    }
    return opts;
}

function repopulateModTarget(lfoNr, voiceNr) {
    const sel = modTargetSelects[lfoNr];
    if (!sel) return;
    const currentVal = parseInt(sel.value, 10);
    sel.innerHTML = '';
    for (const { value, label } of modTargetOptions(voiceNr)) {
        sel.appendChild(new Option(label, value));
    }
    // preserve current selection if it exists in the new voice's range
    const valid = [...sel.options].map(o => parseInt(o.value, 10));
    sel.value = valid.includes(currentVal) ? currentVal : 0;
}

function buildModTargetSelect(paramNr, label, lfoNr, initialVoice) {
    const el = buildSelect(paramNr, label, modTargetOptions(initialVoice));
    modTargetSelects[lfoNr] = selects[paramNr];
    return el;
}

function buildVoiceSection(voice) {
    const voiceName = voice.id === 0 ? 'Global' : voice.name;

    // Collect params for this voice, grouped
    const groups = {};
    for (const [nStr, p] of Object.entries(PARAMS)) {
        if (p.voice !== voice.id) continue;
        const n = parseInt(nStr, 10);
        if (!groups[p.group]) groups[p.group] = [];
        groups[p.group].push({ n, label: p.label });
    }
    if (Object.keys(groups).length === 0) return null;

    const details = document.createElement('details');
    details.open = voice.id === 1; // first voice open by default

    const summary = document.createElement('summary');
    summary.textContent = voiceName;
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    for (const [groupName, params] of Object.entries(groups)) {
        const groupEl = document.createElement('div');
        groupEl.className = 'group';

        const heading = document.createElement('h3');
        heading.textContent = groupName;
        groupEl.appendChild(heading);

        const grid = document.createElement('div');
        grid.className = 'param-grid';

        for (const { n, label } of params) {
            const p = PARAMS[n];
            if (p.type === 'enum') {
                grid.appendChild(buildSelect(n, label, p.options));
            } else if (p.type === 'veloTarget') {
                grid.appendChild(buildSelect(n, label, modTargetOptions(p.voice)));
            } else if (p.type === 'modTarget') {
                grid.appendChild(buildModTargetSelect(n, label, p.lfoNr, p.voice));
            } else if (p.toggle) {
                grid.appendChild(buildParamToggle(n, label));
            } else {
                grid.appendChild(buildSlider(n, label, p.min ?? 0, p.max ?? 127, p.bipolar ?? false));
            }
        }

        groupEl.appendChild(grid);
        body.appendChild(groupEl);
    }

    // Wire LFO Voice select → LFO Target select repopulation
    if (voice.id >= 1 && voice.id <= 6) {
        const lfoNr = voice.id;
        const voiceSel = selects[160 + lfoNr]; // params 161-166
        if (voiceSel && modTargetSelects[lfoNr]) {
            voiceSel.addEventListener('change', () => {
                repopulateModTarget(lfoNr, parseInt(voiceSel.value, 10) + 1);
            });
        }
    }

    details.appendChild(body);
    return details;
}

// --- Global / sequencer section ---

const SEQ_TRACKS = ['Drum 1', 'Drum 2', 'Drum 3', 'Snare', 'Cymbal', 'Hihat', 'Track 7'];
const muteState = new Array(7).fill(false);

function buildSeqSlider(label, subCmd, min = 0, max = 127) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const row = document.createElement('div');
    row.className = 'param-row';

    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = min;
    inp.max = max;
    inp.value = min;

    const disp = document.createElement('span');
    disp.className = 'param-value';
    disp.textContent = min;

    inp.addEventListener('input', () => {
        disp.textContent = inp.value;
        midi.seqCC(subCmd, parseInt(inp.value, 10));
    });

    row.appendChild(inp);
    row.appendChild(disp);
    wrap.appendChild(lbl);
    wrap.appendChild(row);
    seqSliders[subCmd] = { input: inp, display: disp };
    return wrap;
}

function buildSeqSelect(label, options, onChange, subCmd = null) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const sel = document.createElement('select');
    sel.className = 'track-sel';
    for (const [text, val] of options) sel.appendChild(new Option(text, val));
    sel.addEventListener('change', () => onChange(parseInt(sel.value, 10)));

    wrap.appendChild(lbl);
    wrap.appendChild(sel);
    if (subCmd !== null) seqSelects[subCmd] = sel;
    return wrap;
}

function buildParamToggle(paramNr, label) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const btn = document.createElement('button');
    btn.className = 'toggle-btn';
    btn.textContent = 'Off';

    btn.addEventListener('click', () => {
        const on = !btn.classList.contains('active');
        btn.textContent = on ? 'On' : 'Off';
        btn.classList.toggle('active', on);
        sendThrottled(paramNr, on ? 1 : 0);
    });

    wrap.appendChild(lbl);
    wrap.appendChild(btn);
    toggles[paramNr] = btn;
    return wrap;
}

function buildSeqToggle(label, subCmd) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const btn = document.createElement('button');
    btn.className = 'toggle-btn';
    btn.textContent = 'Off';
    btn._on = false;

    btn.addEventListener('click', () => {
        btn._on = !btn._on;
        btn.textContent = btn._on ? 'On' : 'Off';
        btn.classList.toggle('active', btn._on);
        midi.seqCC(subCmd, btn._on ? 1 : 0);
    });

    wrap.appendChild(lbl);
    wrap.appendChild(btn);
    seqToggles[subCmd] = btn;
    return wrap;
}

function buildArmBtn(label, onFire) {
    const btn = document.createElement('button');
    btn.className = 'toggle-btn';
    btn.textContent = label;
    btn._armed = false;
    let _timer = null;
    const disarm = () => {
        btn._armed = false;
        btn.textContent = label;
        btn.classList.remove('armed');
        clearTimeout(_timer);
    };
    btn.addEventListener('click', () => {
        if (!btn._armed) {
            btn._armed = true;
            btn.textContent = 'Confirm?';
            btn.classList.add('armed');
            _timer = setTimeout(disarm, 3000);
        } else {
            disarm();
            onFire();
        }
    });
    return btn;
}

function buildGlobToggle(label, subCmd) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const btn = document.createElement('button');
    btn.className = 'toggle-btn';
    btn.textContent = 'Off';
    btn._on = false;

    btn.addEventListener('click', () => {
        btn._on = !btn._on;
        btn.textContent = btn._on ? 'On' : 'Off';
        btn.classList.toggle('active', btn._on);
        midi.globCC(subCmd, btn._on ? 1 : 0);
    });

    wrap.appendChild(lbl);
    wrap.appendChild(btn);
    globToggles[subCmd] = btn;
    return wrap;
}

function buildToggle(label, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'param';

    const lbl = document.createElement('span');
    lbl.className = 'param-label';
    lbl.textContent = label;

    const btn = document.createElement('button');
    btn.className = 'toggle-btn';
    btn.textContent = 'Off';

    let on = false;
    btn.addEventListener('click', () => {
        on = !on;
        btn.textContent = on ? 'On' : 'Off';
        btn.classList.toggle('active', on);
        onChange(on);
    });

    wrap.appendChild(lbl);
    wrap.appendChild(btn);
    return wrap;
}

function buildGlobalSection() {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Sequencer & Global';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    // -- Pattern group --
    const patGroup = document.createElement('div');
    patGroup.className = 'group';
    const patH = document.createElement('h3');
    patH.textContent = 'Pattern';
    patGroup.appendChild(patH);

    const patGrid = document.createElement('div');
    patGrid.className = 'param-grid';
    patGrid.appendChild(buildSeqSlider('Shuffle',          0x25));
    patGrid.appendChild(buildSeqSlider('Quantise',         0x22));
    patGrid.appendChild(buildSeqToggle('Transpose On/Off', 0x44));
    patGrid.appendChild(buildSeqSlider('Loop',             0x45));
    patGrid.appendChild(buildSeqSlider('Pattern Beat',     0x1d));
    patGrid.appendChild(buildSeqSlider('Pattern Next',     0x1e));
    patGrid.appendChild(buildSeqToggle('Record',           0x1b));
    patGrid.appendChild(buildSeqToggle('Bar Reset',        0x32));
    patGrid.appendChild(buildSeqToggle('Erase',            0x33));
    patGroup.appendChild(patGrid);
    body.appendChild(patGroup);

    // -- Track settings table --
    const trackGroup = document.createElement('div');
    trackGroup.className = 'group';
    const trackH = document.createElement('h3');
    trackH.textContent = 'Track Settings';
    trackGroup.appendChild(trackH);

    const table = document.createElement('table');
    table.className = 'track-table';

    const thead = table.createTHead();
    const hrow = thead.insertRow();
    hrow.appendChild(document.createElement('th')); // label column
    for (const name of SEQ_TRACKS) {
        const th = document.createElement('th');
        th.textContent = name;
        hrow.appendChild(th);
    }

    const tbody = table.createTBody();

    // Mute
    const muteRow = tbody.insertRow();
    muteRow.insertCell().textContent = 'Mute';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = muteRow.insertCell();
        const btn = document.createElement('button');
        btn.className = 'mute-btn';
        btn.textContent = '—';
        btn.addEventListener('click', () => {
            muteState[i] = !muteState[i];
            btn.classList.toggle('muted', muteState[i]);
            btn.textContent = muteState[i] ? 'M' : '—';
            midi.muteTrack(i, muteState[i]);
        });
        cell.appendChild(btn);
        trackMuteBtns[i] = btn;
    });

    // Length
    const lenRow = tbody.insertRow();
    lenRow.insertCell().textContent = 'Length';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = lenRow.insertCell();
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = 1;
        inp.max = 16;
        inp.value = 16;
        inp.className = 'track-num';
        inp.addEventListener('change', () => midi.setTrackLen(i, parseInt(inp.value, 10)));
        cell.appendChild(inp);
        trackLenInputs[i] = inp;
    });

    // MIDI Channel
    const chanRow = tbody.insertRow();
    chanRow.insertCell().textContent = 'MIDI Ch';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = chanRow.insertCell();
        const sel = document.createElement('select');
        sel.className = 'track-sel';
        sel.appendChild(new Option('Off', 'off'));
        for (let ch = 1; ch <= 16; ch++) sel.appendChild(new Option(ch, ch));
        sel.addEventListener('change', () => {
            midi.setMidiChan(i, sel.value === 'off' ? 0 : parseInt(sel.value, 10));
        });
        cell.appendChild(sel);
        trackChanSels[i] = sel;
    });

    // MIDI Note
    const noteRow = tbody.insertRow();
    noteRow.insertCell().textContent = 'MIDI Note';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = noteRow.insertCell();
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.min = 0;
        inp.max = 127;
        inp.value = 36 + i;
        inp.className = 'track-num';
        inp.addEventListener('change', () => midi.setTrackNote(i, parseInt(inp.value, 10)));
        cell.appendChild(inp);
        trackNoteInputs[i] = inp;
    });

    // Roll On/Off
    const rollRow = tbody.insertRow();
    rollRow.insertCell().textContent = 'Roll';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = rollRow.insertCell();
        const btn = document.createElement('button');
        btn.className = 'mute-btn';
        btn.textContent = '—';
        btn._on = false;
        btn.addEventListener('click', () => {
            btn._on = !btn._on;
            btn.classList.toggle('active', btn._on);
            btn.textContent = btn._on ? 'R' : '—';
            midi.setRollOnOff(i, btn._on ? 1 : 0);
        });
        cell.appendChild(btn);
        trackRollBtns[i] = btn;
    });

    // Clear Track
    const clearTrackRow = tbody.insertRow();
    clearTrackRow.insertCell().textContent = 'Clear Track';
    SEQ_TRACKS.forEach((_, i) => {
        const cell = clearTrackRow.insertCell();
        cell.appendChild(buildArmBtn('Clear', () => midi.clearTrack(i)));
    });

    // Clear Automation P1 / P2
    ['Clear P1', 'Clear P2'].forEach((label, slot) => {
        const row = tbody.insertRow();
        row.insertCell().textContent = label;
        SEQ_TRACKS.forEach((_, i) => {
            const cell = row.insertCell();
            cell.appendChild(buildArmBtn('Clear', () => midi.clearAutomation(i, slot)));
        });
    });

    trackGroup.appendChild(table);
    body.appendChild(trackGroup);

    // -- Utilities group --
    const utilGroup = document.createElement('div');
    utilGroup.className = 'group';
    const utilH = document.createElement('h3');
    utilH.textContent = 'Utilities';
    utilGroup.appendChild(utilH);

    const utilGrid = document.createElement('div');
    utilGrid.className = 'param-grid';

    const PAT_OPTIONS = Array.from({length: 8}, (_, i) => ({ label: String(i + 1), value: i }));

    // Copy Track
    {
        const wrap = document.createElement('div');
        wrap.className = 'param';
        const lbl = document.createElement('span');
        lbl.className = 'param-label';
        lbl.textContent = 'Copy Track';
        const srcSel = document.createElement('select');
        srcSel.className = 'track-sel';
        SEQ_TRACKS.forEach((name, i) => srcSel.appendChild(new Option(name, i)));
        const arrow = document.createElement('span');
        arrow.textContent = ' → ';
        const dstSel = document.createElement('select');
        dstSel.className = 'track-sel';
        SEQ_TRACKS.forEach((name, i) => dstSel.appendChild(new Option(name, i)));
        wrap.appendChild(lbl);
        wrap.appendChild(srcSel);
        wrap.appendChild(arrow);
        wrap.appendChild(dstSel);
        wrap.appendChild(buildArmBtn('Copy', () =>
            midi.copyTrack(parseInt(srcSel.value, 10), parseInt(dstSel.value, 10))));
        utilGrid.appendChild(wrap);
    }

    // Copy Pattern
    {
        const wrap = document.createElement('div');
        wrap.className = 'param';
        const lbl = document.createElement('span');
        lbl.className = 'param-label';
        lbl.textContent = 'Copy Pattern';
        const srcSel = document.createElement('select');
        srcSel.className = 'track-sel';
        PAT_OPTIONS.forEach(o => srcSel.appendChild(new Option(o.label, o.value)));
        const arrow = document.createElement('span');
        arrow.textContent = ' → ';
        const dstSel = document.createElement('select');
        dstSel.className = 'track-sel';
        PAT_OPTIONS.forEach(o => dstSel.appendChild(new Option(o.label, o.value)));
        wrap.appendChild(lbl);
        wrap.appendChild(srcSel);
        wrap.appendChild(arrow);
        wrap.appendChild(dstSel);
        wrap.appendChild(buildArmBtn('Copy', () =>
            midi.copyPattern(parseInt(srcSel.value, 10), parseInt(dstSel.value, 10))));
        utilGrid.appendChild(wrap);
    }

    // Copy Track to Pattern
    {
        const wrap = document.createElement('div');
        wrap.className = 'param';
        const lbl = document.createElement('span');
        lbl.className = 'param-label';
        lbl.textContent = 'Copy Track→Pat';
        const trackSel = document.createElement('select');
        trackSel.className = 'track-sel';
        SEQ_TRACKS.forEach((name, i) => trackSel.appendChild(new Option(name, i)));
        const arrow = document.createElement('span');
        arrow.textContent = ' → ';
        const patSel = document.createElement('select');
        patSel.className = 'track-sel';
        PAT_OPTIONS.forEach(o => patSel.appendChild(new Option(o.label, o.value)));
        wrap.appendChild(lbl);
        wrap.appendChild(trackSel);
        wrap.appendChild(arrow);
        wrap.appendChild(patSel);
        wrap.appendChild(buildArmBtn('Copy', () =>
            midi.copyTrackPattern(parseInt(trackSel.value, 10), parseInt(patSel.value, 10))));
        utilGrid.appendChild(wrap);
    }

    utilGroup.appendChild(utilGrid);
    body.appendChild(utilGroup);

    // -- Roll group --
    const rollGroup = document.createElement('div');
    rollGroup.className = 'group';
    const rollH = document.createElement('h3');
    rollH.textContent = 'Roll';
    rollGroup.appendChild(rollH);

    const rollGrid = document.createElement('div');
    rollGrid.className = 'param-grid';
    rollGrid.appendChild(buildSeqSlider('Rate',     0x11));
    rollGrid.appendChild(buildSeqSlider('Mode',     0x42));
    rollGrid.appendChild(buildSeqSlider('Note',     0x40));
    rollGrid.appendChild(buildSeqSlider('Velocity', 0x41));

    // Skip First Roll toggle — uses ROLL_MODE_FIRST_ON/OFF encoding in subCmd 0x42
    {
        const wrap = document.createElement('div');
        wrap.className = 'param';
        const lbl = document.createElement('span');
        lbl.className = 'param-label';
        lbl.textContent = 'Skip First';
        const btn = document.createElement('button');
        btn.className = 'toggle-btn';
        btn.textContent = 'Off';
        btn._on = false;
        btn.addEventListener('click', () => {
            btn._on = !btn._on;
            btn.textContent = btn._on ? 'On' : 'Off';
            btn.classList.toggle('active', btn._on);
            // _on=true means skip first: send FIRST_OFF(6); _on=false: send FIRST_ON(5)
            midi.seqCC(0x42, btn._on ? 6 : 5);
        });
        wrap.appendChild(lbl);
        wrap.appendChild(btn);
        skipFirstRollBtn = btn;
        rollGrid.appendChild(wrap);
    }

    rollGroup.appendChild(rollGrid);
    body.appendChild(rollGroup);

    // -- Global settings group --
    const globalGroup = document.createElement('div');
    globalGroup.className = 'group';
    const globalH = document.createElement('h3');
    globalH.textContent = 'Global Settings';
    globalGroup.appendChild(globalH);

    const globalGrid = document.createElement('div');
    globalGrid.className = 'param-grid';

    const PPQ_OPTIONS = [['1 PPQ', 0], ['4 PPQ', 1], ['8 PPQ', 2], ['16 PPQ', 3], ['32 PPQ', 4]];
    const CHAN_OPTIONS = [['Off', 0], ...Array.from({length: 16}, (_, i) => [`Ch ${i+1}`, i+1])];

    globalGrid.appendChild(buildSeqSlider('MIDI Routing',    0x2f));
    globalGrid.appendChild(buildSeqSlider('MIDI TX Filter',  0x30));
    globalGrid.appendChild(buildSeqSlider('MIDI RX Filter',  0x31));
    globalGrid.appendChild(buildSeqSelect('Global MIDI Ch',  CHAN_OPTIONS, v => midi.setGlobalMidiChan(v), 0x2d));
    globalGrid.appendChild(buildSeqToggle('PC Time Mode',    0x3b));
    globalGrid.appendChild(buildSeqToggle('Trigger Gate Mode', 0x39));
    globalGrid.appendChild(buildSeqSelect('Trigger In PPQ',  PPQ_OPTIONS, v => midi.seqCC(0x36, v), 0x36));
    globalGrid.appendChild(buildSeqSelect('Trigger Out1 PPQ',PPQ_OPTIONS, v => midi.seqCC(0x37, v), 0x37));
    globalGrid.appendChild(buildSeqSelect('Trigger Out2 PPQ',PPQ_OPTIONS, v => midi.seqCC(0x38, v), 0x38));
    globalGrid.appendChild(buildGlobToggle('Fetch',             FRONT_GLOB_FETCH));
    globalGrid.appendChild(buildGlobToggle('Follow',            FRONT_GLOB_FOLLOW));
    globalGrid.appendChild(buildGlobToggle('Screensaver',       FRONT_GLOB_SCREENSAVER));
    globalGrid.appendChild(buildGlobToggle('Shift Mode',        FRONT_GLOB_SHIFT_MODE));
    globalGrid.appendChild(buildGlobToggle('Load Perf on Bank', FRONT_GLOB_LOAD_PERF));
   
    globalGroup.appendChild(globalGrid);
    body.appendChild(globalGroup);

    details.appendChild(body);
    return details;
}

// Build param options for the currently edited voice (for step automation dest dropdowns).
function voiceParamOptions() {
    const voiceId = stepEditorVoice + 1;
    const opts = [{ value: 0, label: 'Off' }];
    for (const [nStr, p] of Object.entries(PARAMS)) {
        if (p.voice !== voiceId) continue;
        opts.push({ value: parseInt(nStr, 10), label: p.label });
    }
    return opts;
}

function repopulateDetailDestSelects() {
    if (!detailP1DestSel || !detailP2DestSel) return;
    const opts = voiceParamOptions();
    for (const sel of [detailP1DestSel, detailP2DestSel]) {
        const prev = parseInt(sel.value, 10);
        sel.innerHTML = '';
        for (const { value, label } of opts) sel.appendChild(new Option(label, value));
        sel.value = opts.some(o => o.value === prev) ? prev : 0;
    }
}

function updateDetailPanel() {
    if (stepEditorSelectedStep === null || !detailPanel) return;
    detailNoteInput.value    = selectedStepParams[0];
    detailVolSlider.value    = selectedStepParams[1];
    detailVolActive.checked  = !!selectedStepParams[2];
    detailProbSlider.value   = selectedStepParams[3];
    detailProbSkip.checked   = !!selectedStepParams[4];
    const p1nr = (selectedStepParams[6] << 7) | selectedStepParams[5];
    detailP1DestSel.value    = p1nr;
    detailP1ValSlider.value  = selectedStepParams[7];
    const p2nr = (selectedStepParams[9] << 7) | selectedStepParams[8];
    detailP2DestSel.value    = p2nr;
    detailP2ValSlider.value  = selectedStepParams[10];
}

function selectStep(stepNr) {
    if (stepEditorSelectedStep !== null && stepBtns[stepEditorSelectedStep])
        stepBtns[stepEditorSelectedStep].classList.remove('selected');

    stepEditorSelectedStep = stepNr;

    if (stepNr === null) {
        if (detailPanel) detailPanel.style.display = 'none';
        return;
    }

    if (stepBtns[stepNr]) stepBtns[stepNr].classList.add('selected');
    detailStepLabel.textContent = `Step ${stepNr + 1}`;
    detailPanel.style.display = '';

    // Reset sub-step state for this main step
    subStepActive.fill(0);
    selectedSubStepNr = 0;
    for (let k = 0; k < 8; k++) {
        if (subStepBtns[k]) {
            subStepBtns[k].classList.remove('active', 'selected');
            if (k === 0) subStepBtns[k].classList.add('selected');
        }
    }
    midi.requestSubStepDump(stepEditorVoice, stepEditorPat, stepNr);

    // Select first sub-step of this main step for param editing
    selectedStepParams.fill(0);
    updateDetailPanel();
    midi.selectStep(stepEditorVoice, stepEditorPat, stepNr * 8);
}

function refreshStepGrid() {
    const grid = stepGrid[stepEditorVoice][stepEditorPat];
    for (let s = 0; s < 16; s++) {
        const btn = stepBtns[s];
        if (btn) btn.classList.toggle('active', !!grid[s]);
    }
}

function buildStepSection() {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Step Editor';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    // Voice + pattern selectors
    const selRow = document.createElement('div');
    selRow.className = 'param-grid';

    const voiceSel = document.createElement('select');
    voiceSel.className = 'track-sel';
    SEQ_TRACKS.forEach((name, i) => voiceSel.appendChild(new Option(name, i)));

    const patSel = document.createElement('select');
    patSel.className = 'track-sel';
    for (let p = 0; p < 8; p++) patSel.appendChild(new Option(`Pattern ${p + 1}`, p));

    const requestDump = () => {
        stepEditorVoice = parseInt(voiceSel.value, 10);
        stepEditorPat   = parseInt(patSel.value,   10);
        selectStep(null);
        repopulateDetailDestSelects();
        refreshStepGrid();
        midi.requestStepDump(stepEditorVoice, stepEditorPat);
    };

    voiceSel.addEventListener('change', requestDump);
    patSel.addEventListener('change', requestDump);

    const voiceWrap = document.createElement('div');
    voiceWrap.className = 'param';
    const voiceLbl = document.createElement('span');
    voiceLbl.className = 'param-label';
    voiceLbl.textContent = 'Voice';
    voiceWrap.appendChild(voiceLbl);
    voiceWrap.appendChild(voiceSel);

    const patWrap = document.createElement('div');
    patWrap.className = 'param';
    const patLbl = document.createElement('span');
    patLbl.className = 'param-label';
    patLbl.textContent = 'Pattern';
    patWrap.appendChild(patLbl);
    patWrap.appendChild(patSel);

    selRow.appendChild(voiceWrap);
    selRow.appendChild(patWrap);
    body.appendChild(selRow);

    // 16-step grid
    const grid = document.createElement('div');
    grid.className = 'step-grid';

    for (let s = 0; s < 16; s++) {
        const btn = document.createElement('button');
        btn.className = 'step-btn';
        btn.textContent = s + 1;
        btn.dataset.step = s;
        btn.addEventListener('click', () => {
            const v  = stepEditorVoice;
            const p  = stepEditorPat;
            const on = !btn.classList.contains('active');
            btn.classList.toggle('active', on);
            stepGrid[v][p][s] = on ? 1 : 0;
            if (on) midi.stepOn(v, p, s);
            else    midi.stepOff(v, p, s);
            selectStep(s);
        });
        stepBtns[s] = btn;
        grid.appendChild(btn);
    }

    body.appendChild(grid);

    // Detail panel — shown when a step is selected
    detailPanel = document.createElement('div');
    detailPanel.className = 'step-detail';
    detailPanel.style.display = 'none';

    detailStepLabel = document.createElement('div');
    detailStepLabel.className = 'step-detail-label';
    detailPanel.appendChild(detailStepLabel);

    const ssLabel = document.createElement('div');
    ssLabel.className = 'step-detail-label';
    ssLabel.textContent = 'Sub-steps';
    detailPanel.appendChild(ssLabel);

    const ssRow = document.createElement('div');
    ssRow.className = 'substep-grid';

    for (let k = 0; k < 8; k++) {
        const btn = document.createElement('button');
        btn.className = 'substep-btn';
        btn.textContent = k + 1;
        btn.addEventListener('click', () => {
            const mainStep = stepEditorSelectedStep;
            if (mainStep === null) return;
            const subStepNr = mainStep * 8 + k;
            const nowActive = !btn.classList.contains('active');
            btn.classList.toggle('active', nowActive);
            subStepActive[k] = nowActive ? 1 : 0;
            if (nowActive) midi.subStepOn(stepEditorVoice, stepEditorPat, subStepNr);
            else           midi.subStepOff(stepEditorVoice, stepEditorPat, subStepNr);
            // Update selected sub-step highlight and param panel
            if (subStepBtns[selectedSubStepNr])
                subStepBtns[selectedSubStepNr].classList.remove('selected');
            selectedSubStepNr = k;
            btn.classList.add('selected');
            detailStepLabel.textContent = `Step ${mainStep + 1} › Sub ${k + 1}`;
            selectedStepParams.fill(0);
            updateDetailPanel();
            midi.selectStep(stepEditorVoice, stepEditorPat, subStepNr);
        });
        subStepBtns[k] = btn;
        ssRow.appendChild(btn);
    }

    detailPanel.appendChild(ssRow);

    const dGrid = document.createElement('div');
    dGrid.className = 'param-grid';

    function makeRow(label, ...controls) {
        const wrap = document.createElement('div');
        wrap.className = 'param';
        const lbl = document.createElement('span');
        lbl.className = 'param-label';
        lbl.textContent = label;
        wrap.appendChild(lbl);
        controls.forEach(c => wrap.appendChild(c));
        return wrap;
    }

    function makeSlider(min, max, onChange) {
        const inp = document.createElement('input');
        inp.type = 'range'; inp.min = min; inp.max = max; inp.value = min;
        inp.addEventListener('input', () => onChange(parseInt(inp.value, 10)));
        return inp;
    }

    function makeCheckbox(onChange) {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.addEventListener('change', () => onChange(cb.checked ? 1 : 0));
        return cb;
    }

    function makeDestSelect(onChange) {
        const sel = document.createElement('select');
        sel.className = 'track-sel';
        for (const { value, label } of voiceParamOptions()) sel.appendChild(new Option(label, value));
        sel.addEventListener('change', () => onChange(parseInt(sel.value, 10)));
        return sel;
    }

    detailNoteInput = document.createElement('input');
    detailNoteInput.type = 'number'; detailNoteInput.min = 0; detailNoteInput.max = 127;
    detailNoteInput.value = 0; detailNoteInput.className = 'track-num';
    detailNoteInput.addEventListener('change', () =>
        midi.setStepParam(0, parseInt(detailNoteInput.value, 10)));
    dGrid.appendChild(makeRow('Note', detailNoteInput));

    detailVolSlider = makeSlider(0, 127, v => midi.setStepParam(1, v));
    detailVolActive = makeCheckbox(v => midi.setStepParam(2, v));
    dGrid.appendChild(makeRow('Volume', detailVolSlider, detailVolActive));

    detailProbSlider = makeSlider(0, 127, v => midi.setStepParam(3, v));
    detailProbSkip   = makeCheckbox(v => midi.setStepParam(4, v));
    dGrid.appendChild(makeRow('Probability', detailProbSlider, detailProbSkip));

    detailP1DestSel    = makeDestSelect(v => {
        midi.setStepParam(5, v & 0x7F);
        midi.setStepParam(6, (v >> 7) & 0x01);
    });
    detailP1ValSlider  = makeSlider(0, 127, v => midi.setStepParam(7, v));
    dGrid.appendChild(makeRow('Param 1', detailP1DestSel, detailP1ValSlider));

    detailP2DestSel    = makeDestSelect(v => {
        midi.setStepParam(8, v & 0x7F);
        midi.setStepParam(9, (v >> 7) & 0x01);
    });
    detailP2ValSlider  = makeSlider(0, 127, v => midi.setStepParam(10, v));
    dGrid.appendChild(makeRow('Param 2', detailP2DestSel, detailP2ValSlider));

    detailPanel.appendChild(dGrid);
    body.appendChild(detailPanel);

    details.appendChild(body);
    return details;
}

function buildEuklidSection() {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Euclidean';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    // Track selector
    const selRow = document.createElement('div');
    selRow.className = 'param-grid';

    euklidTrackSel = document.createElement('select');
    euklidTrackSel.className = 'track-sel';
    SEQ_TRACKS.forEach((name, i) => euklidTrackSel.appendChild(new Option(name, i)));

    const trackWrap = document.createElement('div');
    trackWrap.className = 'param';
    const trackLbl = document.createElement('span');
    trackLbl.className = 'param-label';
    trackLbl.textContent = 'Track';
    trackWrap.appendChild(trackLbl);
    trackWrap.appendChild(euklidTrackSel);
    selRow.appendChild(trackWrap);
    body.appendChild(selRow);

    const dGrid = document.createElement('div');
    dGrid.className = 'param-grid';

    const EUKLID_DEFS = [
        { label: 'Length',            min: 1, max: 16, type: 0 },
        { label: 'Steps',             min: 1, max: 16, type: 1 },
        { label: 'Rotation',          min: 0, max: 15, type: 2 },
        { label: 'Sub-step Rotation', min: 0, max: 15, type: 3 },
    ];

    for (const { label, min, max, type } of EUKLID_DEFS) {
        const wrap = document.createElement('div');
        wrap.className = 'param';

        const lbl = document.createElement('span');
        lbl.className = 'param-label';
        lbl.textContent = label;

        const inp = document.createElement('input');
        inp.type = 'range'; inp.min = min; inp.max = max; inp.value = min;

        const disp = document.createElement('span');
        disp.className = 'param-value';
        disp.textContent = min;

        inp.addEventListener('input', () => {
            const v = parseInt(inp.value, 10);
            const t = parseInt(euklidTrackSel.value, 10);
            disp.textContent = v;
            euklidParams[t][type] = v;
            midi.setEuklid(t, type, v);
            if (type > 0) midi.requestStepDump(t, stepEditorPat);
        });

        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        wrap.appendChild(disp);
        dGrid.appendChild(wrap);
        euklidSliders[type] = { input: inp, display: disp };
    }

    euklidTrackSel.addEventListener('change', () => {
        const t = parseInt(euklidTrackSel.value, 10);
        for (let pt = 0; pt < 4; pt++) {
            const s = euklidSliders[pt];
            if (s) { s.input.value = euklidParams[t][pt]; s.display.textContent = euklidParams[t][pt]; }
        }
    });

    const resetBtn = document.createElement('button');
    resetBtn.className = 'toggle-btn';
    resetBtn.textContent = 'Reset';
    resetBtn.addEventListener('click', () => {
        const t = parseInt(euklidTrackSel.value, 10);
        const defaults = [16, 16, 0, 0]; // length, steps, rotation, substepRotation
        for (let pt = 0; pt < 4; pt++) {
            euklidParams[t][pt] = defaults[pt];
            midi.setEuklid(t, pt, defaults[pt]);
            const s = euklidSliders[pt];
            if (s) { s.input.value = defaults[pt]; s.display.textContent = defaults[pt]; }
        }
    });
    body.appendChild(resetBtn);

    const clearRotBtn = document.createElement('button');
    clearRotBtn.className = 'toggle-btn';
    clearRotBtn.textContent = 'Clear Rotation (All)';
    clearRotBtn.addEventListener('click', () => midi.seqCC(0x47, 0));
    body.appendChild(clearRotBtn);

    body.appendChild(dGrid);
    details.appendChild(body);
    return details;
}

function buildTrackParamsSection() {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'Track Params';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    const selRow = document.createElement('div');
    selRow.className = 'param-grid';

    trackParamTrackSel = document.createElement('select');
    trackParamTrackSel.className = 'track-sel';
    SEQ_TRACKS.forEach((name, i) => trackParamTrackSel.appendChild(new Option(name, i)));

    const trackWrap = document.createElement('div');
    trackWrap.className = 'param';
    const trackLbl = document.createElement('span');
    trackLbl.className = 'param-label';
    trackLbl.textContent = 'Track';
    trackWrap.appendChild(trackLbl);
    trackWrap.appendChild(trackParamTrackSel);
    selRow.appendChild(trackWrap);
    body.appendChild(selRow);

    const dGrid = document.createElement('div');
    dGrid.className = 'param-grid';

    const TRACK_PARAM_DEFS = [
        { label: 'Scale',           min: 0, max: 7,   type: 0 },
        { label: 'Rotation',        min: 0, max: 15,  type: 1 },
        { label: 'Transpose Amt',   min: 0, max: 127, type: 2 },
    ];

    for (const { label, min, max, type } of TRACK_PARAM_DEFS) {
        const wrap = document.createElement('div');
        wrap.className = 'param';

        const lbl = document.createElement('span');
        lbl.className = 'param-label';
        lbl.textContent = label;

        const inp = document.createElement('input');
        inp.type = 'range'; inp.min = min; inp.max = max; inp.value = type === 2 ? 63 : min;

        const disp = document.createElement('span');
        disp.className = 'param-value';
        disp.textContent = type === 2 ? 63 : min;

        inp.addEventListener('input', () => {
            const v = parseInt(inp.value, 10);
            const t = parseInt(trackParamTrackSel.value, 10);
            disp.textContent = v;
            trackParams[t][type] = v;
            midi.setTrackParam(t, type, v);
        });

        wrap.appendChild(lbl);
        wrap.appendChild(inp);
        wrap.appendChild(disp);
        dGrid.appendChild(wrap);
        trackParamSliders[type] = { input: inp, display: disp };
    }

    trackParamTrackSel.addEventListener('change', () => {
        const t = parseInt(trackParamTrackSel.value, 10);
        for (let pt = 0; pt < 3; pt++) {
            const s = trackParamSliders[pt];
            if (s) { s.input.value = trackParams[t][pt]; s.display.textContent = trackParams[t][pt]; }
        }
    });

    body.appendChild(dGrid);
    details.appendChild(body);
    return details;
}

function buildSomSection() {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'SOM';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'voice-body';

    // Global X / Y / Flux sliders
    const globalGroup = document.createElement('div');
    globalGroup.className = 'group';
    const globalH = document.createElement('h3');
    globalH.textContent = 'Global';
    globalGroup.appendChild(globalH);

    const globalGrid = document.createElement('div');
    globalGrid.className = 'param-grid';
    globalGrid.appendChild(buildSeqToggle('SOM Mode', 0x4a));
    globalGrid.appendChild(buildSeqSlider('X',    0x29));
    globalGrid.appendChild(buildSeqSlider('Y',    0x2a));
    globalGrid.appendChild(buildSeqSlider('Flux', 0x2b));
    globalGroup.appendChild(globalGrid);
    body.appendChild(globalGroup);

    // Per-track Freq slider
    const freqGroup = document.createElement('div');
    freqGroup.className = 'group';
    const freqH = document.createElement('h3');
    freqH.textContent = 'Freq (per track)';
    freqGroup.appendChild(freqH);

    const freqGrid = document.createElement('div');
    freqGrid.className = 'param-grid';

    somFreqSel = document.createElement('select');
    somFreqSel.className = 'track-sel';
    SEQ_TRACKS.forEach((name, i) => somFreqSel.appendChild(new Option(name, i)));
    const trackSel = somFreqSel;

    const trackWrap = document.createElement('div');
    trackWrap.className = 'param';
    const trackLbl = document.createElement('span');
    trackLbl.className = 'param-label';
    trackLbl.textContent = 'Track';
    trackWrap.appendChild(trackLbl);
    trackWrap.appendChild(trackSel);
    freqGrid.appendChild(trackWrap);

    somFreqInp = document.createElement('input');
    somFreqInp.type = 'range'; somFreqInp.min = 0; somFreqInp.max = 127; somFreqInp.value = 0;
    const freqInp = somFreqInp;
    somFreqDisp = document.createElement('span');
    const freqDisp = somFreqDisp;
    freqDisp.className = 'param-value';
    freqDisp.textContent = '0';

    trackSel.addEventListener('change', () => {
        const t = parseInt(trackSel.value, 10);
        const v = somFreqValues[t];
        freqInp.value = v;
        freqDisp.textContent = v;
    });

    freqInp.addEventListener('input', () => {
        const v = parseInt(freqInp.value, 10);
        freqDisp.textContent = v;
        somFreqValues[parseInt(trackSel.value, 10)] = v;
        midi.setSomFreq(parseInt(trackSel.value, 10), v);
    });

    const freqWrap = document.createElement('div');
    freqWrap.className = 'param';
    const freqLbl = document.createElement('span');
    freqLbl.className = 'param-label';
    freqLbl.textContent = 'Freq';
    freqWrap.appendChild(freqLbl);
    freqWrap.appendChild(freqInp);
    freqWrap.appendChild(freqDisp);
    freqGrid.appendChild(freqWrap);

    freqGroup.appendChild(freqGrid);
    body.appendChild(freqGroup);

    details.appendChild(body);
    return details;
}

function buildUI() {
    const container = document.getElementById('voices');
    container.innerHTML = '';

    for (const voice of VOICES) {
        const el = buildVoiceSection(voice);
        if (el) container.appendChild(el);
    }

    container.appendChild(buildStepSection());
    container.appendChild(buildEuklidSection());
    container.appendChild(buildTrackParamsSection());
    container.appendChild(buildSomSection());
    container.appendChild(buildGlobalSection());
}

// --- Event wiring ---

document.getElementById('btn-connect').addEventListener('click', async () => {
    const inId  = document.getElementById('sel-input').value;
    const outId = document.getElementById('sel-output').value;
    if (!inId || !outId) { setStatus('Select input and output ports'); return; }

    if (midi.connect(inId, outId)) {
        setStatus('Connected — enabling headless mode…');
        midi.enableHeadless();
        setStatus('Connected');
        document.getElementById('btn-dump').disabled = false;
        document.getElementById('btn-runstop').disabled = false;
        document.getElementById('bpm-input').disabled = false;
        document.getElementById('btn-connect').textContent = 'Reconnect';
    } else {
        setStatus('Connection failed');
    }
});

document.getElementById('btn-dump').addEventListener('click', () => {
    setStatus('Requesting dump…');
    midi.requestDump();
});

let running = false;
document.getElementById('btn-runstop').addEventListener('click', () => {
    running = !running;
    midi.runStop(running);
    document.getElementById('btn-runstop').textContent = running ? '⏹ Stop' : '▶ Run';
});

document.getElementById('bpm-input').addEventListener('change', (e) => {
    const bpm = parseInt(e.target.value, 10);
    if (bpm >= 1 && bpm <= 300) midi.setBpm(bpm);
});

// --- Boot ---

(async () => {
    buildUI();

    const ok = await midi.init();
    if (!ok) {
        setStatus('Web MIDI not available — use Chrome or Edge');
        return;
    }

    populatePorts();
    setStatus('Select MIDI ports and connect');
})();
