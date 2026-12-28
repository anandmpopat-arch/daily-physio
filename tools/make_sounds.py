"""Builds audio/sounds.bin + audio/sounds.json: every spoken cue and every tone the app plays.

Only needed if you change the wording of a cue. Not used by the app at run time.

    pip install piper-tts imageio-ffmpeg numpy
    python tools/make_sounds.py path/to/en_GB-cori-high.onnx            all cues
    python tools/make_sounds.py path/to/en_GB-cori-high.onnx 5 "Relax"   only these, keeping the rest

Voice: Piper "en_GB-cori-high" (dataset: LibriVox, public domain).
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
import imageio_ffmpeg
from piper_tts import PiperVoice, SynthesisConfig

OUT = Path(__file__).resolve().parent.parent / "audio"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
SR = 44100

ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty"]


def word(n):
    if n < 20:
        return ONES[n]
    return TENS[n // 10] + ("" if n % 10 == 0 else " " + ONES[n % 10])


# key used by the app -> text given to the voice
SPEECH = {str(n): word(n).capitalize() + "." for n in range(1, 61)}
for t in [
    # exercise names
    "Ankle pumps", "Knee tightening", "Straight leg raise", "Leg out to the side", "Side leg raise",
    "Leg raise", "Knee bend", "Knee straightening", "Calf stretch", "Plantar fascia stretch",
    "Bent-knee calf stretch", "One-leg balance", "Calf foam rolling",
    # positions
    "On your back", "On your side", "On your stomach", "Sitting on the edge of the bed", "Seated", "Standing", "Sitting on the floor",
    # band
    "Put the band on", "Keep the band on", "Take the band off", "No band",
    # sides
    "Right leg", "Left leg", "Right foot", "Left foot", "Right leg first", "Right foot first", "Both legs", "Both feet",
    "Switch legs", "Turn over", "Change sides", "Next set",
    # holds and stretches
    "Tighten", "Relax", "Halfway",
    # session
    "Let's begin", "Paused", "Carrying on",
    "Session complete. Well done!",
    "Pain under the ball of the foot today, zero to ten?",
]:
    SPEECH[t] = t if t[-1] in "!?." else t + "."


# this voice says these more clearly with other punctuation (checked with a speech recogniser)
SPEECH.update({"5": "Five,", "9": "nine", "10": "Ten,", "12": "Twelve,", "Left foot": "Left foot,",
               "Knee straightening": "Knee straightening,", "Calf foam rolling": "Foam roller for the calves."})


def limit(x, target_rms=0.2, peak=0.95):
    """Even out loudness across clips, then soft-limit so it is loud but never clips."""
    loud = np.abs(x) > 0.02 * np.max(np.abs(x))
    x = x * (target_rms / np.sqrt(np.mean(x[loud] ** 2)))
    knee = 0.6
    a = np.abs(x)
    over = a > knee
    x[over] = np.sign(x[over]) * (knee + (peak - knee) * np.tanh((a[over] - knee) / (peak - knee)))
    return x


def trim(x, sr):
    thr = 0.012 * np.max(np.abs(x))
    idx = np.where(np.abs(x) > thr)[0]
    a = max(0, idx[0] - int(0.015 * sr))
    b = min(len(x), idx[-1] + int(0.06 * sr))
    x = x[a:b].copy()
    f = int(0.008 * sr)
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    return x


def t_axis(d):
    return np.arange(int(d * SR)) / SR


def env(t, attack, release, d):
    return np.minimum(1, t / attack) * np.minimum(1, np.maximum(0, d - t) / release)


def note(f, d, harmonics=(1, .35, .15), attack=.006, release=.05):
    t = t_axis(d)
    return sum(a * np.sin(2 * np.pi * f * (i + 1) * t) for i, a in enumerate(harmonics)) * env(t, attack, release, d)


def bell(f, d, tau=.45):
    t = t_axis(d)
    parts = [(1, 1), (2.0, .55), (3.01, .3), (4.2, .16)]
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * (1 + .6 * i) / tau) for i, (r, a) in enumerate(parts)) * env(t, .004, .05, d)


def mix(total, parts):
    out = np.zeros(int(total * SR))
    for at, x in parts:
        i = int(at * SR)
        n = min(len(x), len(out) - i)
        out[i:i + n] += x[:n]
    return out


def tones():
    buzz = (1, .1, .55, .05, .3)
    return {
        # short high pip: 3-2-1
        "~beep": note(988, .14),
        # one long high note: go
        "~start": note(1319, .55, release=.12),
        # two low reedy pips: switch legs
        "~switch": mix(.46, [(0, note(587, .17, buzz)), (.27, note(587, .17, buzz))]),
        # rising bells: next exercise
        "~next": mix(1.7, [(0, bell(784, 1.2)), (.17, bell(1047, 1.2)), (.34, bell(1319, 1.2)), (.51, bell(1568, 1.19, .6))]),
        # long falling glide: stretch over
        "~end": (lambda t: np.sin(2 * np.pi * np.cumsum(1047 * (0.5 ** (t / .8))) / SR) * env(t, .01, .2, .8))(t_axis(.8)),
        # single soft bell: halfway
        "~half": bell(880, .6, .25),
        # wood-block tock: a rep or a count, unless the voice counts
        "~tick": (lambda t: (np.sin(2 * np.pi * 1050 * t) + .5 * np.sin(2 * np.pi * 2620 * t)) * np.exp(-t / .04) * env(t, .001, .03, .2))(t_axis(.2)),
        # up / down pairs: tighten / relax, unless the voice says it
        "~up": mix(.32, [(0, note(659, .15)), (.16, note(988, .16))]),
        "~down": mix(.32, [(0, note(988, .15)), (.16, note(659, .16))]),
        # fanfare: finished
        "~celebrate": mix(3.0, [(0, note(523, .16)), (.17, note(659, .16)), (.34, note(784, .16)), (.51, note(1047, .5, release=.2)),
                                (.51, note(784, .5, release=.2)), (1.05, note(880, .16)), (1.22, note(1047, 1.1, release=.8)),
                                (1.22, note(1319, 1.1, release=.8)), (1.22, note(784, 1.1, release=.8)),
                                (1.4, bell(2093, 1.4)), (1.55, bell(2637, 1.4)), (1.7, bell(3136, 1.3))]),
    }


def take(voice, text):
    cfg = SynthesisConfig(length_scale=1.12, noise_scale=.45, noise_w_scale=.5)
    x = np.concatenate([c.audio_float_array for c in voice.synthesize(text, syn_config=cfg)]).astype(float)
    return trim(x, voice.config.sample_rate)


def mp3(x, sr, kbps):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    return subprocess.run([FFMPEG, "-v", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-",
                           "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-f", "mp3", "-"], input=pcm, stdout=subprocess.PIPE, check=True).stdout


def main():
    voice = PiperVoice.load(sys.argv[1])
    OUT.mkdir(exist_ok=True)
    blob, index = bytearray(), {}
    only = set(sys.argv[2:])
    old = (OUT / "sounds.bin").read_bytes() if only else b""
    old_index = json.loads((OUT / "sounds.json").read_text(encoding="utf8")) if only else {}

    def keep(key):
        """Carry a clip over from the existing pack."""
        if key in only or key not in old_index:
            return False
        o, n, d = old_index[key]
        index[key] = [len(blob), n, d]
        blob.extend(old[o:o + n])
        return True

    def add(key, x, sr, kbps):
        data = mp3(x, sr, kbps)
        index[key] = [len(blob), len(data), round(len(x) / sr, 2)]
        blob.extend(data)

    for key, x in tones().items():
        if keep(key):
            continue
        add(key, .92 * x / np.max(np.abs(x)), SR, 96)
    for key, text in SPEECH.items():
        if keep(key):
            continue
        # very short texts are now and then garbled, which shows as an odd length: keep the middle take of three
        takes = sorted((take(voice, text) for _ in range(3)), key=len)
        add(key, limit(takes[1]), voice.config.sample_rate, 56)

    (OUT / "sounds.bin").write_bytes(blob)
    (OUT / "sounds.json").write_text(json.dumps(index, separators=(",", ":")), encoding="utf8")
    print(len(index), "clips,", len(blob) // 1024, "KB")
    print({k: v[2] for k, v in index.items()})


main()
