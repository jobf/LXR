// --- Enum option lists ---

const OSC_WAVE_OPTIONS = [
    { value: 0, label: 'Sine' },
    { value: 1, label: 'Tri' },
    { value: 2, label: 'Saw' },
    { value: 3, label: 'Rect' },
    { value: 4, label: 'Noise' },
    { value: 5, label: 'Crash' },
];

const LFO_WAVE_OPTIONS = [
    { value: 0,  label: 'Sine' },
    { value: 1,  label: 'Tri' },
    { value: 2,  label: 'Saw ↑' },
    { value: 3,  label: 'Saw ↓' },
    { value: 4,  label: 'Rect' },
    { value: 5,  label: 'Noise' },
    { value: 6,  label: 'Exp ↑' },
    { value: 7,  label: 'Exp ↓' },
    { value: 8,  label: 'Exp Tri' },
    { value: 9,  label: 'Sine (1-shot)' },
    { value: 10, label: 'Tri (1-shot)' },
    { value: 11, label: 'Saw ↑ (1-shot)' },
    { value: 12, label: 'Saw ↓ (1-shot)' },
    { value: 13, label: 'Rect (1-shot)' },
    { value: 14, label: 'Noise (1-shot)' },
    { value: 15, label: 'Exp ↑ (1-shot)' },
    { value: 16, label: 'Exp ↓ (1-shot)' },
    { value: 17, label: 'Exp Tri (1-shot)' },
];

const LFO_SYNC_OPTIONS = [
    { value: 0,  label: 'Off' },
    { value: 1,  label: '4/1' },
    { value: 2,  label: '2/1' },
    { value: 3,  label: '1/1' },
    { value: 4,  label: '1/2' },
    { value: 5,  label: '1/3' },
    { value: 6,  label: '1/4' },
    { value: 7,  label: '1/6' },
    { value: 8,  label: '1/8' },
    { value: 9,  label: '12' },
    { value: 10, label: '16' },
    { value: 11, label: '32' },
];

const LFO_VOICE_OPTIONS = [
    { value: 0, label: 'Drum 1' },
    { value: 1, label: 'Drum  2' },
    { value: 2, label: 'Drum 3' },
    { value: 3, label: 'Snare' },
    { value: 4, label: 'Cymbal' },
    { value: 5, label: 'Hat' },
];

const LFO_RETRIG_OPTIONS = [
    { value: 0, label: 'Off' },
    { value: 1, label: 'Drum 1' },
    { value: 2, label: 'Drum  2' },
    { value: 3, label: 'Drum 3' },
    { value: 4, label: 'Snare' },
    { value: 5, label: 'Cymbal' },
    { value: 6, label: 'Hat' },
];

const FILTER_TYPE_OPTIONS = [
    { value: 0, label: 'LP' },
    { value: 1, label: 'HP' },
    { value: 2, label: 'BP' },
    { value: 3, label: 'Unity BP' },
    { value: 4, label: 'Notch' },
    { value: 5, label: 'Peak' },
    { value: 6, label: 'LP2 (Naive 2-pole)' },
    { value: 7, label: 'Off' },
];

const AUDIO_OUT_OPTIONS = [
    { value: 0, label: 'DAC1 Stereo' },
    { value: 1, label: 'DAC2 Stereo' },
    { value: 2, label: 'DAC1 L' },
    { value: 3, label: 'DAC1 R' },
    { value: 4, label: 'DAC2 L' },
    { value: 5, label: 'DAC2 R' },
];

const TRANSIENT_WAV_OPTIONS = [
    { value: 0, label: 'Snp - Snappy mode' },
    { value: 1, label: 'Ofs - Offset mode' },
    { value: 2, label: 'Clk - Click' },
    { value: 3, label: 'Ck2 - Click 2' },
    { value: 4, label: 'Tik - Tick' },
    { value: 5, label: 'Kik - Acoustic kick' },
    { value: 6, label: 'Rim - Rim shop' },
    { value: 7, label: 'Drp - Drip' },
    { value: 8, label: 'Hat' },
    { value: 9, label: 'Clp - Clap' },
    { value: 10, label: 'Ki2 - Kick 2' },
    { value: 11, label: 'Sna - Snare' },
    { value: 12, label: 'Tom' },
    { value: 13, label: 'Sp2 - Snap' },
];

// --- Voices ---

const VOICES = [
    { id: 1, name: 'Drum 1' },
    { id: 2, name: 'Drum 2' },
    { id: 3, name: 'Drum 3' },
    { id: 4, name: 'Snare' },
    { id: 5, name: 'Cymbal' },
    { id: 6, name: 'Hihat' },
    { id: 0, name: 'Global' },
];

// Param index (1-based, matching ParamEnums) → { label, voice, group, [type], [options], [lfoNr], [min], [max] }
// voice: 1-6 = per-voice, 0 = global
// type: 'enum' | 'modTarget' | 'veloTarget' (omit for plain slider)
// Skipped: 5 (NRPN_DATA_ENTRY_COARSE), 97/98 (NRPN_FINE/COARSE), 127 (RESERVED4), 227 (UNUSED), 228 (KIT_VERSION)
const PARAMS = {
    // --- Oscillator waves ---
    1:  { label: 'Wave',     voice: 1, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    2:  { label: 'Wave',     voice: 2, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    3:  { label: 'Wave',     voice: 3, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    4:  { label: 'Wave',     voice: 4, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    6:  { label: 'Wave',   voice: 5, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    7:  { label: 'Wave',   voice: 6, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },

    // --- Pitch ---
    8:  { label: 'Coarse',           voice: 1, group: 'Oscillator' },
    9:  { label: 'Fine',             voice: 1, group: 'Oscillator' },
    10: { label: 'Coarse',           voice: 2, group: 'Oscillator' },
    11: { label: 'Fine',             voice: 2, group: 'Oscillator' },
    12: { label: 'Coarse',           voice: 3, group: 'Oscillator' },
    13: { label: 'Fine',             voice: 3, group: 'Oscillator' },
    14: { label: 'Coarse',           voice: 4, group: 'Oscillator' },
    15: { label: 'Fine',             voice: 4, group: 'Oscillator' },
    16: { label: 'Coarse',           voice: 5, group: 'Oscillator' },
    17: { label: 'Fine',             voice: 5, group: 'Oscillator' },
    18: { label: 'Coarse',           voice: 6, group: 'Oscillator' },
    19: { label: 'Fine',             voice: 6, group: 'Oscillator' },

    // --- Mod / additional waves ---
    20: { label: 'Mod Wave', voice: 1, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    21: { label: 'Mod Wave', voice: 2, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    22: { label: 'Mod Wave', voice: 3, group: 'Oscillator', type: 'enum', options: OSC_WAVE_OPTIONS },
    23: { label: 'Mod Wave 1',   voice: 5, group: 'FM', type: 'enum', options: OSC_WAVE_OPTIONS },
    24: { label: 'Mod Wave 2',   voice: 5, group: 'FM', type: 'enum', options: OSC_WAVE_OPTIONS },
    25: { label: 'Mod Wave 1',   voice: 6, group: 'FM', type: 'enum', options: OSC_WAVE_OPTIONS },
    26: { label: 'Mod Wave 2',   voice: 6, group: 'FM', type: 'enum', options: OSC_WAVE_OPTIONS },

    // --- Noise (snare) ---
    27: { label: 'Noise Freq',       voice: 4, group: 'Oscillator' },
    28: { label: 'Noise Mix',        voice: 4, group: 'Oscillator' },

    // --- Mod oscillator (cymbal/hihat multi-osc) ---
    29: { label: 'Freq 1',       voice: 5, group: 'FM' },
    30: { label: 'Freq 2',       voice: 5, group: 'FM' },
    31: { label: 'Gain 1',   voice: 5, group: 'FM' },
    32: { label: 'Gain 2',   voice: 5, group: 'FM' },
    33: { label: 'Freq 1',       voice: 6, group: 'FM' },
    34: { label: 'Freq 2',       voice: 6, group: 'FM' },
    35: { label: 'Gain 1',   voice: 6, group: 'FM' },
    36: { label: 'Gain 2',   voice: 6, group: 'FM' },

    // --- Filter ---
    37: { label: 'Filter Freq',      voice: 1, group: 'Filter' },
    38: { label: 'Filter Freq',      voice: 2, group: 'Filter' },
    39: { label: 'Filter Freq',      voice: 3, group: 'Filter' },
    40: { label: 'Filter Freq',      voice: 4, group: 'Filter' },
    41: { label: 'Filter Freq',      voice: 5, group: 'Filter' },
    42: { label: 'Filter Freq',      voice: 6, group: 'Filter' },
    43: { label: 'Resonance',        voice: 1, group: 'Filter' },
    44: { label: 'Resonance',        voice: 2, group: 'Filter' },
    45: { label: 'Resonance',        voice: 3, group: 'Filter' },
    46: { label: 'Resonance',        voice: 4, group: 'Filter' },
    47: { label: 'Resonance',        voice: 5, group: 'Filter' },
    48: { label: 'Resonance',        voice: 6, group: 'Filter' },

    // --- Envelope ---
    49: { label: 'Velo Attack',      voice: 1, group: 'Envelope' },
    50: { label: 'Velo Decay',       voice: 1, group: 'Envelope' },
    51: { label: 'Velo Attack',      voice: 2, group: 'Envelope' },
    52: { label: 'Velo Decay',       voice: 2, group: 'Envelope' },
    53: { label: 'Velo Attack',      voice: 3, group: 'Envelope' },
    54: { label: 'Velo Decay',       voice: 3, group: 'Envelope' },
    55: { label: 'Velo Attack',      voice: 4, group: 'Envelope' },
    56: { label: 'Velo Decay',       voice: 4, group: 'Envelope' },
    57: { label: 'Velo Attack',      voice: 5, group: 'Envelope' },
    58: { label: 'Velo Decay',       voice: 5, group: 'Envelope' },
    59: { label: 'Velo Attack',      voice: 6, group: 'Envelope' },
    60: { label: 'Velo D1 (Closed)', voice: 6, group: 'Envelope' },
    61: { label: 'Velo D2 (Open)',   voice: 6, group: 'Envelope' },

    62: { label: 'Slope',        voice: 1, group: 'Envelope' },
    63: { label: 'Slope',        voice: 2, group: 'Envelope' },
    64: { label: 'Slope',        voice: 3, group: 'Envelope' },
    65: { label: 'Slope',        voice: 4, group: 'Envelope' },
    66: { label: 'Slope',        voice: 5, group: 'Envelope' },
    67: { label: 'Slope',        voice: 6, group: 'Envelope' },

    68: { label: 'Repeat',           voice: 4, group: 'Envelope' },
    69: { label: 'Repeat',           voice: 5, group: 'Envelope' },

    70: { label: 'Decay',           voice: 1, group: 'Velocity Mod' },
    71: { label: 'Decay',           voice: 2, group: 'Velocity Mod' },
    72: { label: 'Decay',           voice: 3, group: 'Velocity Mod' },
    73: { label: 'Decay',           voice: 4, group: 'Velocity Mod' },

    74: { label: 'Mod Amount',       voice: 1, group: 'Velocity Mod' },
    75: { label: 'Mod Amount',       voice: 2, group: 'Velocity Mod' },
    76: { label: 'Mod Amount',       voice: 3, group: 'Velocity Mod' },
    77: { label: 'Mod Amount',       voice: 4, group: 'Velocity Mod' },

    78: { label: 'Pitch Slope',      voice: 1, group: 'Velocity Mod' },
    79: { label: 'Pitch Slope',      voice: 2, group: 'Velocity Mod' },
    80: { label: 'Pitch Slope',      voice: 3, group: 'Velocity Mod' },
    81: { label: 'Pitch Slope',      voice: 4, group: 'Velocity Mod' },

    // --- FM ---
    82: { label: 'FM Amount',        voice: 1, group: 'FM' },
    83: { label: 'FM Freq',          voice: 1, group: 'FM' },
    84: { label: 'FM Amount',        voice: 2, group: 'FM' },
    85: { label: 'FM Freq',          voice: 2, group: 'FM' },
    86: { label: 'FM Amount',        voice: 3, group: 'FM' },
    87: { label: 'FM Freq',          voice: 3, group: 'FM' },

    // --- Output ---
    88:  { label: 'Volume',          voice: 1, group: 'Output' },
    89:  { label: 'Volume',          voice: 2, group: 'Output' },
    90:  { label: 'Volume',          voice: 3, group: 'Output' },
    91:  { label: 'Volume',          voice: 4, group: 'Output' },
    92:  { label: 'Volume',          voice: 5, group: 'Output' },
    93:  { label: 'Volume',          voice: 6, group: 'Output' },
    94:  { label: 'Pan',             voice: 1, group: 'Output', bipolar: true },
    95:  { label: 'Pan',             voice: 2, group: 'Output', bipolar: true },
    96:  { label: 'Pan',             voice: 3, group: 'Output', bipolar: true },
    99:  { label: 'Pan',             voice: 4, group: 'Output', bipolar: true },
    100: { label: 'Pan',             voice: 5, group: 'Output', bipolar: true },
    101: { label: 'Pan',             voice: 6, group: 'Output', bipolar: true },
    102: { label: 'Drive',           voice: 1, group: 'Output' },
    103: { label: 'Drive',           voice: 2, group: 'Output' },
    104: { label: 'Drive',           voice: 3, group: 'Output' },
    105: { label: 'Drive',           voice: 4, group: 'Output' },
    106: { label: 'Drive',           voice: 5, group: 'Output' },
    107: { label: 'Drive',           voice: 6, group: 'Output' },
    108: { label: 'Decimation',      voice: 1, group: 'Output' },
    109: { label: 'Decimation',      voice: 2, group: 'Output' },
    110: { label: 'Decimation',      voice: 3, group: 'Output' },
    111: { label: 'Decimation',      voice: 4, group: 'Output' },
    112: { label: 'Decimation',      voice: 5, group: 'Output' },
    113: { label: 'Decimation',      voice: 6, group: 'Output' },
    114: { label: 'Decimation All',  voice: 0, group: 'Output' },

    // --- LFO ---
    115: { label: 'LFO Freq',        voice: 1, group: 'LFO' },
    116: { label: 'LFO Freq',        voice: 2, group: 'LFO' },
    117: { label: 'LFO Freq',        voice: 3, group: 'LFO' },
    118: { label: 'LFO Freq',        voice: 4, group: 'LFO' },
    119: { label: 'LFO Freq',        voice: 5, group: 'LFO' },
    120: { label: 'LFO Freq',        voice: 6, group: 'LFO' },
    121: { label: 'LFO Amount',      voice: 1, group: 'LFO' },
    122: { label: 'LFO Amount',      voice: 2, group: 'LFO' },
    123: { label: 'LFO Amount',      voice: 3, group: 'LFO' },
    124: { label: 'LFO Amount',      voice: 4, group: 'LFO' },
    125: { label: 'LFO Amount',      voice: 5, group: 'LFO' },
    126: { label: 'LFO Amount',      voice: 6, group: 'LFO' },

    // === CC2 range (param >= 128) ===

    128: { label: 'Filter Drive',    voice: 1, group: 'Filter' },
    129: { label: 'Filter Drive',    voice: 2, group: 'Filter' },
    130: { label: 'Filter Drive',    voice: 3, group: 'Filter' },
    131: { label: 'Filter Drive',    voice: 4, group: 'Filter' },
    132: { label: 'Filter Drive',    voice: 5, group: 'Filter' },
    133: { label: 'Filter Drive',    voice: 6, group: 'Filter' },

    134: { label: 'Mod/Mix',         voice: 1, group: 'FM', toggle: true },
    135: { label: 'Mod/Mix',         voice: 2, group: 'FM', toggle: true },
    136: { label: 'Mod/Mix',         voice: 3, group: 'FM', toggle: true },

    137: { label: 'Vol Mod On/Off',  voice: 1, group: 'Velocity Mod', toggle: true },
    138: { label: 'Vol Mod On/Off',  voice: 2, group: 'Velocity Mod', toggle: true },
    139: { label: 'Vol Mod On/Off',  voice: 3, group: 'Velocity Mod', toggle: true },
    140: { label: 'Vol Mod On/Off',  voice: 4, group: 'Velocity Mod', toggle: true },
    141: { label: 'Vol Mod On/Off',  voice: 5, group: 'Velocity Mod', toggle: true },
    142: { label: 'Vol Mod On/Off',  voice: 6, group: 'Velocity Mod', toggle: true },
    143: { label: 'Velo Mod Amt',    voice: 1, group: 'Velocity Mod' },
    144: { label: 'Velo Mod Amt',    voice: 2, group: 'Velocity Mod' },
    145: { label: 'Velo Mod Amt',    voice: 3, group: 'Velocity Mod' },
    146: { label: 'Velo Mod Amt',    voice: 4, group: 'Velocity Mod' },
    147: { label: 'Velo Mod Amt',    voice: 5, group: 'Velocity Mod' },
    148: { label: 'Velo Mod Amt',    voice: 6, group: 'Velocity Mod' },

    // Velo Dest: index into modTargets, valid range = voice's own range
    149: { label: 'Velo Dest',       voice: 1, group: 'Velocity Mod', type: 'veloTarget' },
    150: { label: 'Velo Dest',       voice: 2, group: 'Velocity Mod', type: 'veloTarget' },
    151: { label: 'Velo Dest',       voice: 3, group: 'Velocity Mod', type: 'veloTarget' },
    152: { label: 'Velo Dest',       voice: 4, group: 'Velocity Mod', type: 'veloTarget' },
    153: { label: 'Velo Dest',       voice: 5, group: 'Velocity Mod', type: 'veloTarget' },
    154: { label: 'Velo Dest',       voice: 6, group: 'Velocity Mod', type: 'veloTarget' },

    155: { label: 'LFO Wave', voice: 1, group: 'LFO', type: 'enum', options: LFO_WAVE_OPTIONS },
    156: { label: 'LFO Wave', voice: 2, group: 'LFO', type: 'enum', options: LFO_WAVE_OPTIONS },
    157: { label: 'LFO Wave', voice: 3, group: 'LFO', type: 'enum', options: LFO_WAVE_OPTIONS },
    158: { label: 'LFO Wave', voice: 4, group: 'LFO', type: 'enum', options: LFO_WAVE_OPTIONS },
    159: { label: 'LFO Wave', voice: 5, group: 'LFO', type: 'enum', options: LFO_WAVE_OPTIONS },
    160: { label: 'LFO Wave', voice: 6, group: 'LFO', type: 'enum', options: LFO_WAVE_OPTIONS },

    161: { label: 'LFO Voice',       voice: 1, group: 'LFO', type: 'enum', options: LFO_VOICE_OPTIONS },
    162: { label: 'LFO Voice',       voice: 2, group: 'LFO', type: 'enum', options: LFO_VOICE_OPTIONS },
    163: { label: 'LFO Voice',       voice: 3, group: 'LFO', type: 'enum', options: LFO_VOICE_OPTIONS },
    164: { label: 'LFO Voice',       voice: 4, group: 'LFO', type: 'enum', options: LFO_VOICE_OPTIONS },
    165: { label: 'LFO Voice',       voice: 5, group: 'LFO', type: 'enum', options: LFO_VOICE_OPTIONS },
    166: { label: 'LFO Voice',       voice: 6, group: 'LFO', type: 'enum', options: LFO_VOICE_OPTIONS },

    // LFO Target: index into modTargets, valid range depends on LFO Voice setting
    167: { label: 'LFO Target',      voice: 1, group: 'LFO', type: 'modTarget', lfoNr: 1 },
    168: { label: 'LFO Target',      voice: 2, group: 'LFO', type: 'modTarget', lfoNr: 2 },
    169: { label: 'LFO Target',      voice: 3, group: 'LFO', type: 'modTarget', lfoNr: 3 },
    170: { label: 'LFO Target',      voice: 4, group: 'LFO', type: 'modTarget', lfoNr: 4 },
    171: { label: 'LFO Target',      voice: 5, group: 'LFO', type: 'modTarget', lfoNr: 5 },
    172: { label: 'LFO Target',      voice: 6, group: 'LFO', type: 'modTarget', lfoNr: 6 },

    173: { label: 'LFO Retrigger',   voice: 1, group: 'LFO', type: 'enum', options: LFO_RETRIG_OPTIONS },
    174: { label: 'LFO Retrigger',   voice: 2, group: 'LFO', type: 'enum', options: LFO_RETRIG_OPTIONS },
    175: { label: 'LFO Retrigger',   voice: 3, group: 'LFO', type: 'enum', options: LFO_RETRIG_OPTIONS },
    176: { label: 'LFO Retrigger',   voice: 4, group: 'LFO', type: 'enum', options: LFO_RETRIG_OPTIONS },
    177: { label: 'LFO Retrigger',   voice: 5, group: 'LFO', type: 'enum', options: LFO_RETRIG_OPTIONS },
    178: { label: 'LFO Retrigger',   voice: 6, group: 'LFO', type: 'enum', options: LFO_RETRIG_OPTIONS },
    179: { label: 'LFO Sync',        voice: 1, group: 'LFO', type: 'enum', options: LFO_SYNC_OPTIONS },
    180: { label: 'LFO Sync',        voice: 2, group: 'LFO', type: 'enum', options: LFO_SYNC_OPTIONS },
    181: { label: 'LFO Sync',        voice: 3, group: 'LFO', type: 'enum', options: LFO_SYNC_OPTIONS },
    182: { label: 'LFO Sync',        voice: 4, group: 'LFO', type: 'enum', options: LFO_SYNC_OPTIONS },
    183: { label: 'LFO Sync',        voice: 5, group: 'LFO', type: 'enum', options: LFO_SYNC_OPTIONS },
    184: { label: 'LFO Sync',        voice: 6, group: 'LFO', type: 'enum', options: LFO_SYNC_OPTIONS },
    185: { label: 'LFO Offset',      voice: 1, group: 'LFO' },
    186: { label: 'LFO Offset',      voice: 2, group: 'LFO' },
    187: { label: 'LFO Offset',      voice: 3, group: 'LFO' },
    188: { label: 'LFO Offset',      voice: 4, group: 'LFO' },
    189: { label: 'LFO Offset',      voice: 5, group: 'LFO' },
    190: { label: 'LFO Offset',      voice: 6, group: 'LFO' },

    191: { label: 'Filter Type', voice: 1, group: 'Filter', type: 'enum', options: FILTER_TYPE_OPTIONS },
    192: { label: 'Filter Type', voice: 2, group: 'Filter', type: 'enum', options: FILTER_TYPE_OPTIONS },
    193: { label: 'Filter Type', voice: 3, group: 'Filter', type: 'enum', options: FILTER_TYPE_OPTIONS },
    194: { label: 'Filter Type', voice: 4, group: 'Filter', type: 'enum', options: FILTER_TYPE_OPTIONS },
    195: { label: 'Filter Type', voice: 5, group: 'Filter', type: 'enum', options: FILTER_TYPE_OPTIONS },
    196: { label: 'Filter Type', voice: 6, group: 'Filter', type: 'enum', options: FILTER_TYPE_OPTIONS },

    // --- Transient shaper ---
    197: { label: 'Transient Vol',   voice: 1, group: 'Transient' },
    198: { label: 'Transient Vol',   voice: 2, group: 'Transient' },
    199: { label: 'Transient Vol',   voice: 3, group: 'Transient' },
    200: { label: 'Transient Vol',   voice: 4, group: 'Transient' },
    201: { label: 'Transient Vol',   voice: 5, group: 'Transient' },
    202: { label: 'Transient Vol',   voice: 6, group: 'Transient' },
    203: { label: 'Transient Wave',  voice: 1, group: 'Transient', type: 'enum', options: TRANSIENT_WAV_OPTIONS },
    204: { label: 'Transient Wave',  voice: 2, group: 'Transient', type: 'enum', options: TRANSIENT_WAV_OPTIONS },
    205: { label: 'Transient Wave',  voice: 3, group: 'Transient', type: 'enum', options: TRANSIENT_WAV_OPTIONS },
    206: { label: 'Transient Wave',  voice: 4, group: 'Transient', type: 'enum', options: TRANSIENT_WAV_OPTIONS },
    207: { label: 'Transient Wave',  voice: 5, group: 'Transient', type: 'enum', options: TRANSIENT_WAV_OPTIONS },
    208: { label: 'Transient Wave',  voice: 6, group: 'Transient', type: 'enum', options: TRANSIENT_WAV_OPTIONS },
    209: { label: 'Transient Freq',  voice: 1, group: 'Transient' },
    210: { label: 'Transient Freq',  voice: 2, group: 'Transient' },
    211: { label: 'Transient Freq',  voice: 3, group: 'Transient' },
    212: { label: 'Transient Freq',  voice: 4, group: 'Transient' },
    213: { label: 'Transient Freq',  voice: 5, group: 'Transient' },
    214: { label: 'Transient Freq',  voice: 6, group: 'Transient' },

    215: { label: 'Audio Out', voice: 1, group: 'Output', type: 'enum', options: AUDIO_OUT_OPTIONS },
    216: { label: 'Audio Out', voice: 2, group: 'Output', type: 'enum', options: AUDIO_OUT_OPTIONS },
    217: { label: 'Audio Out', voice: 3, group: 'Output', type: 'enum', options: AUDIO_OUT_OPTIONS },
    218: { label: 'Audio Out', voice: 4, group: 'Output', type: 'enum', options: AUDIO_OUT_OPTIONS },
    219: { label: 'Audio Out', voice: 5, group: 'Output', type: 'enum', options: AUDIO_OUT_OPTIONS },
    220: { label: 'Audio Out', voice: 6, group: 'Output', type: 'enum', options: AUDIO_OUT_OPTIONS },

    221: { label: 'Env Position ???',    voice: 1, group: 'Envelope' },
    222: { label: 'Env Position ???',    voice: 2, group: 'Envelope' },
    223: { label: 'Env Position ???',    voice: 3, group: 'Envelope' },
    224: { label: 'Env Position ???',    voice: 4, group: 'Envelope' },
    225: { label: 'Env Position ???',    voice: 5, group: 'Envelope' },
    226: { label: 'Env Position ???',    voice: 6, group: 'Envelope' },

    // --- Per-voice morph ---
    229: { label: 'Morph',           voice: 1, group: 'Misc' },
    230: { label: 'Morph',           voice: 2, group: 'Misc' },
    231: { label: 'Morph',           voice: 3, group: 'Misc' },
    232: { label: 'Morph',           voice: 4, group: 'Misc' },
    233: { label: 'Morph',           voice: 5, group: 'Misc' },
    234: { label: 'Morph',           voice: 6, group: 'Misc' },

    // --- Performance macros ---
    235: { label: 'Macro 1 Dst 1',     voice: 0, group: 'Macros' },
    236: { label: 'Macro 1 Dst 1 Amt', voice: 0, group: 'Macros' },
    237: { label: 'Macro 1 Dst 2',     voice: 0, group: 'Macros' },
    238: { label: 'Macro 1 Dst 2 Amt', voice: 0, group: 'Macros' },
    239: { label: 'Macro 2 Dst 1',     voice: 0, group: 'Macros' },
    240: { label: 'Macro 2 Dst 1 Amt', voice: 0, group: 'Macros' },
    241: { label: 'Macro 2 Dst 2',     voice: 0, group: 'Macros' },
    242: { label: 'Macro 2 Dst 2 Amt', voice: 0, group: 'Macros' },
};

// --- modTargets lookup (from front/LxrAvr/Menu/Cc2Text.c) ---
// Index matches the modTargets[] array index in firmware.
// Used for Velo Dest and LFO Target dropdowns.
const MOD_TARGETS = [
    'Off',              // 0
    'Sample Rate All',  // 1
    // Voice 1 - Drum 1 (2-36)
    'Coarse', 'Fine', 'Waveform', 'Attack', 'Decay', 'EG Slope',
    'Pitch Decay', 'Pitch Slope', 'Mod Amount', 'Velo Dest', 'Velo Amt', 'Vol Mod',
    'FM Amount', 'FM Freq', 'Mod Wave', 'Mode',
    'Transient Wave', 'Transient Vol', 'Transient Freq',
    'Filter Freq', 'Resonance', 'Filter Type', 'Filter Drive',
    'LFO Freq', 'LFO Sync', 'LFO Amt', 'LFO Wave', 'LFO Retrigger', 'LFO Offset',
    'Volume', 'Pan', 'Decimation', 'Drive', 'Env Position', 'Morph',       // 36
    // Voice 2 - Drum 2 (37-71)
    'Coarse', 'Fine', 'Waveform', 'Attack', 'Decay', 'EG Slope',
    'Pitch Decay', 'Pitch Slope', 'Mod Amount', 'Velo Dest', 'Velo Amt', 'Vol Mod',
    'FM Amount', 'FM Freq', 'Mod Wave', 'Mode',
    'Transient Wave', 'Transient Vol', 'Transient Freq',
    'Filter Freq', 'Resonance', 'Filter Type', 'Filter Drive',
    'LFO Freq', 'LFO Sync', 'LFO Amt', 'LFO Wave', 'LFO Retrigger', 'LFO Offset',
    'Volume', 'Pan', 'Decimation', 'Drive', 'Env Position', 'Morph',       // 71
    // Voice 3 - Drum 3 (72-106)
    'Coarse', 'Fine', 'Waveform', 'Attack', 'Decay', 'EG Slope',
    'Pitch Decay', 'Pitch Slope', 'Mod Amount', 'Velo Dest', 'Velo Amt', 'Vol Mod',
    'FM Amount', 'FM Freq', 'Mod Wave', 'Mode',
    'Transient Wave', 'Transient Vol', 'Transient Freq',
    'Filter Freq', 'Resonance', 'Filter Type', 'Filter Drive',
    'LFO Freq', 'LFO Sync', 'LFO Amt', 'LFO Wave', 'LFO Retrigger', 'LFO Offset',
    'Volume', 'Pan', 'Decimation', 'Drive', 'Env Position', 'Morph',       // 106
    // Voice 4 - Snare (107-140) — no FM section, has Noise/Mix/Repeat extra
    'Coarse', 'Fine', 'Noise Freq', 'Mix', 'Waveform',
    'Attack', 'Decay', 'Repeat', 'EG Slope',
    'Pitch Decay', 'Pitch Slope', 'Mod Amount', 'Velo Dest', 'Velo Amt', 'Vol Mod',
    'Transient Wave', 'Transient Vol', 'Transient Freq',
    'Filter Freq', 'Resonance', 'Filter Type', 'Filter Drive',
    'LFO Freq', 'LFO Sync', 'LFO Amt', 'LFO Wave', 'LFO Retrigger', 'LFO Offset',
    'Volume', 'Pan', 'Decimation', 'Drive', 'Env Position', 'Morph',       // 140
    // Voice 5 - Cymbal (141-175) — has Repeat, Mod Oscs instead of FM
    'Coarse', 'Fine', 'Waveform',
    'Attack', 'Decay', 'Repeat', 'EG Slope',
    'Velo Dest', 'Velo Amt', 'Vol Mod',
    'Mod Osc 1 Freq', 'Mod Osc 2 Freq', 'Mod Osc 1 Gain', 'Mod Osc 2 Gain', 'Wave 2', 'Wave 3',
    'Transient Wave', 'Transient Vol', 'Transient Freq',
    'Filter Freq', 'Resonance', 'Filter Type', 'Filter Drive',
    'LFO Freq', 'LFO Sync', 'LFO Amt', 'LFO Wave', 'LFO Retrigger', 'LFO Offset',
    'Volume', 'Pan', 'Decimation', 'Drive', 'Env Position', 'Morph',       // 175
    // Voice 6 - HH (176-210) — has separate closed/open decay, Mod Oscs
    'Coarse', 'Fine', 'Waveform',
    'Attack', 'Decay (Closed)', 'Decay (Open)', 'EG Slope',
    'Velo Dest', 'Velo Amt', 'Vol Mod',
    'Mod Osc 1 Freq', 'Mod Osc 2 Freq', 'Mod Osc 1 Gain', 'Mod Osc 2 Gain', 'Wave 2', 'Wave 3',
    'Transient Wave', 'Transient Vol', 'Transient Freq',
    'Filter Freq', 'Resonance', 'Filter Type', 'Filter Drive',
    'LFO Freq', 'LFO Sync', 'LFO Amt', 'LFO Wave', 'LFO Retrigger', 'LFO Offset',
    'Volume', 'Pan', 'Decimation', 'Drive', 'Env Position', 'Morph',       // 210
];

// Start/end index into MOD_TARGETS for each voice (1-indexed, matching modTargetVoiceOffsets[])
const VOICE_RANGES = [
    null,                       // 0 — unused
    { start:   2, end:  36 },  // voice 1 - Drum 1
    { start:  37, end:  71 },  // voice 2 - Drum 2
    { start:  72, end: 106 },  // voice 3 - Drum 3
    { start: 107, end: 140 },  // voice 4 - Snare
    { start: 141, end: 175 },  // voice 5 - Cymbal
    { start: 176, end: 210 },  // voice 6 - HH
];
