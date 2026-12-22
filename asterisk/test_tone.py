import array
import math
import random
import sys
from tone import hint


def sample(freq, variation=0.06):
    phase = 0
    data = array.array("h")
    for i in range(9600):
        phase += math.tau * freq * (1 + variation * math.sin(i/700)) / 8000
        data.append(int(4500 * math.sin(phase) + 1200 * math.sin(2*phase)))
    return data.tobytes()


if __name__ == "__main__":
    assert hint(bytes(16000)) == "neutral"
    assert hint(random.Random(4).randbytes(16000)) == "neutral"
    assert hint(sample(110)[:3200]) == "neutral"
    assert hint(sample(110, 0)) == "neutral"
    assert hint(sample(175)) == "neutral"
    assert hint(sample(110)) == "anh"
    assert hint(sample(240)) == "chi"
    if len(sys.argv) == 2:
        with open(sys.argv[1], "wb") as f:
            f.write(sample(110))
