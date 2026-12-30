"""Jarvis's voice: Kokoro, running on this Mac. Reads {"text", "voice"} lines, answers each with the path of a WAV."""
import json
import sys
import tempfile
import os

import numpy
import soundfile
from kokoro import KPipeline

answers, sys.stdout = sys.stdout, sys.stderr  # libraries may print; only answers go to the app
pipeline = KPipeline(lang_code="b", repo_id="hexgrad/Kokoro-82M")
with tempfile.TemporaryDirectory(prefix="jarvis-voice-") as folder:  # gone when the app closes
    for number, line in enumerate(sys.stdin):
        try:
            ask = json.loads(line)
            path = os.path.join(folder, f"{number}.wav")
            soundfile.write(path, numpy.concatenate([audio for _, _, audio in pipeline(ask["text"], voice=ask["voice"], speed=1.0)]), 24000)
            print(json.dumps({"path": path}), file=answers, flush=True)
        except Exception as error:  # one bad sentence must not end the voice
            print(json.dumps({"error": str(error)}), file=answers, flush=True)
