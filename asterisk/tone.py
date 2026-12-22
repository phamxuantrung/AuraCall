#!/usr/bin/python3
"""Short-lived EAGI. Read only the remote leg, in memory, at 8 kHz."""
import array
import os
import select
import statistics
import sys
import time


def hint(pcm):
    samples = array.array("h", pcm[:len(pcm) // 2 * 2])
    pitches = []
    active = 0
    for offset in range(0, len(samples) - 319, 320):
        frame = samples[offset:offset + 320]
        mean = sum(frame) / len(frame)
        x = [s - mean for s in frame]
        if sum(s*s for s in x) < 320 * 230**2:
            continue
        active += 1
        if max(map(abs, frame)) > 32000:
            continue
        # Normalized autocorrelation. Reject ambiguous or non-periodic frames.
        scores = []
        for lag in range(22, 104):
            a, b = x[:-lag], x[lag:]
            power = sum(v*v + w*w for v,w in zip(a,b))
            scores.append(2 * sum(v*w for v,w in zip(a,b)) / (power or 1))
        bound = max(.72, max(scores) * .91)
        for i in range(1, len(scores)-1):
            if scores[i] >= bound and scores[i-1] < scores[i] >= scores[i+1]:
                pitches.append(8000 / (22 + i))
                break
    if len(pitches) < 9 or len(pitches) < active * .65:
        return "neutral"
    pitches.sort()
    low, high = pitches[len(pitches)//10], pitches[-1-len(pitches)//10]
    median = statistics.median(pitches)
    # A steady test tone, wide jumps or the overlapping range give no hint.
    if not .035 <= (high-low)/median <= .32:
        return "neutral"
    if low >= 85 and high <= 135:
        return "anh"
    if low >= 215 and high <= 290:
        return "chi"
    return "neutral"


def main():
    while sys.stdin.readline().strip():
        pass
    print("WAIT FOR DIGIT 750", flush=True)
    audio = bytearray()
    deadline = time.monotonic() + 1.4
    while time.monotonic() < deadline:
        ready, _, _ = select.select([0, 3], [], [], .05)
        if 3 in ready:
            chunk = os.read(3, 4096)
            if not chunk:
                return
            if len(audio) < 12000:
                audio.extend(chunk)
        if 0 in ready:
            if not sys.stdin.readline().startswith("200 result=0"):
                return
            print("SET VARIABLE __AURA_HINT " + hint(audio), flush=True)
            sys.stdin.readline()
            return


if __name__ == "__main__":
    main()
