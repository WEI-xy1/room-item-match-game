"""生成抖音小游戏用的合成音效（WAV，22050Hz / 16bit / 单声道）。
   python tools/gen-minigame-audio.py
   与 H5 js/sound.js 的 WebAudio 合成配方一一对应（只做离线渲染）。
   输出：minigame/assets/audio/<name>.wav
"""
import math
import os
import random
import struct
import wave

SR = 22050
OUT = os.path.join(os.path.dirname(__file__), '..', 'minigame', 'assets', 'audio')
os.makedirs(OUT, exist_ok=True)
random.seed(7)


def tone(buf, freq, dur, t0=0.0, kind='sine', gain=0.4, slide=None, attack=0.008):
    n = int(SR * dur)
    start = int(SR * t0)
    phase = 0.0
    for i in range(n):
        if start + i >= len(buf):
            break
        t = i / SR
        f = freq if slide is None else freq + (slide - freq) * (t / dur)
        phase += 2 * math.pi * f / SR
        if kind == 'sine':
            v = math.sin(phase)
        elif kind == 'triangle':
            v = 2 / math.pi * math.asin(math.sin(phase))
        else:  # square
            v = 1.0 if math.sin(phase) >= 0 else -1.0
        a = (t / attack) if t < attack else math.exp(-4.5 * (t - attack) / max(0.01, dur - attack))
        buf[start + i] += v * a * gain


def noise(buf, dur, t0=0.0, gain=0.09):
    n = int(SR * dur)
    start = int(SR * t0)
    prev = 0.0
    for i in range(n):
        if start + i >= len(buf):
            break
        x = random.uniform(-1, 1)
        v = x - prev  # 简易高通
        prev = x
        a = 1 - i / max(1, n)
        buf[start + i] += v * a * gain * 0.5


def emit(name, total, build):
    buf = [0.0] * (int(SR * total) + 1)
    build(buf)
    peak = max(1e-9, max(abs(x) for x in buf))
    if peak > 0.97:
        buf = [x * 0.97 / peak for x in buf]
    path = os.path.join(OUT, name + '.wav')
    w = wave.open(path, 'wb')
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 32767)) for x in buf))
    w.close()
    print('  %-10s %6.1f KB  %.2fs' % (name, os.path.getsize(path) / 1024, total))


def tap(b):
    tone(b, 720, 0.07, kind='triangle', gain=0.5, slide=460)
    tone(b, 1400, 0.035, kind='sine', gain=0.16)
    noise(b, 0.03, gain=0.09)


def drop(b):
    tone(b, 340, 0.11, kind='sine', gain=0.4, slide=200)


def match(b, base=620):
    tone(b, base, 0.17, kind='sine', gain=0.55, slide=base * 1.7)
    tone(b, base * 1.25, 0.13, t0=0.02, kind='triangle', gain=0.28)
    tone(b, base * 1.5, 0.10, t0=0.04, kind='triangle', gain=0.20)
    noise(b, 0.06, t0=0.01, gain=0.12)
    tone(b, base * 2, 0.18, t0=0.05, kind='sine', gain=0.26)


def warn(b):
    tone(b, 320, 0.08, kind='square', gain=0.18)
    tone(b, 320, 0.08, t0=0.13, kind='square', gain=0.18)


def unlock_slot(b):
    for i, f in enumerate([523, 659, 784, 1046]):
        tone(b, f, 0.18, t0=i * 0.07, kind='sine', gain=0.38)
        tone(b, f * 2, 0.12, t0=i * 0.07, kind='triangle', gain=0.14)


def win(b):
    for i, f in enumerate([523, 659, 784, 1046, 1318, 1568]):
        tone(b, f, 0.30, t0=i * 0.085, kind='triangle', gain=0.40)
        tone(b, f * 2, 0.22, t0=i * 0.085 + 0.01, kind='sine', gain=0.15)
    noise(b, 0.12, t0=0.5, gain=0.14)


def lose(b):
    for i, f in enumerate([494, 440, 392, 330, 262]):
        tone(b, f, 0.26, t0=i * 0.09, kind='sine', gain=0.36)


def coin(b):
    tone(b, 1100, 0.07, kind='square', gain=0.20)
    tone(b, 1450, 0.09, t0=0.055, kind='square', gain=0.18)
    tone(b, 1900, 0.08, t0=0.11, kind='sine', gain=0.16)


def time_up(b):
    tone(b, 880, 0.09, kind='sine', gain=0.34)
    tone(b, 1174, 0.12, t0=0.07, kind='sine', gain=0.30)


def click(b):
    tone(b, 900, 0.05, kind='sine', gain=0.30, slide=700)


print('生成音效 → ' + OUT)
emit('tap', 0.13, tap)
emit('drop', 0.11, drop)
emit('match', 0.25, lambda b: match(b, 620))
emit('match2', 0.30, lambda b: match(b, 760))
emit('warn', 0.22, warn)
emit('unlockSlot', 0.42, unlock_slot)
emit('win', 0.92, win)
emit('lose', 0.62, lose)
emit('coin', 0.20, coin)
emit('timeUp', 0.20, time_up)
emit('click', 0.055, click)
print('完成')
