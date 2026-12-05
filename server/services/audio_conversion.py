"""Conversión de una melodía monofónica grabada a MusicXML.

Fuera del alcance principal del TFG (ver docs/TFG_PLANNING.md): se mantiene
funcional pero no se amplía.
"""

import os

import librosa
import numpy as np
from music21 import note, stream

from services import ConversionError

SAMPLE_RATE = 22050
HOP_LENGTH = 512
TEMPO_BPM = 120
# Los fragmentos más cortos se consideran ruido o transiciones entre notas.
MIN_NOTE_SECONDS = 0.08


def convert_audio_to_musicxml(audio_path, conversions_folder):
    """Transcribe ``audio_path`` y guarda el MusicXML en ``conversions_folder``.

    Usa pYIN (librosa) para estimar la frecuencia fundamental frame a frame, la
    redondea a semitonos y cuantiza las duraciones a semicorcheas a ``TEMPO_BPM``.

    Devuelve los campos de la partitura que se guardan en MongoDB.
    """
    os.makedirs(conversions_folder, exist_ok=True)
    audio_file = os.path.basename(audio_path)
    musicxml_file = f"{os.path.splitext(audio_file)[0]}.musicxml"

    samples, sample_rate = librosa.load(audio_path, sr=SAMPLE_RATE, mono=True)
    if samples.size == 0:
        raise ConversionError("El archivo de audio está vacío.")

    f0, voiced_flags, _ = librosa.pyin(
        samples,
        fmin=librosa.note_to_hz("C2"),
        fmax=librosa.note_to_hz("C7"),
        sr=sample_rate,
        hop_length=HOP_LENGTH,
    )
    midi_frames = [
        int(round(librosa.hz_to_midi(hz))) if voiced and not np.isnan(hz) else None
        for hz, voiced in zip(f0, voiced_flags, strict=True)
    ]
    segments = _frames_to_segments(midi_frames, HOP_LENGTH / sample_rate)

    quarter_seconds = 60.0 / TEMPO_BPM
    melody = stream.Stream()
    for midi_value, seconds in segments:
        quarter_length = max(0.25, round(seconds / quarter_seconds * 4) / 4)
        if midi_value is None:
            if melody.notes:  # se omiten los silencios iniciales
                melody.append(note.Rest(quarterLength=quarter_length))
        else:
            melody.append(note.Note(midi=midi_value, quarterLength=quarter_length))

    if not melody.notes:
        raise ConversionError("No se detectó ninguna melodía en el audio.")

    melody.write("musicxml", fp=os.path.join(conversions_folder, musicxml_file))
    return {
        "type": "audio",
        "filename": audio_file,
        "audio": audio_file,
        "musicxml": musicxml_file,
    }


def _frames_to_segments(midi_frames, frame_seconds):
    """Agrupa frames consecutivos con la misma nota MIDI (``None`` = silencio).

    Devuelve una lista de ``[nota_midi | None, segundos]``.
    """
    segments = []
    for value in midi_frames:
        if segments and segments[-1][0] == value:
            segments[-1][1] += frame_seconds
        else:
            segments.append([value, frame_seconds])

    # Fusionar segmentos demasiado cortos con el anterior.
    merged = []
    for value, seconds in segments:
        if merged and (seconds < MIN_NOTE_SECONDS or merged[-1][0] == value):
            merged[-1][1] += seconds
        else:
            merged.append([value, seconds])
    return merged
